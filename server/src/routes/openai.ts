import { Router } from "express";
import multer from "multer";
import { openaiKey, hasOpenAI } from "../keys";

export const openaiRouter = Router();

// Audio uploads are kept in memory (short call clips); cap at 25MB like OpenAI.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

// Shape the client expects back from /api/clean.
interface CleanResult {
  cleaned: string;
  alternative: string;
  confidence: number;
}

// POST /api/transcribe  (multipart: field "audio", plus "lang")
// Uses gpt-4o-transcribe. Falls back = client switches to browser recogniser.
openaiRouter.post("/transcribe", upload.single("audio"), async (req, res) => {
  if (!hasOpenAI()) {
    return res.status(503).json({ error: "openai_key_not_set", message: "OpenAI key not set" });
  }
  const file = req.file;
  if (!file) {
    return res.status(400).json({ error: "no_audio", message: "No audio uploaded" });
  }
  const lang = typeof req.body.lang === "string" ? req.body.lang : "hi";
  try {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimetype || "audio/webm" });
    form.append("file", blob, file.originalname || "audio.webm");
    form.append("model", "gpt-4o-transcribe");
    // Bias toward the user's chosen language ("hi" or "en").
    form.append("language", lang === "en" ? "en" : "hi");

    const r = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey()}` },
      body: form,
    });
    if (!r.ok) {
      const detail = await r.text();
      console.error("transcribe failed", r.status, detail.slice(0, 300));
      return res.status(502).json({ error: "upstream_failed", message: "Transcription failed" });
    }
    const data = (await r.json()) as { text?: string };
    return res.json({ text: (data.text || "").trim() });
  } catch (err) {
    console.error("transcribe error", err);
    return res.status(502).json({ error: "upstream_error", message: "Transcription error" });
  }
});

// POST /api/summarize  { lines: string[], lang }
// One-line call summary via gpt-4o-mini (Enhanced mode). Free mode summarises
// client-side, so this is only called when a key is present.
openaiRouter.post("/summarize", async (req, res) => {
  if (!hasOpenAI()) {
    return res.status(503).json({ error: "openai_key_not_set", message: "OpenAI key not set" });
  }
  const lines: string[] = Array.isArray(req.body?.lines) ? req.body.lines.slice(0, 40) : [];
  if (lines.length === 0) {
    return res.status(400).json({ error: "no_lines", message: "Nothing to summarise" });
  }
  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "Summarise this phone call in ONE short sentence, in the same language mix used. " +
              "No preamble. Keep any numbers, dates and times exact.",
          },
          { role: "user", content: lines.join("\n") },
        ],
      }),
    });
    if (!r.ok) return res.status(502).json({ error: "upstream_failed", message: "Summary failed" });
    const data = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    return res.json({ summary: (data.choices?.[0]?.message?.content || "").trim() });
  } catch (err) {
    console.error("summarize error", err);
    return res.status(502).json({ error: "upstream_error", message: "Summary error" });
  }
});

// POST /api/clean  { transcript, phrases: string[], lang }
// Uses gpt-4o-mini to fix mis-recognitions against the user's profile phrases.
openaiRouter.post("/clean", async (req, res) => {
  if (!hasOpenAI()) {
    return res.status(503).json({ error: "openai_key_not_set", message: "OpenAI key not set" });
  }
  const transcript: string = (req.body?.transcript || "").toString();
  const phrases: string[] = Array.isArray(req.body?.phrases) ? req.body.phrases.slice(0, 50) : [];
  if (!transcript.trim()) {
    return res.status(400).json({ error: "no_transcript", message: "Empty transcript" });
  }

  const system =
    "You help people with slurred or broken speech be understood. " +
    "Fix likely mis-recognitions using the user's profile phrases. " +
    "Keep the meaning exactly the same. Do not add or remove information. " +
    "Never translate: keep the user's own language mix (Hindi in Devanagari, Hinglish in Roman). " +
    'Return ONLY JSON {"cleaned": string, "alternative": string, "confidence": number between 0 and 1}.';
  const user =
    `User profile phrases:\n${phrases.map((p) => `- ${p}`).join("\n") || "(none)"}\n\n` +
    `Raw transcript to clean:\n"${transcript}"`;

  try {
    const r = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
    if (!r.ok) {
      const detail = await r.text();
      console.error("clean failed", r.status, detail.slice(0, 300));
      return res.status(502).json({ error: "upstream_failed", message: "Cleanup failed" });
    }
    const data = (await r.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content || "{}";
    let parsed: Partial<CleanResult> = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }
    const result: CleanResult = {
      cleaned: (parsed.cleaned || transcript).toString().trim(),
      alternative: (parsed.alternative || "").toString().trim(),
      confidence:
        typeof parsed.confidence === "number" ? Math.max(0, Math.min(1, parsed.confidence)) : 0.8,
    };
    return res.json(result);
  } catch (err) {
    console.error("clean error", err);
    return res.status(502).json({ error: "upstream_error", message: "Cleanup error" });
  }
});
