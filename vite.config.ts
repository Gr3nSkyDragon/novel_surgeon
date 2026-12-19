import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { bookplateLibrary } from "./vite.library.ts";

export default defineConfig({
  plugins: [react(), bookplateLibrary()],
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_"],
  build: {
    target: "es2022",
    sourcemap: true,
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    exclude: ["bluepencil-node"],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
