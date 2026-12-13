import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Frontend build config. In production Express serves the built files from /public.
// In local dev, proxy /api to the Express server on :3000.
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:3000", ws: true, xfwd: true },
    },
  },
});
