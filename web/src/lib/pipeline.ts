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
  if (status.openai && transcript.trim()) {
    const r = await enhancedClean(transcript, profile.phrases, lang);
    if (r) {
      result = r;
      usedEnhancedClean = true;
    } else {
      result = ruleClean(transcript, profile.phrases);
      fellBack = true;
    }
  } else {
    result = ruleClean(transcript, profile.phrases);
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
  if (/\d/.test(t)) return true; // any digit
  // Spelled-out Hindi/English number & time words.
  const words = [
    "baje", "rupay", "rupaye", "paise", "otp", "pin", "account", "number",
    "ek", "do", "teen", "char", "paanch", "chhe", "saat", "aath", "nau", "das",
    "subah", "shaam", "dopahar", "raat", "kal", "aaj", "parso",
    "one", "two", "three", "four", "five", "rupees", "oclock", "am", "pm",
  ];
  return words.some((w) => new RegExp(`\\b${w}\\b`).test(t));
}
