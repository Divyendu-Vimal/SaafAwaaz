// Central place to read optional API keys from the environment.
// Keys live ONLY on the server and are never sent to the browser.

function clean(v: string | undefined): string {
  const s = (v ?? "").trim();
  // Treat obvious placeholders as "not set" so a half-filled .env still runs.
  if (!s || s === "your-key-here" || s.toLowerCase() === "changeme") return "";
  return s;
}

export function openaiKey(): string {
  return clean(process.env.OPENAI_API_KEY);
}

export function elevenLabsKey(): string {
  return clean(process.env.ELEVENLABS_API_KEY);
}

export function hasOpenAI(): boolean {
  return openaiKey().length > 0;
}

export function hasElevenLabs(): boolean {
  return elevenLabsKey().length > 0;
}
