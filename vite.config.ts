import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { novelSurgeonLibrary } from "./server/vitePlugin.ts";

// Dictation runs the speech model on several threads, which browsers only
// allow on a page cut off from other sites (see also electron/main.cjs).
const isolated = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
};

// Sent on every reply. Vite's own `server.headers` leaves them off "not
// modified" ones, so a browser that saved a worker before these headers
// existed would go on refusing to start it, and Insights would stay empty.
function isolation(): Plugin {
  const addHeaders: Connect.NextHandleFunction = (_request, response, next) => {
    for (const [name, value] of Object.entries(isolated)) response.setHeader(name, value);
    next();
  };
  return {
    name: "novel-surgeon-isolation",
    configureServer: (server) => void server.middlewares.use(addHeaders),
    configurePreviewServer: (server) => void server.middlewares.use(addHeaders),
  };
}

export default defineConfig({
  plugins: [isolation(), react(), novelSurgeonLibrary()],
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
  },
  resolve: {
    alias: {
      // The plain WebAssembly runtime: half the size of the graphics-card one, and it works everywhere.
      "onnxruntime-web/webgpu": "onnxruntime-web/wasm",
    },
  },
  build: {
    target: "es2022",
    sourcemap: true,
  },
  worker: {
    format: "es",
  },
  optimizeDeps: {
    exclude: ["bluepencil-node", "harper.js", "@huggingface/transformers"],
    // What the background workers use. Vite doesn't look inside workers when it
    // starts, so it would find these on first use and reload the page, which
    // closes the open book: the first Dictate did just that.
    entries: ["index.html", "src/**/*orker.ts"],
    include: ["@huggingface/transformers > onnxruntime-web/webgpu"],
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
  },
});
