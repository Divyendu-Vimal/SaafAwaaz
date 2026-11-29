import type { Lang } from "./types";
import { listen, type RecognitionController } from "./speech";
import { createMeter, getMic, record, stopStream, type MicMeter, type Recorder } from "./audio";

// Captures one speaking turn: runs the browser recogniser for text + the 1.5s
// silence auto-stop, and (optionally) records the audio for Enhanced transcribe
// and the voice clone. Also exposes a live mic level for the waveform.

export interface CaptureResult {
  text: string; // recogniser transcript ("" if recognition failed)
  audio: Blob | null; // recording when record=true and mic was available
  error?: string; // set when nothing usable was captured
  confidence?: number; // browser recogniser's own 0..1 confidence, if given
}

export interface CaptureHandle {
  level: () => number; // 0..1 for the waveform
  stop: () => void; // end the turn now (user tapped stop)
  abort: () => void; // cancel entirely
  done: Promise<CaptureResult>;
}

export function startCapture(
  lang: Lang,
  opts: { onInterim?: (t: string) => void; record?: boolean }
): CaptureHandle {
  let meter: MicMeter | null = null;
  let recorder: Recorder | null = null;
  let stream: MediaStream | null = null;
  let rec: RecognitionController | null = null;
  let settled = false;

  let resolveDone!: (r: CaptureResult) => void;
  const done = new Promise<CaptureResult>((res) => (resolveDone = res));

  async function finish(text: string, error?: string, confidence?: number) {
    if (settled) return;
    settled = true;
    rec?.abort();
    let audio: Blob | null = null;
    try {
      if (recorder) audio = await recorder.stop();
    } catch {
      /* ignore */
    }
    meter?.stop();
    if (stream) stopStream(stream);
    resolveDone({ text, audio, error, confidence });
  }

  // Set up mic (meter + optional recording). Recognition runs on its own mic
  // grab, so even if this fails we still try the recogniser.
  (async () => {
    try {
      stream = await getMic();
      meter = createMeter(stream);
      if (opts.record) recorder = record(stream);
    } catch {
      // No mic for meter/record — recogniser may still prompt for permission.
    }

    rec = listen(lang, {
      onInterim: opts.onInterim,
      onFinal: (t, conf) => finish(t, undefined, conf),
      onError: (kind) => {
        // If we recorded audio, hand it back so Enhanced transcribe can try.
        if (recorder) finish("", kind);
        else finish("", kind);
      },
    });
    if (!rec && !recorder) {
      // Nothing available at all.
      finish("", "no-recognition");
    }
  })();

  return {
    level: () => (meter ? meter.level() : 0),
    stop: () => rec?.stop(),
    abort: () => finish("", "aborted"),
    done,
  };
}
