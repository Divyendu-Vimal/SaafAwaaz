import { Router } from "express";
import multer from "multer";
import { elevenLabsKey, hasElevenLabs } from "../keys";

export const elevenLabsRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

// A sensible multilingual default voice if the user has no clone yet.
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // ElevenLabs "Rachel"

// POST /api/clone  (multipart: one or more "samples", plus "name")
// Creates an Instant Voice Clone from the setup recordings. Returns a voiceId.
elevenLabsRouter.post("/clone", upload.array("samples", 25), async (req, res) => {
  if (!hasElevenLabs()) {
    return res.status(503).json({ error: "elevenlabs_key_not_set", message: "ElevenLabs key not set" });
  }
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    return res.status(400).json({ error: "no_samples", message: "No voice samples uploaded" });
  }
  const name = (req.body?.name || "Saaf Awaaz User").toString().slice(0, 60);
  try {
    const form = new FormData();
    form.append("name", name);
    form.append("remove_background_noise", "true");
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const blob = new Blob([new Uint8Array(f.buffer)], { type: f.mimetype || "audio/webm" });
      form.append("files", blob, f.originalname || `sample-${i}.webm`);
    }
    const r = await fetch("https://api.elevenlabs.io/v1/voices/add", {
      method: "POST",
      headers: { "xi-api-key": elevenLabsKey() },
      body: form,
    });
    if (!r.ok) {
      const detail = await r.text();
      console.error("clone failed", r.status, detail.slice(0, 300));
      return res.status(502).json({ error: "upstream_failed", message: "Voice clone failed" });
    }
    const data = (await r.json()) as { voice_id?: string };
    return res.json({ voiceId: data.voice_id || "" });
  } catch (err) {
    console.error("clone error", err);
    return res.status(502).json({ error: "upstream_error", message: "Voice clone error" });
  }
});

// POST /api/tts  { text, voiceId?, lang? }
// Returns audio/mpeg bytes. Falls back = client uses browser speechSynthesis.
elevenLabsRouter.post("/tts", async (req, res) => {
  if (!hasElevenLabs()) {
    return res.status(503).json({ error: "elevenlabs_key_not_set", message: "ElevenLabs key not set" });
  }
  const text: string = (req.body?.text || "").toString().slice(0, 1000);
  if (!text.trim()) {
    return res.status(400).json({ error: "no_text", message: "No text to speak" });
  }
  const voiceId: string = (req.body?.voiceId || DEFAULT_VOICE_ID).toString();
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`, {
      method: "POST",
      headers: {
        "xi-api-key": elevenLabsKey(),
        "Content-Type": "application/json",
        Accept: "audio/mpeg",
      },
      body: JSON.stringify({
        text,
        // Multilingual model handles Hindi + Hinglish + English.
        model_id: "eleven_multilingual_v2",
        voice_settings: { stability: 0.5, similarity_boost: 0.75 },
      }),
    });
    if (!r.ok) {
      const detail = await r.text();
      console.error("tts failed", r.status, detail.slice(0, 300));
      return res.status(502).json({ error: "upstream_failed", message: "Text-to-speech failed" });
    }
    const buf = Buffer.from(await r.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Content-Length", buf.length.toString());
    return res.send(buf);
  } catch (err) {
    console.error("tts error", err);
    return res.status(502).json({ error: "upstream_error", message: "Text-to-speech error" });
  }
});
