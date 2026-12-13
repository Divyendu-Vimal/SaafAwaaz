// Central place to read optional API keys from the environment.
// Keys live ONLY on the server and are never sent to the browser.

import { readFileSync } from "fs";
import path from "path";

// Load the repo's .env (values already in the environment win).
try {
  for (const line of readFileSync(path.resolve(__dirname, "..", "..", ".env"), "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m && m[2] && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
} catch {
  /* no .env file */
}

function clean(v: string | undefined): string {
  const s = (v ?? "").trim();
  // Treat obvious placeholders as "not set" so a half-filled .env still runs.
  if (!s || s === "your-key-here" || s.toLowerCase() === "changeme") return "";
  return s;
}

export function elevenLabsKey(): string {
  return clean(process.env.ELEVENLABS_API_KEY);
}

export function hasElevenLabs(): boolean {
  return elevenLabsKey().length > 0;
}

export function fishKey(): string {
  return clean(process.env.FISH_API_KEY);
}

export function hasFish(): boolean {
  return fishKey().length > 0;
}

export function groqKey(): string {
  return clean(process.env.GROQ_API_KEY);
}

export function geminiKey(): string {
  return clean(process.env.GEMINI_API_KEY);
}
