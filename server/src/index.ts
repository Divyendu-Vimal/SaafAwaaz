import express from "express";
import path from "path";
import { statusRouter } from "./routes/status";
import { voiceRouter } from "./routes/voice";
import { cleanRouter } from "./routes/clean";
import { providers } from "./llm";
import { elevenLabsRouter } from "./routes/elevenlabs";
import { hasElevenLabs } from "./keys";
import { attachPhone } from "./phone";

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);

app.use(express.json({ limit: "2mb" }));

// ---- API ----
app.use("/api", statusRouter);
app.use("/api", voiceRouter);
app.use("/api", cleanRouter);
app.use("/api", elevenLabsRouter);

// Simple health check.
app.get("/api/health", (_req, res) => res.json({ ok: true }));

// ---- Static frontend ----
// In the Docker image the built React app lives in ./public (next to dist/).
const publicDir = path.resolve(__dirname, "..", "public");
app.use(express.static(publicDir));

// SPA fallback: any non-API route returns index.html so client routing works.
app.get(/^\/(?!api\/).*/, (_req, res) => {
  res.sendFile(path.join(publicDir, "index.html"), (err) => {
    if (err) {
      res
        .status(200)
        .send(
          "<h1>Saaf Awaaz</h1><p>Frontend build not found. Run <code>docker compose up --build</code>.</p>"
        );
    }
  });
});

const server = app.listen(PORT, () => {
  console.log(`Saaf Awaaz listening on http://localhost:${PORT}`);
  console.log(`  Cleanup model:  ${providers().map((p) => p.name).join(" then ") || "none (built-in rules)"}`);
  console.log(`  ElevenLabs key: ${hasElevenLabs() ? "set" : "not set"}`);
});
attachPhone(server);
