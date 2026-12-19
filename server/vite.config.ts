import { defineConfig } from "vite";

// Bundles the books-folder code into one file the packaged desktop app can load.
export default defineConfig({
  publicDir: false,
  build: {
    ssr: "server/library.ts",
    outDir: "dist-electron",
    target: "node22",
    rollupOptions: { output: { format: "cjs", entryFileNames: "library.cjs" } },
  },
});
