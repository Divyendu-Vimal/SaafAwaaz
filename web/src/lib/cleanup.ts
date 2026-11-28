import type { ProfilePhrase, Contact } from "./types";

// ---- String similarity (Levenshtein) ----

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = new Array<number>(n + 1);
  const curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

// Normalised similarity in [0, 1]. 1 = identical.
export function similarity(a: string, b: string): number {
  const x = normalise(a);
  const y = normalise(b);
  if (!x && !y) return 1;
  const dist = levenshtein(x, y);
  return 1 - dist / Math.max(x.length, y.length, 1);
}

// Lowercase, strip punctuation, collapse whitespace. Keeps Devanagari.
export function normalise(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,!?;:"'`()\[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---- Rule-based cleanup (Free mode) ----

// Common filler sounds in Hindi/Hinglish/English speech.
const FILLERS = new Set([
  "umm", "um", "uh", "uhh", "aa", "aaa", "err", "erm", "hmm", "hmmm",
  "matlab", "woh", "yaani", "like", "basically", "actually",
]);

export interface CleanResult {
  cleaned: string;
  alternative: string;
  confidence: number;
  matchedPhrase?: string;
}

// Collapse a stammered token: "d-d-doctor" / "d d doctor" / "dddoctor" -> "doctor".
function collapseStammer(token: string): string {
  // Remove dash-separated single-letter repeats at the start: "c-c-clinic" -> "clinic"
  let t = token.replace(/\b(\w)[- ]+(?=\1)/gi, "");
  t = t.replace(/(\w)\1{2,}/g, "$1$1"); // "cooo" -> "coo" (cap triples)
  // Collapse leading repeated syllable fragments joined by dashes: "mu-mujhe" -> "mujhe"
  t = t.replace(/^(\w{1,3})-(?=\w)/i, "");
  return t.replace(/-/g, "");
}

export function ruleClean(raw: string, phrases: ProfilePhrase[]): CleanResult {
  const words = normalise(raw).split(" ").filter(Boolean);

  const kept: string[] = [];
  let prev = "";
  for (let w of words) {
    w = collapseStammer(w);
    if (!w) continue;
    if (FILLERS.has(w)) continue; // drop filler
    if (w === prev) continue; // drop immediate repeated word ("mujhe mujhe")
    kept.push(w);
    prev = w;
  }
  let cleaned = kept.join(" ").trim();

  // Compare against the user's profile phrases; snap to a very close one.
  let best: { text: string; score: number } | null = null;
  for (const p of phrases) {
    // Match against both the correct text and what was heard during training.
    const s = Math.max(similarity(cleaned, p.text), similarity(cleaned, p.heard));
    if (!best || s > best.score) best = { text: p.text, score: s };
  }

  if (best && best.score >= 0.8) {
    return {
      cleaned: best.text,
      alternative: cleaned || best.text,
      confidence: best.score,
      matchedPhrase: best.text,
    };
  }

  // No close profile phrase. If we have a non-empty final result, 0.8 per spec.
  const confidence = cleaned ? 0.8 : 0.4;
  return {
    cleaned: cleaned || raw.trim(),
    alternative: best?.text || "",
    confidence,
  };
}

// ---- Call-command parsing ----

// Strip a wake word and the "ko call karo" scaffolding to isolate the target name.
export function parseCallCommand(raw: string): string {
  let s = normalise(raw);
  // Remove wake word variants.
  s = s.replace(/\bsaaf\s*awaaz\b/g, " ").replace(/\bsaf\s*awaz\b/g, " ");
  // Remove call verbs / connectors (Hindi + English).
  s = s
    .replace(/\b(ko|se|please|zara|abhi)\b/g, " ")
    .replace(/\b(call|phone|dial|lagao|lagaa|karo|karna|kardo|milao)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

export interface ContactMatch {
  contact: Contact;
  score: number;
}

// Rank contacts by fuzzy similarity to the (cleaned) spoken target.
export function matchContacts(target: string, contacts: Contact[]): ContactMatch[] {
  const t = normalise(target);
  return contacts
    .map((c) => ({ contact: c, score: scoreContact(t, c) }))
    .sort((a, b) => b.score - a.score);
}

function scoreContact(target: string, c: Contact): number {
  const name = normalise(c.name);
  let best = similarity(target, name);
  // Also check if the name appears as a word inside a longer phrase.
  for (const w of target.split(" ")) {
    best = Math.max(best, similarity(w, name));
  }
  return best;
}
