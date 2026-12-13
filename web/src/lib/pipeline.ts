import type { AppStatus, Profile } from "./types";
import { ruleClean, type CleanResult } from "./cleanup";
import { enhancedClean, enhancedTranscribe, enhancedTts } from "./api";
import { speak } from "./speech";

// Orchestrates the cleanup + speaking steps, choosing Enhanced vs Free per step
// and falling back automatically if an Enhanced call fails.

export interface TurnInput {
  rawTranscript: string; // from the browser recogniser
  audio: Blob | null; // optional recording (Enhanced transcribe)
  profile: Profile;
  status: AppStatus;
  recogniserConfidence?: number; // browser recogniser's own 0..1 confidence
  faithful?: boolean; // Live mode: remove stammer only, never rewrite
}

export interface TurnOutput extends CleanResult {
  // Which path actually produced this (for the small "fell back" notice).
  usedEnhancedTranscribe: boolean;
  usedEnhancedClean: boolean;
  fellBack: boolean;
}

export async function cleanTurn(input: TurnInput): Promise<TurnOutput> {
  const { profile, status } = input;
  const lang = profile.lang === "en" ? "en" : "hi";
  let fellBack = false;

  // 1) Transcript: prefer gpt-4o-transcribe in Enhanced mode when we have audio.
  let transcript = input.rawTranscript;
  let usedEnhancedTranscribe = false;
  if (status.openai && input.audio) {
    const t = await enhancedTranscribe(input.audio, lang);
    if (t) {
      transcript = t;
      usedEnhancedTranscribe = true;
    } else if (input.rawTranscript) {
      fellBack = true; // enhanced transcribe failed, used browser text
    }
  }

  // 2) Cleanup: Enhanced LLM, else rule-based.
  let result: CleanResult;
  let usedEnhancedClean = false;
  if ((status.llm || status.openai) && transcript.trim()) {
    const r = await enhancedClean(transcript, profile.phrases, lang, !!input.faithful);
    if (r) {
      result = r;
      usedEnhancedClean = true;
    } else {
      result = ruleClean(transcript, profile.phrases, { faithful: input.faithful });
      fellBack = true;
    }
  } else {
    result = ruleClean(transcript, profile.phrases, { faithful: input.faithful });
  }

  // When we relied on rule-based cleanup, fold in the browser recogniser's own
  // confidence (Chrome provides it): a shaky recognition should not be trusted
  // just because the text was non-empty.
  if (!input.faithful && !usedEnhancedClean && typeof input.recogniserConfidence === "number" && input.recogniserConfidence > 0) {
    result = { ...result, confidence: Math.min(result.confidence, input.recogniserConfidence) };
  }

  return { ...result, usedEnhancedTranscribe, usedEnhancedClean, fellBack };
}

// Speak text to the caller: cloned voice (Enhanced) when possible, else browser.
export async function speakToCaller(
  text: string,
  profile: Profile,
  status: AppStatus
): Promise<{ fellBack: boolean }> {
  if (status.elevenlabs) {
    const url = await enhancedTts(text, profile.voiceId);
    if (url) {
      await playUrl(url);
      URL.revokeObjectURL(url);
      return { fellBack: false };
    }
    // Enhanced TTS failed -> browser voice.
    await speak(text, profile.lang);
    return { fellBack: true };
  }
  await speak(text, profile.lang);
  return { fellBack: false };
}

function playUrl(url: string): Promise<void> {
  return new Promise((resolve) => {
    const a = new Audio(url);
    a.onended = () => resolve();
    a.onerror = () => resolve();
    a.play().catch(() => resolve());
  });
}

// ---- Number / sensitive-info safety ----

// Returns true if the text contains a number, time, amount, OTP or address-like
// token that must be read back to the user before speaking to the caller.
export function needsReadback(text: string): boolean {
  const t = text.toLowerCase();
  if (/\d/.test(t)) return true; // any Roman digit
  if (/[०-९]/.test(t)) return true; // Devanagari digit ०-९

  // Tokenise (works for both scripts — Devanagari words are space-separated).
  const tokens = t
    .replace(/[.,!?;:"'`()\[\]]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const set = new Set(tokens);

  // Words that genuinely signal sensitive info. Deliberately NOT included:
  // "do", "ek", "am", "number", "account" — they are too common and fired a
  // confirmation on almost every sentence (account/number only matter next to a
  // digit, which is already caught above).
  const KEEP = [
    "baje", "बजे",
    "rupay", "rupaye", "rupees", "रुपये", "रुपए", "paise", "पैसे",
    "otp", "ओटीपी", "pin",
    "subah", "सुबह", "shaam", "शाम", "dopahar", "raat", "kal", "कल", "aaj", "आज", "parso",
    "teen", "char", "chaar", "paanch", "panch", "chhe", "saat", "aath", "nau", "das",
    "three", "four", "five", "oclock", "pm",
  ];
  return KEEP.some((w) => set.has(w));
}
