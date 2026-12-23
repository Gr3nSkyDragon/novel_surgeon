import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  // The desktop code shared with this app finds its packages here.
  resolve: { dedupe: ["jszip", "react", "@tiptap/core", "@tiptap/pm"] },
  build: { target: "es2022", modulePreload: false },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
