// Web Audio helpers: mic level for the waveform + background-noise detection.
// Always requests noiseSuppression + echoCancellation per the spec.

export interface MicMeter {
  // 0..1 current input level (for the waveform).
  level: () => number;
  // True when it's loud but this isn't the user's intended speech turn.
  stop: () => void;
  stream: MediaStream;
}

const AUDIO_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    noiseSuppression: true,
    echoCancellation: true,
    autoGainControl: true,
  },
};

export async function getMic(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia(AUDIO_CONSTRAINTS);
}

// Build a live level meter on top of a mic stream.
export function createMeter(stream: MediaStream): MicMeter {
  const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
  const ctx = new AudioCtx();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  src.connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);

  return {
    stream,
    level: () => {
      analyser.getByteTimeDomainData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) {
        const v = (data[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / data.length); // 0..~1
      return Math.min(1, rms * 3); // scale up for visible waveform
    },
    stop: () => {
      try {
        src.disconnect();
        ctx.close();
      } catch {
        /* ignore */
      }
    },
  };
}

// Record a short clip (for Enhanced-mode transcribe / clone). Resolves with a Blob.
export interface Recorder {
  stop: () => Promise<Blob>;
}

export function record(stream: MediaStream): Recorder {
  const chunks: BlobPart[] = [];
  const mime = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "";
  const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  mr.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  mr.start();
  return {
    stop: () =>
      new Promise<Blob>((resolve) => {
        mr.onstop = () => resolve(new Blob(chunks, { type: mime || "audio/webm" }));
        try {
          mr.stop();
        } catch {
          resolve(new Blob(chunks, { type: mime || "audio/webm" }));
        }
      }),
  };
}

export function stopStream(stream: MediaStream): void {
  stream.getTracks().forEach((t) => t.stop());
}

// ---- Streaming PCM16 playback (used by Direct voice, 24 kHz mono) ----
export class PcmPlayer {
  private ctx: AudioContext | null = null;
  private next = 0;
  private sources = new Set<AudioBufferSourceNode>();

  constructor(private rate = 24000) {}

  private ensure(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = (window.AudioContext || (window as any).webkitAudioContext) as typeof AudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  play(pcm: Int16Array, rate = this.rate): void {
    const ctx = this.ensure();
    const buf = ctx.createBuffer(1, pcm.length, rate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    const t = Math.max(ctx.currentTime + 0.03, this.next);
    src.start(t);
    this.next = t + buf.duration;
    this.sources.add(src);
    src.onended = () => this.sources.delete(src);
  }

  // Drop everything queued (the speaker started talking again).
  flush(): void {
    this.sources.forEach((s) => {
      try {
        s.stop();
      } catch {
        /* ignore */
      }
    });
    this.sources.clear();
    this.next = 0;
  }

  close(): void {
    this.flush();
    try {
      void this.ctx?.close();
    } catch {
      /* ignore */
    }
    this.ctx = null;
  }
}
