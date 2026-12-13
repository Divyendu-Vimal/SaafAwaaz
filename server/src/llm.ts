// The language model that cleans stammered speech: Groq first, Gemini if Groq
// fails or isn't set. Both expose an OpenAI-style chat endpoint.
import { groqKey, geminiKey } from "./keys";

interface Provider {
  name: "groq" | "gemini";
  url: string;
  key: string;
  model: string;
  extra: Record<string, unknown>;
}

export function providers(): Provider[] {
  const list: Provider[] = [];
  if (groqKey()) {
    const model = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
    list.push({
      name: "groq",
      url: "https://api.groq.com/openai/v1/chat/completions",
      key: groqKey(),
      model,
      // Keep the reasoning short: this runs in the middle of a live call.
      extra: model.includes("gpt-oss") ? { reasoning_effort: "low" } : {},
    });
  }
  if (geminiKey()) {
    list.push({
      name: "gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      key: geminiKey(),
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      extra: {},
    });
  }
  return list;
}

// Returns the first provider's usable answer, or null if every one fails.
export async function chat<T>(system: string, user: string, read: (reply: string) => T | null): Promise<T | null> {
  for (const p of providers()) {
    try {
      const r = await fetch(p.url, {
        method: "POST",
        headers: { Authorization: `Bearer ${p.key}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: p.model,
          temperature: 0,
          ...p.extra,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (!r.ok) {
        console.error(`${p.name} failed`, r.status, (await r.text()).slice(0, 200));
        continue;
      }
      const data: any = await r.json();
      const result = read(String(data.choices?.[0]?.message?.content || "").trim());
      if (result !== null) {
        console.log(`cleanup by ${p.name}`);
        return result;
      }
      console.error(`${p.name} gave an unusable answer`);
    } catch (err: any) {
      console.error(`${p.name} error`, err.message);
    }
  }
  return null;
}
