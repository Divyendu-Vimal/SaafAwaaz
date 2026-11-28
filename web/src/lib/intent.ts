import { normalise } from "./cleanup";

// Parse common spoken confirmations/choices (Hindi + English).

const YES = ["haan", "haanji", "ha", "haa", "ji", "yes", "yep", "bilkul", "sahi", "theek", "ok", "okay", "hangji"];
const NO = ["nahi", "nahin", "na", "no", "nope", "galat", "nope"];

export function isYes(text: string): boolean {
  const t = normalise(text);
  return YES.some((w) => t === w || t.startsWith(w + " ") || t.includes(" " + w));
}

export function isNo(text: string): boolean {
  const t = normalise(text);
  return NO.some((w) => t === w || t.startsWith(w + " ") || t.includes(" " + w));
}

// Language choice from speech: "hindi" / "english" / "dono" (both).
export function parseLang(text: string): "hi" | "en" | "both" | null {
  const t = normalise(text);
  const both = /\b(dono|both|mix|hinglish|donon)\b/.test(t);
  const hi = /\b(hindi|हिंदी|hindustani)\b/.test(t);
  const en = /\b(english|angrezi|angreji|इंग्लिश)\b/.test(t);
  if (both || (hi && en)) return "both";
  if (hi) return "hi";
  if (en) return "en";
  return null;
}

// "pehla" / "doosra" / "nahi" choice for low-confidence correction.
export function parseChoice(text: string): "first" | "second" | "no" | null {
  const t = normalise(text);
  if (/\b(pehla|pehli|first|ek|first wala|pahla)\b/.test(t)) return "first";
  if (/\b(doosra|dusra|second|do|doosri|second wala)\b/.test(t)) return "second";
  if (isNo(t)) return "no";
  return null;
}

// Extract a likely name from "mera naam X hai" / "X" utterances.
export function extractName(text: string): string {
  let t = text.trim();
  const m = t.match(/(?:mera naam|naam|main|i am|my name is)\s+(.+?)(?:\s+hai|\s+hoon|\s+h|$)/i);
  if (m && m[1]) t = m[1];
  // Keep it to the first 3 words, title-cased.
  return t
    .split(/\s+/)
    .slice(0, 3)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(" ")
    .replace(/[.,!?]/g, "")
    .trim();
}

// Did the user say "call khatam karo" / "end call"?
export function isEndCall(text: string): boolean {
  const t = normalise(text);
  return /\b(call khatam|khatam karo|band karo|end call|hang up|katam)\b/.test(t);
}
