import express from "express";
import path from "path";
import { statusRouter } from "./routes/status";
import { openaiRouter } from "./routes/openai";
import { elevenLabsRouter } from "./routes/elevenlabs";
import { hasOpenAI, hasElevenLabs } from "./keys";

const app = express();
const PORT = parseInt(process.env.PORT || "3000", 10);

app.use(express.json({ limit: "2mb" }));

// ---- API ----
app.use("/api", statusRouter);
app.use("/api", openaiRouter);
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

app.listen(PORT, () => {
  console.log(`Saaf Awaaz listening on http://localhost:${PORT}`);
  console.log(`  OpenAI key:     ${hasOpenAI() ? "set (Enhanced)" : "not set (Free mode)"}`);
  console.log(`  ElevenLabs key: ${hasElevenLabs() ? "set" : "not set"}`);
});
