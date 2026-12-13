import type { Msg, Link, SessionEvents } from "./session";
import { PcmPlayer } from "./audio";

const RATE = 8000; // telephone audio
export type PhoneStatus = "preparing" | "ringing" | "answered";

export interface PhoneEvents {
  onStatus: (s: PhoneStatus) => void;
  onFail: (code: string, message?: string) => void;
}

// Any audio file -> 8 kHz mono PCM16.
async function fileToPcm(data: ArrayBuffer): Promise<Int16Array> {
  const decoder = new OfflineAudioContext(1, 1, RATE);
  const buf = await decoder.decodeAudioData(data.slice(0));
  const out = new Int16Array(buf.length);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < ch.length; i++) out[i] = Math.max(-1, Math.min(1, ch[i])) * 32767;
  return out;
}

function downsample(input: ArrayLike<number>, from: number, scale: number): Int16Array {
  const step = from / RATE;
  const out = new Int16Array(Math.floor(input.length / step));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = Math.max(-32768, Math.min(32767, (sum / (end - start)) * scale));
  }
  return out;
}

// A real phone call that looks like a two-device Session to the call screen.
export class PhoneLink implements Link {
  connected = false;
  private ws: WebSocket;
  private ev: SessionEvents = {};
  private player = new PcmPlayer(RATE);
  private queue: Promise<void> = Promise.resolve();
  private generation = 0;
  private closed = false;
  private mic: { stream: MediaStream; ctx: AudioContext } | null = null;
  private rawWanted = false;
  private talking = false;
  private quiet: ReturnType<typeof setTimeout> | undefined;

  constructor(to: string, phone: PhoneEvents) {
    this.ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/phone/ws`);
    this.ws.binaryType = "arraybuffer";
    this.ws.onopen = () => this.ws.send(JSON.stringify({ t: "dial", to }));
    this.ws.onmessage = (e) => {
      if (typeof e.data !== "string") return this.hear(new Int16Array(e.data));
      const m = JSON.parse(e.data);
      if (m.t === "error") {
        this.closed = true;
        this.ws.close();
        phone.onFail(m.code, m.message);
      } else if (m.t === "ended") {
        if (this.connected) this.drop();
        else if (!this.closed) {
          this.closed = true;
          phone.onFail(m.reason);
        }
      } else {
        if (m.t === "answered") this.connected = true;
        phone.onStatus(m.t);
      }
    };
    this.ws.onclose = () => {
      if (this.closed) return;
      if (this.connected) this.drop();
      else {
        this.closed = true;
        phone.onFail("server");
      }
    };
  }

  private drop() {
    this.connected = false;
    this.closed = true;
    this.stopMic();
    this.ev.onClosed?.();
  }

  // The other person's voice, plus a simple "they are talking" signal so the
  // speaker's mic pauses and doesn't pick them up.
  private hear(pcm: Int16Array) {
    this.player.play(pcm);
    let sum = 0;
    for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
    if (Math.sqrt(sum / pcm.length) < 900) return;
    if (!this.talking) {
      this.talking = true;
      this.ev.onMessage?.({ t: "talking", on: true });
    }
    clearTimeout(this.quiet);
    this.quiet = setTimeout(() => {
      this.talking = false;
      this.ev.onMessage?.({ t: "talking", on: false });
    }, 1100);
  }

  private push(pcm: Int16Array) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(pcm);
  }

  // Keep lines in the order they were sent, even though decoding is async.
  private enqueue(make: () => Promise<Int16Array>) {
    const gen = this.generation;
    this.queue = this.queue
      .then(make)
      .then((pcm) => {
        if (gen !== this.generation) return;
        if (this.ws.readyState !== WebSocket.OPEN) throw new Error("line closed");
        this.push(pcm);
      })
      .catch((err) => {
        console.error("not delivered to the phone", err);
        this.ev.onSendError?.();
      });
  }

  send(m: Msg): void {
    if (m.t === "audio") this.enqueue(() => fileToPcm(m.data));
    else if (m.t === "pcm") this.enqueue(async () => downsample(new Int16Array(m.data), 24000, 1));
    else if (m.t === "say") {
      this.enqueue(async () => {
        const r = await fetch("/api/voice", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: m.text, lang: m.lang }),
        });
        if (!r.ok) throw new Error("no voice");
        return fileToPcm(await r.arrayBuffer());
      });
    } else if (m.t === "flush") {
      this.generation++;
      if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "clear" }));
    }
    // "text" and "caption" have nowhere to go on a phone call.
  }

  // Speaker's own voice, straight to the phone.
  setRaw(on: boolean): void {
    this.rawWanted = on;
    if (!on) return this.stopMic();
    if (this.mic) return;
    void navigator.mediaDevices
      .getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true, autoGainControl: true } })
      .then((stream) => {
        if (!this.rawWanted || this.closed) return stream.getTracks().forEach((t) => t.stop());
        const ctx = new AudioContext();
        const node = ctx.createScriptProcessor(2048, 1, 1);
        node.onaudioprocess = (e) => this.push(downsample(e.inputBuffer.getChannelData(0), ctx.sampleRate, 32767));
        ctx.createMediaStreamSource(stream).connect(node);
        node.connect(ctx.destination);
        this.mic = { stream, ctx };
      })
      .catch(() => {});
  }

  private stopMic() {
    this.mic?.stream.getTracks().forEach((t) => t.stop());
    void this.mic?.ctx.close();
    this.mic = null;
  }

  setTalking(): void {}

  setEvents(ev: SessionEvents): void {
    this.ev = ev;
  }

  close(): void {
    this.closed = true;
    this.connected = false;
    this.rawWanted = false;
    clearTimeout(this.quiet);
    this.stopMic();
    this.player.close();
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ t: "hangup" }));
    this.ws.close();
  }
}
