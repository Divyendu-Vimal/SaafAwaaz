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

// ---- Devanagari -> Roman transliteration ----
// A small, best-effort character map "good enough for common words", so that
// Devanagari speech (from the hi-IN recogniser) can be matched against our
// Roman keyword lists. It is deliberately Hinglish-flavoured (single vowels,
// word-final schwa dropped) rather than a strict IAST scheme.

const DEVA_VOWELS: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ऋ": "ri",
  "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऍ": "e", "ऒ": "o",
};
const DEVA_MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};
const DEVA_SIGNS: Record<string, string> = { "ं": "n", "ँ": "n", "ः": "h" };
const DEVA_DIGITS: Record<string, string> = {
  "०": "0", "१": "1", "२": "2", "३": "3", "४": "4",
  "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
};
// Consonants including common nukta forms (ज़ -> z, फ़ -> f) spelled out
// individually so the preceding character is handled correctly.
const DEVA_CONSONANTS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "f", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h",
  "ळ": "l",
  "क़": "k", "ख़": "kh", "ग़": "g", "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f", "य़": "y",
};
const VIRAMA = "्";
const NUKTA = "़";

function isDevaLetter(c: string): boolean {
  return !!(DEVA_CONSONANTS[c] || DEVA_VOWELS[c] || DEVA_MATRAS[c] || DEVA_SIGNS[c]);
}

export function devanagariToRoman(input: string): string {
  // Fold standalone nukta into the preceding base where we didn't map a combo.
  const chars = Array.from(input);
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    let c = chars[i];
    // Merge a following nukta so "ज़" etc. resolve via the combined entry.
    if (chars[i + 1] === NUKTA && DEVA_CONSONANTS[c + NUKTA]) {
      c = c + NUKTA;
      i++;
    } else if (chars[i + 1] === NUKTA) {
      i++; // drop an unmapped nukta
    }
    if (DEVA_CONSONANTS[c]) {
      out += DEVA_CONSONANTS[c];
      const next = chars[i + 1];
      if (next === VIRAMA) {
        i++; // halant: no vowel
      } else if (next && DEVA_MATRAS[next]) {
        out += DEVA_MATRAS[next];
        i++;
      } else {
        // Inherent "a" — dropped word-finally (schwa deletion) so कॉल -> "kol".
        const after = chars[i + 1];
        if (after && isDevaLetter(after)) out += "a";
      }
    } else if (DEVA_VOWELS[c]) {
      out += DEVA_VOWELS[c];
    } else if (DEVA_SIGNS[c]) {
      out += DEVA_SIGNS[c];
    } else if (DEVA_DIGITS[c]) {
      out += DEVA_DIGITS[c];
    } else if (c !== VIRAMA && c !== NUKTA) {
      out += c; // pass through Roman letters, spaces, punctuation
    }
  }
  return out;
}

// Two comparable forms of a string: the normalised original (Devanagari kept)
// and its transliteration. Matching against either covers both scripts.
export function matchForms(s: string): string[] {
  const a = normalise(s);
  const b = normalise(devanagariToRoman(s));
  return a === b ? [a] : [a, b];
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
  // Numbers, codes and amounts are never touched: "9000012345" must stay exact.
  if (/\d|[०-९]/.test(token)) return token;
  // Remove dash-separated single-letter repeats at the start: "c-c-clinic" -> "clinic"
  let t = token.replace(/\b(\w)[- ]+(?=\1)/gi, "");
  t = t.replace(/(\w)\1{2,}/g, "$1$1"); // "cooo" -> "coo" (cap triples)
  // Collapse leading repeated syllable fragments joined by dashes: "mu-mujhe" -> "mujhe"
  t = t.replace(/^(\w{1,3})-(?=\w)/i, "");
  return t.replace(/-/g, "");
}

// faithful=true (Live mode): only remove stammer artefacts. Never replace the
// user's words with a trained phrase, and never lower the confidence.
export function ruleClean(
  raw: string,
  phrases: ProfilePhrase[],
  opts?: { faithful?: boolean }
): CleanResult {
  // Collapse per-token stammers first ("d-d-doctor" -> "doctor").
  const toks = normalise(raw).split(" ").map(collapseStammer).filter(Boolean);

  const kept: string[] = [];
  let prev = "";
  for (let i = 0; i < toks.length; i++) {
    const w = toks[i];
    const next = toks[i + 1];
    if (FILLERS.has(w)) continue; // drop filler
    // Partial-word stammer across tokens: "mu mujhe" / "doc doctor" /
    // "मु मुझे" / "डॉ डॉक्टर" — drop the shorter leading fragment. Works for
    // both scripts because it is pure prefix/length comparison.
    if (next && next !== w && next.startsWith(w) && w.length < next.length) continue;
    if (w === prev) continue; // drop immediate repeated word ("mujhe mujhe")
    kept.push(w);
    prev = w;
  }
  let cleaned = kept.join(" ").trim();

  if (opts?.faithful) {
    const text = cleaned || raw.trim();
    return { cleaned: text, alternative: "", confidence: text ? 1 : 0.4 };
  }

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

  // Near-miss against a known phrase (0.5–0.8): not sure enough to snap, so
  // surface it as a low-confidence guess ("Kya aapne yeh kaha?") offering the
  // rule-cleaned text vs. the closest profile phrase.
  if (best && best.score >= 0.5) {
    return {
      cleaned: cleaned || raw.trim(),
      alternative: best.text,
      confidence: 0.6,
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
  // Remove wake word variants (Roman + Devanagari). Devanagari has no word
  // boundaries, so match the literal sequences directly.
  s = s
    .replace(/\bsaaf\s*awaaz\b/g, " ")
    .replace(/\bsaf\s*awaz\b/g, " ")
    .replace(/साफ़?\s*आवाज़?/g, " ");
  // Remove call verbs / connectors. Longer Devanagari tokens (कॉल) come before
  // shorter ones (को) so they win at the same position.
  s = s
    .replace(/\b(ko|se|please|zara|abhi)\b/g, " ")
    .replace(/\b(call|phone|dial|lagao|lagaa|karo|karna|kardo|milao|milaao)\b/g, " ")
    .replace(/(कॉल|फ़ोन|फोन|लगाओ|मिलाओ|करना|करो|कर|को|से)/g, " ")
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
  // Compare the spoken target against the display name and every alias, in both
  // the original script and its transliteration, so a Devanagari alias matches
  // Devanagari speech exactly and a Roman one matches Roman speech.
  const candidates = [c.name, ...(c.aliases || [])];
  const targetForms = matchForms(target);
  let best = 0;
  for (const cand of candidates) {
    for (const cf of matchForms(cand)) {
      for (const tf of targetForms) {
        best = Math.max(best, similarity(tf, cf));
        for (const w of tf.split(" ")) best = Math.max(best, similarity(w, cf));
      }
    }
  }
  return best;
}
