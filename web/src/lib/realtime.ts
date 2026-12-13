import type { Lang } from "./types";

// Direct voice: speech-to-speech through OpenAI's realtime model. The mic goes
// up as PCM16, and the model speaks back the same words with the stammer taken
// out. The real API key never reaches the browser: the server mints a
// short-lived token (/api/realtime-token).

const RATE = 24000;

export interface DirectHandlers {
  onAudio: (pcm: Int16Array) => void; // cleaned voice, 24 kHz mono
  onFlush: () => void; // speaker started again: drop queued audio
  onText: (text: string, final: boolean) => void; // what the clean voice is saying
  onHeard?: (text: string) => void; // raw transcript of the speaker (reference)
  onError: (message: string) => void; // connection failed → caller should fall back
}

export interface DirectHandle {
  level: () => number;
  mute: (on: boolean) => void;
  stop: () => void;
}

function b64ToInt16(b64: string): Int16Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
}

function int16ToB64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

export async function startDirect(lang: Lang, pauseMs: number, h: DirectHandlers): Promise<DirectHandle> {
  // 1) Short-lived token from our server.
  const tokRes = await fetch("/api/realtime-token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lang, pauseMs: isFinite(pauseMs) ? pauseMs : 4000 }),
  });
  if (!tokRes.ok) throw new Error("token");
  const { token, model } = (await tokRes.json()) as { token: string; model: string };

  // 2) Mic → 24 kHz PCM16.
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true },
  });
  const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
  const ctx = new AudioCtx({ sampleRate: RATE });
  const src = ctx.createMediaStreamSource(stream);
  const proc = ctx.createScriptProcessor(2048, 1, 1);
  const mute0 = ctx.createGain();
  mute0.gain.value = 0; // keep the processor running without echoing the mic
  src.connect(proc);
  proc.connect(mute0);
  mute0.connect(ctx.destination);

  let lvl = 0;
  let muted = false;
  let open = false;
  let stopped = false;
  let partial = "";

  // 3) Realtime socket.
  const ws = new WebSocket(`wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`, [
    "realtime",
    `openai-insecure-api-key.${token}`,
    "openai-beta.realtime-v1",
  ]);

  const fail = (msg: string) => {
    if (stopped) return;
    stop();
    h.onError(msg);
  };
  const openTimer = setTimeout(() => !open && fail("timeout"), 6000);

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(openTimer);
    try {
      proc.disconnect();
      src.disconnect();
      void ctx.close();
    } catch {
      /* ignore */
    }
    stream.getTracks().forEach((t) => t.stop());
    try {
      ws.close();
    } catch {
      /* ignore */
    }
  }

  proc.onaudioprocess = (e) => {
    const f = e.inputBuffer.getChannelData(0);
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    lvl = Math.min(1, Math.sqrt(sum / f.length) * 3);
    if (!open || muted || ws.readyState !== WebSocket.OPEN) return;
    const pcm = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) {
      const v = Math.max(-1, Math.min(1, f[i]));
      pcm[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
    }
    ws.send(JSON.stringify({ type: "input_audio_buffer.append", audio: int16ToB64(pcm) }));
  };

  ws.onopen = () => {
    open = true;
    clearTimeout(openTimer);
  };
  ws.onerror = () => fail("socket");
  ws.onclose = () => {
    if (!stopped) fail("closed");
  };
  ws.onmessage = (ev) => {
    let m: any;
    try {
      m = JSON.parse(ev.data as string);
    } catch {
      return;
    }
    switch (m.type) {
      case "response.audio.delta":
        if (m.delta) h.onAudio(b64ToInt16(m.delta));
        break;
      case "input_audio_buffer.speech_started":
        h.onFlush();
        break;
      case "response.audio_transcript.delta":
        partial += m.delta || "";
        h.onText(partial, false);
        break;
      case "response.audio_transcript.done":
        h.onText((m.transcript || partial).trim(), true);
        partial = "";
        break;
      case "conversation.item.input_audio_transcription.completed":
        if (m.transcript) h.onHeard?.(String(m.transcript).trim());
        break;
      case "error":
        fail(m.error?.message || "error");
        break;
    }
  };

  return {
    level: () => lvl,
    mute: (on) => {
      muted = on;
      if (on) h.onFlush();
    },
    stop,
  };
}
