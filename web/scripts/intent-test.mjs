// Tiny smoke test for the Hindi/English voice-intent logic.
//
// Run from the web/ directory (Node >= 22.6, no dependencies):
//   node --experimental-strip-types --import ./scripts/register-loader.mjs scripts/intent-test.mjs
//
// It exercises the real app code (cleanup.ts / intent.ts / storage.ts) against
// the Devanagari + Roman inputs from the code review.

import { ruleClean, parseCallCommand, matchContacts, devanagariToRoman } from "../src/lib/cleanup.ts";
import { isYes, isEndCall, parseChoice } from "../src/lib/intent.ts";
import { SEED_CONTACTS } from "../src/lib/storage.ts";

let pass = 0;
let fail = 0;

function check(label, actual, expected) {
  const ok = actual === expected;
  ok ? pass++ : fail++;
  const mark = ok ? "✅" : "❌";
  console.log(`${mark} ${label}`);
  console.log(`     got      : ${JSON.stringify(actual)}`);
  if (!ok) console.log(`     expected : ${JSON.stringify(expected)}`);
}

function topContact(raw) {
  const target = parseCallCommand(raw);
  const ranked = matchContacts(target, SEED_CONTACTS);
  const top = ranked[0];
  return { target, name: top?.contact.name, score: Number(top?.score.toFixed(3)) };
}

console.log("=== Saaf Awaaz — intent/cleanup smoke test ===\n");

// 1) English call command -> Clinic
{
  const r = topContact("Saaf Awaaz clinic ko call karo");
  console.log(`parseCallCommand -> target "${r.target}", top ${r.name} (${r.score})`);
  check(`"Saaf Awaaz clinic ko call karo" -> Clinic`, r.name, "Clinic");
}

// 2) Devanagari call command -> Clinic
{
  const r = topContact("साफ आवाज़ क्लीनिक को कॉल करो");
  console.log(`parseCallCommand -> target "${r.target}", top ${r.name} (${r.score})`);
  check(`"साफ आवाज़ क्लीनिक को कॉल करो" -> Clinic`, r.name, "Clinic");
}

// 3) Devanagari yes
check(`isYes("हाँ")`, isYes("हाँ"), true);

// 4) Devanagari end-call
check(`isEndCall("कॉल खत्म करो")`, isEndCall("कॉल खत्म करो"), true);

// 5) Devanagari choice
check(`parseChoice("पहला")`, parseChoice("पहला"), "first");

// 6) Roman partial-word stammers removed
{
  const out = ruleClean("mu mujhe kal doc doctor milna", []);
  check(`ruleClean("mu mujhe kal doc doctor milna")`, out.cleaned, "mujhe kal doctor milna");
}

// 7) Devanagari partial-word stammers removed
{
  const out = ruleClean("मु मुझे डॉ डॉक्टर से मिलना है", []);
  check(`ruleClean("मु मुझे डॉ डॉक्टर से मिलना है")`, out.cleaned, "मुझे डॉक्टर से मिलना है");
}

// Extra visibility: show the transliteration the matching relies on.
console.log("\n--- transliteration samples ---");
for (const w of ["क्लीनिक", "कॉल खत्म करो", "हाँ", "पहला", "दोनों", "अंग्रेज़ी"]) {
  console.log(`  ${w}  ->  ${devanagariToRoman(w)}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
