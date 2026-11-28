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
