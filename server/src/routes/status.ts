import { Router } from "express";
import { hasOpenAI, hasElevenLabs } from "../keys";

export const statusRouter = Router();

// GET /api/status
// Tells the UI which keys are set so it can show "Free mode" / "Enhanced mode".
// Returns booleans only — never the key values themselves.
statusRouter.get("/status", (_req, res) => {
  const openai = hasOpenAI();
  const elevenlabs = hasElevenLabs();
  res.json({
    openai,
    elevenlabs,
    // "enhanced" needs at least OpenAI (transcribe + cleanup). ElevenLabs only
    // adds the cloned voice; without it Enhanced mode still cleans speech.
    mode: openai ? "enhanced" : "free",
  });
});
