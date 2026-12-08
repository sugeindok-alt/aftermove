import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
const headers = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};
export default defineConfig({
  plugins: [react()],
  server: {
    headers,
    // Build/install writes these generated assets while the Windows watcher
    // may still hold a file handle. They do not need hot-module reload.
    watch: { ignored: [/[\\/]public[\\/](engine|licenses|source)([\\/]|$)/, /[\\/]server-data[\\/]/] },
    // Online play: the game server (npm run server) handles /ws.
    proxy: {
      "/ws": { target: "ws://127.0.0.1:8787", ws: true },
      "/api": { target: "http://127.0.0.1:8787" },
    },
  },
  preview: { headers },
  test: { environment: "node", include: ["src/**/*.test.ts", "server/**/*.test.ts"] },
});
