import { normalise, matchForms } from "./cleanup";

// Parse common spoken confirmations/choices (Hindi + English, Roman + Devanagari).

// --- Script-safe matching helpers ---
// JS \b word boundaries do not work around Devanagari, so we tokenise on spaces
// and match whole tokens (or token prefixes) instead. Each keyword is checked
// against both the normalised original and its transliteration (see matchForms).

function containsWord(haystack: string, word: string): boolean {
  if (!word) return false;
  if (haystack === word) return true;
  if (haystack.startsWith(word + " ")) return true;
  if (haystack.includes(" " + word)) return true; // token start anywhere in the phrase
  return false;
}

function matchAny(text: string, words: string[]): boolean {
  const forms = matchForms(text);
  return words.some((w) => {
    const nw = normalise(w);
    return forms.some((h) => containsWord(h, nw));
  });
}

const YES = [
  "haan", "haanji", "ha", "haa", "ji", "yes", "yep", "bilkul", "sahi", "theek",
  "ok", "okay", "hangji",
  // Devanagari
  "हाँ", "हां", "हा", "जी", "हाँ जी", "सही", "ठीक", "ओके",
];
const NO = [
  "nahi", "nahin", "na", "no", "nope", "galat",
  // Devanagari
  "नहीं", "नही", "ना", "गलत",
];

export function isYes(text: string): boolean {
  return matchAny(text, YES);
}

export function isNo(text: string): boolean {
  return matchAny(text, NO);
}

// Language choice from speech: "hindi" / "english" / "dono" (both).
export function parseLang(text: string): "hi" | "en" | "both" | null {
  const both = matchAny(text, ["dono", "donon", "both", "mix", "hinglish", "दोनों"]);
  const hi = matchAny(text, ["hindi", "hindustani", "हिंदी", "हिन्दी"]);
  const en = matchAny(text, ["english", "angrezi", "angreji", "inglish", "इंग्लिश", "अंग्रेज़ी", "अंग्रेजी"]);
  if (both || (hi && en)) return "both";
  if (hi) return "hi";
  if (en) return "en";
  return null;
}

// "pehla" / "doosra" / "nahi" choice for low-confidence correction.
export function parseChoice(text: string): "first" | "second" | "no" | null {
  if (matchAny(text, ["pehla", "pehli", "pahla", "first", "first wala", "ek", "पहला", "पहली"]))
    return "first";
  if (matchAny(text, ["doosra", "dusra", "doosri", "second", "second wala", "do", "दूसरा", "दूसरी"]))
    return "second";
  if (isNo(text)) return "no";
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
  return matchAny(text, [
    "call khatam", "khatam karo", "khatm karo", "band karo", "call band",
    "end call", "hang up", "katam", "khatam",
    // Devanagari
    "कॉल खत्म", "खत्म करो", "बंद करो", "कॉल बंद", "खत्म",
  ]);
}
