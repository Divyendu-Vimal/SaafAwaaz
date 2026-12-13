import type { AppStatus, ProfilePhrase } from "./types";
import type { CleanResult } from "./cleanup";

// Client for the key-guarded backend. Every call fails soft: callers treat a
// null / throw as "fall back to Free mode for this step".

export async function fetchStatus(): Promise<AppStatus> {
  try {
    const r = await fetch("/api/status");
    if (!r.ok) throw new Error("status failed");
    return (await r.json()) as AppStatus;
  } catch {
    // No backend reachable -> assume Free mode.
    return { openai: false, elevenlabs: false, fish: false, llm: false, mode: "free" };
  }
}

// Enhanced transcribe. Returns text, or null to signal "use browser recogniser".
export async function enhancedTranscribe(audio: Blob, lang: string): Promise<string | null> {
  try {
    const form = new FormData();
    form.append("audio", audio, "audio.webm");
    form.append("lang", lang);
    const r = await fetch("/api/transcribe", { method: "POST", body: form });
    if (!r.ok) return null;
    const data = (await r.json()) as { text?: string };
    return (data.text || "").trim() || null;
  } catch {
    return null;
  }
}

// Enhanced cleanup via gpt-4o-mini. Returns null to signal "use rule-based".
export async function enhancedClean(
  transcript: string,
  phrases: ProfilePhrase[],
  lang: string,
  faithful = false
): Promise<CleanResult | null> {
  try {
    const r = await fetch("/api/clean", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ transcript, phrases: phrases.map((p) => p.text), lang, faithful }),
    });
    if (!r.ok) return null;
    const data = (await r.json()) as CleanResult;
    return {
      cleaned: data.cleaned || transcript,
      alternative: data.alternative || "",
      confidence: typeof data.confidence === "number" ? data.confidence : 0.8,
    };
  } catch {
    return null;
  }
}

// Enhanced one-line call summary. Returns null to signal "use last 2 sentences".
export async function enhancedSummarize(lines: string[], lang: string): Promise<string | null> {
  try {
    const r = await fetch("/api/summarize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines, lang }),
    });
    if (!r.ok) return null;
    const data = (await r.json()) as { summary?: string };
    return (data.summary || "").trim() || null;
  } catch {
    return null;
  }
}

// Enhanced TTS (cloned voice). Returns an object URL to play, or null to fall
// back to browser speechSynthesis.
export async function enhancedTts(text: string, voiceId?: string): Promise<string | null> {
  try {
    const r = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voiceId }),
    });
    if (!r.ok) return null;
    const blob = await r.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

// Enhanced voice clone from setup recordings. Returns a voiceId or null.
export async function enhancedClone(samples: Blob[], name: string): Promise<string | null> {
  try {
    const form = new FormData();
    form.append("name", name);
    samples.forEach((s, i) => form.append("samples", s, `sample-${i}.webm`));
    const r = await fetch("/api/clone", { method: "POST", body: form });
    if (!r.ok) return null;
    const data = (await r.json()) as { voiceId?: string };
    return data.voiceId || null;
  } catch {
    return null;
  }
}
