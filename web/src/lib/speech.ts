import type { Lang } from "./types";

// Thin wrappers over the browser Web Speech API (Free mode core).

// ---- Capability checks ----
type SRClass = typeof window.SpeechRecognition;

export function getSpeechRecognition(): SRClass | null {
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function hasSpeechRecognition(): boolean {
  return getSpeechRecognition() !== null;
}

export function hasSpeechSynthesis(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function bcp47(lang: Lang): string {
  // "both" (Hinglish) rides on the Hindi recogniser, which handles mixed input best.
  return lang === "en" ? "en-IN" : "hi-IN";
}

// ---- Recognition with 1.5s silence auto-stop ----

export interface RecognitionController {
  stop: () => void;
  abort: () => void;
}

export interface RecognitionCallbacks {
  onInterim?: (text: string) => void;
  onFinal: (text: string, confidence?: number) => void;
  onError: (kind: string) => void;
}

// Listens until 1.5s of silence after speech begins (does not cut off stammers
// or pauses before the person has started). Returns a controller or null if
// recognition is unavailable.
export function listen(
  lang: Lang,
  cb: RecognitionCallbacks,
  opts?: { silenceMs?: number }
): RecognitionController | null {
  const SR = getSpeechRecognition();
  if (!SR) {
    cb.onError("no-recognition");
    return null;
  }
  const rec = new SR();
  rec.lang = bcp47(lang);
  rec.interimResults = true;
  rec.continuous = true;
  rec.maxAlternatives = 1;

  let finalText = "";
  let interimText = "";
  let confSum = 0;
  let confCount = 0;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let started = false;
  let done = false;

  // Infinity = never auto-stop; the user ends the turn with "Send now".
  const SILENCE_MS = opts?.silenceMs ?? 1500;

  function clearSilence() {
    if (silenceTimer) clearTimeout(silenceTimer);
    silenceTimer = null;
  }

  function armSilence() {
    clearSilence();
    if (!isFinite(SILENCE_MS)) return;
    silenceTimer = setTimeout(() => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    }, SILENCE_MS);
  }

  rec.onresult = (e: SpeechRecognitionEvent) => {
    started = true;
    interimText = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        finalText += r[0].transcript + " ";
        // Chrome reports a 0..1 confidence on final alternatives (0 elsewhere).
        if (typeof r[0].confidence === "number" && r[0].confidence > 0) {
          confSum += r[0].confidence;
          confCount++;
        }
      } else interimText += r[0].transcript;
    }
    cb.onInterim?.((finalText + interimText).trim());
    armSilence(); // reset the 1.5s window on every bit of speech
  };

  rec.onerror = (e: any) => {
    if (done) return;
    done = true;
    clearSilence();
    cb.onError(e?.error || "error");
  };

  rec.onend = () => {
    if (done) return;
    done = true;
    clearSilence();
    const text = (finalText + interimText).trim();
    const confidence = confCount > 0 ? confSum / confCount : undefined;
    if (!started && !text) cb.onError("no-speech");
    else cb.onFinal(text, confidence);
  };

  try {
    rec.start();
  } catch (err) {
    cb.onError("start-failed");
    return null;
  }

  return {
    stop: () => {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    },
    abort: () => {
      done = true;
      clearSilence();
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
    },
  };
}

// ---- Synthesis (browser voice) ----

let cachedVoices: SpeechSynthesisVoice[] = [];
if (hasSpeechSynthesis()) {
  const load = () => {
    cachedVoices = window.speechSynthesis.getVoices();
  };
  load();
  window.speechSynthesis.onvoiceschanged = load;
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  const want = bcp47(lang);
  return (
    cachedVoices.find((v) => v.lang === want) ||
    cachedVoices.find((v) => v.lang.startsWith(want.slice(0, 2))) ||
    cachedVoices.find((v) => v.lang.startsWith("hi")) ||
    undefined
  );
}

// Speak text with the browser voice. Resolves when finished (or immediately if
// synthesis is unavailable, so callers never hang).
export function speak(text: string, lang: Lang): Promise<void> {
  return new Promise((resolve) => {
    if (!hasSpeechSynthesis() || !text.trim()) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice(lang);
      if (v) u.voice = v;
      u.lang = bcp47(lang);
      u.rate = 0.95;
      u.pitch = 1;
      // Chrome's engine can wedge and never fire onend: don't let the call hang.
      const guard = setTimeout(resolve, Math.max(4000, text.length * 110));
      const done = () => {
        clearTimeout(guard);
        resolve();
      };
      u.onend = done;
      u.onerror = done;
      window.speechSynthesis.speak(u);
    } catch {
      resolve();
    }
  });
}

export function stopSpeaking(): void {
  if (hasSpeechSynthesis()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
  }
}
