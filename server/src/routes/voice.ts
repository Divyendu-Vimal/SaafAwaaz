import { Router } from "express";
import { spawn } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { randomUUID } from "crypto";
import multer from "multer";
import { fishKey, hasFish } from "../keys";
import { isLocal } from "../phone";

// Keyless voice for local demos: renders speech to a real audio file with the
// macOS built-in voices, so the same audio can be replayed and sent to the
// listener. On other systems it answers 503 and the browser voice is used.
export const voiceRouter = Router();

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 12 } });
const VOICE_ID = /^[a-f0-9]{16,64}$/i;

// Speech in the user's own cloned voice (Fish Audio). Null if it can't be done.
async function fishSpeech(text: string, voiceId: string): Promise<Buffer | null> {
  try {
    const r = await fetch("https://api.fish.audio/v1/tts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${fishKey()}`,
        "Content-Type": "application/json",
        model: process.env.FISH_TTS_MODEL || "s3-pro-free",
      },
      body: JSON.stringify({ text, reference_id: voiceId, format: "mp3" }),
      signal: AbortSignal.timeout(12000),
    });
    if (!r.ok) {
      console.error("fish tts failed", r.status, (await r.text()).slice(0, 200));
      return null;
    }
    return Buffer.from(await r.arrayBuffer());
  } catch (err: any) {
    console.error("fish tts error", err.message);
    return null;
  }
}

// POST /api/my-voice (multipart: samples[], texts as JSON, consent=yes)
// Creates a private voice. The recordings are passed through, never stored here.
voiceRouter.post("/my-voice", upload.array("samples", 12), async (req, res) => {
  if (!isLocal(req)) return res.status(403).json({ error: "local_only" });
  if (!hasFish()) return res.status(503).json({ error: "fish_key_not_set" });
  const files = (req.files as Express.Multer.File[]) || [];
  if (req.body?.consent !== "yes" || files.length === 0) return res.status(400).json({ error: "bad_request" });
  let texts: string[] = [];
  try {
    texts = JSON.parse(req.body.texts || "[]");
  } catch {
    /* Fish transcribes the audio itself if texts are missing */
  }
  try {
    const form = new FormData();
    form.append("type", "tts");
    form.append("title", "Saaf Awaaz voice");
    form.append("train_mode", "fast");
    form.append("visibility", "private");
    files.forEach((f, i) => {
      form.append("voices", new Blob([new Uint8Array(f.buffer)], { type: "audio/wav" }), `clip-${i}.wav`);
      if (texts.length === files.length) form.append("texts", String(texts[i]));
    });
    const r = await fetch("https://api.fish.audio/model", {
      method: "POST",
      headers: { Authorization: `Bearer ${fishKey()}` },
      body: form,
      signal: AbortSignal.timeout(90000),
    });
    const data: any = await r.json().catch(() => ({}));
    if (!r.ok || !data._id) {
      console.error("fish clone failed", r.status, JSON.stringify(data).slice(0, 300));
      return res.status(502).json({ error: "clone_failed", message: data.message || `Fish Audio error ${r.status}` });
    }
    console.log("voice created at Fish Audio");
    return res.json({ voiceId: data._id });
  } catch (err: any) {
    console.error("fish clone error", err.message);
    return res.status(502).json({ error: "clone_failed", message: "Could not reach Fish Audio" });
  }
});

voiceRouter.delete("/my-voice/:id", async (req, res) => {
  if (!isLocal(req)) return res.status(403).json({ error: "local_only" });
  if (!hasFish() || !VOICE_ID.test(req.params.id)) return res.status(400).json({ error: "bad_request" });
  try {
    const r = await fetch(`https://api.fish.audio/model/${req.params.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${fishKey()}` },
    });
    if (!r.ok && r.status !== 404) return res.status(502).json({ error: "delete_failed" });
    return res.json({ ok: true });
  } catch {
    return res.status(502).json({ error: "delete_failed" });
  }
});

const VOICES: Record<string, string> = { en: "Rishi", hi: "Lekha", both: "Lekha" };

function render(args: string[], text: string): Promise<boolean> {
  return new Promise((resolve) => {
    // Text goes through stdin, never the command line or a shell.
    const p = spawn("say", args, { stdio: ["pipe", "ignore", "ignore"], timeout: 15000 });
    p.on("error", () => resolve(false));
    p.on("close", (code) => resolve(code === 0));
    p.stdin.end(text);
  });
}

// POST /api/voice  { text, lang, voiceId? }  ->  audio
// X-Voice says which voice was actually used: "mine" or "ai".
voiceRouter.post("/voice", async (req, res) => {
  const text = (req.body?.text || "").toString().slice(0, 600).trim();
  if (!text) return res.status(400).json({ error: "no_text" });

  const voiceId = String(req.body?.voiceId || "");
  if (VOICE_ID.test(voiceId) && hasFish() && isLocal(req)) {
    const mine = await fishSpeech(text, voiceId);
    if (mine) {
      res.setHeader("Content-Type", "audio/mpeg");
      res.setHeader("X-Voice", "mine");
      return res.send(mine);
    }
  }

  if (process.platform !== "darwin") {
    return res.status(503).json({ error: "no_system_voice" });
  }
  const voice = VOICES[req.body?.lang] || VOICES.en;
  const file = path.join(os.tmpdir(), `saaf-${randomUUID()}.wav`);
  const out = ["-o", file, "--data-format=LEI16@22050"];
  try {
    // Fall back to the system default if the preferred voice isn't installed.
    const ok = (await render(["-v", voice, ...out], text)) || (await render(out, text));
    if (!ok) return res.status(502).json({ error: "voice_failed" });
    const buf = await fs.readFile(file);
    res.setHeader("Content-Type", "audio/wav");
    res.setHeader("X-Voice", "ai");
    return res.send(buf);
  } catch (err) {
    console.error("voice error", err);
    return res.status(502).json({ error: "voice_error" });
  } finally {
    void fs.unlink(file).catch(() => {});
  }
});
