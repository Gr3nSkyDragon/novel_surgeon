import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { novelSurgeonLibrary } from "./server/vitePlugin.ts";

// Dictation runs the speech model on several threads, which browsers only
// allow on a page cut off from other sites (see also electron/main.cjs).
const isolated = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

export default defineConfig({
  plugins: [react(), novelSurgeonLibrary()],
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    headers: isolated,
  },
  resolve: {
    alias: {
      // The plain WebAssembly runtime: half the size of the graphics-card one, and it works everywhere.
      "onnxruntime-web/webgpu": "onnxruntime-web/wasm",
    },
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
    exclude: ["bluepencil-node", "@huggingface/transformers"],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
