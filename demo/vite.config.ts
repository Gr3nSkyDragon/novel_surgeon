import fs from "node:fs";
import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

// npm run demo: the sample book on the website, in website/demo.
const here = import.meta.dirname;
const root = path.resolve(here, "..");
const out = path.join(root, "website/demo");
const at = (file: string) => path.join(root, file).replaceAll("\\", "/");

/** The books folder is the one in demo/library.ts. */
function inThePage(): Plugin {
  return {
    name: "demo-library",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (!/\/library$/.test(source) || !importer || importer.replaceAll("\\", "/").includes("/demo/")) return null;
      const found = await this.resolve(source, importer, { ...options, skipSelf: true });
      return found?.id.startsWith(at("src/storage/library.ts")) ? at("demo/library.ts") : null;
    },
    load(id) {
      // The app's own sample is made up, so the tutorial's book stands in for it here.
      return id.replaceAll("\\", "/").split("?")[0] === at("src/model/sample.ts") ? 'export { createPracticeDraft as createSample } from "./practiceDraft";' : null;
    },
    generateBundle() {
      const books: Record<string, Record<string, string | { base64: string }>> = {};
      const from = path.join(here, "books");
      for (const file of fs.readdirSync(from, { recursive: true, encoding: "utf8" })) {
        const full = path.join(from, file);
        const [book, ...rest] = file.replaceAll("\\", "/").split("/");
        if (!rest.length || !fs.statSync(full).isFile()) continue;
        (books[book] ??= {})[rest.join("/")] = /\.(md|json|toml)$/.test(file) ? fs.readFileSync(full, "utf8") : { base64: fs.readFileSync(full, "base64") };
      }
      const shelves = JSON.parse(fs.readFileSync(path.join(from, "shelves.json"), "utf8")) as unknown;
      this.emitFile({ type: "asset", fileName: "books.json", source: JSON.stringify({ shelves, books }) });
    },
    closeBundle() {
      // The speech files are only of use with the models, which are left out.
      fs.rmSync(path.join(out, "voice"), { recursive: true, force: true });
    },
  };
}

/** The speech models are too big for a web page, so their workers only say so. */
function withoutSpeech(): Plugin {
  const answer = (unsure: string) => `onmessage = ({ data }) => ${unsure}postMessage({ type: "failed", message: "only in the desktop app" });`;
  return {
    name: "demo-without-speech",
    enforce: "pre",
    load(id) {
      const file = id.replaceAll("\\", "/").split("?")[0];
      if (file === at("src/voice/worker.ts")) return answer('data.type === "unsure" ? postMessage({ type: "unsure", id: data.id, words: [] }) : ');
      if (file === at("src/dictation/worker.ts")) return answer("");
      return null;
    },
  };
}

export default defineConfig({
  root: here,
  base: "/demo/",
  publicDir: path.join(root, "public"),
  plugins: [inThePage(), react()],
  build: { target: "es2022", outDir: out, emptyOutDir: true, chunkSizeWarningLimit: 3000 },
  worker: { format: "es", plugins: () => [withoutSpeech()] },
});
