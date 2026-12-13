import { Router } from "express";
import { hasElevenLabs, hasFish } from "../keys";
import { providers } from "../llm";

export const statusRouter = Router();

// GET /api/status
// Tells the UI which keys are set so it can show "Free mode" / "Enhanced mode".
// Returns booleans only — never the key values themselves.
statusRouter.get("/status", (_req, res) => {
  const cleaners = providers().map((p) => p.name);
  const llm = cleaners.length > 0;
  const elevenlabs = hasElevenLabs();
  res.json({
    openai: false, // OpenAI is no longer used
    elevenlabs,
    fish: hasFish(),
    llm,
    cleaners,
    mode: llm ? "enhanced" : "free",
  });
});
