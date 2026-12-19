import init, { analyze } from "bluepencil-node/browser";
import { chunkText } from "./chunk";
import { normalizeFindings } from "./normalize";
import type { Finding } from "./types";

let ready: Promise<unknown> | null = null;

function start(): Promise<unknown> {
  ready ??= init({ module_or_path: new URL("../../node_modules/bluepencil-node/browser/bluepencil_web_bg.wasm", import.meta.url) });
  return ready;
}

self.onmessage = (event: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = event.data;
  start()
    .then(() => {
      const findings: Finding[] = [];
      let truncated = false;
      let failed = 0;
      const chunks = chunkText(text);
      for (const chunk of chunks) {
        if (!chunk.text.trim()) continue;
        try {
          const parsed = JSON.parse(analyze(chunk.text, "markdown")) as { truncated?: boolean };
          if (parsed.truncated) truncated = true;
          for (const finding of normalizeFindings(parsed)) {
            findings.push({
              ...finding,
              id: `${finding.id}-${chunk.lineOffset}`,
              line: finding.line + chunk.lineOffset,
            });
          }
        } catch {
          failed += 1;
        }
      }
      const notes: string[] = [];
      if (chunks.length > 1) notes.push("This chapter is long, so it was read in sections.");
      if (truncated) notes.push("Some later notes were left out of a section.");
      if (failed) notes.push("Part of this chapter could not be read.");
      self.postMessage({ id, findings, note: notes.join(" ") || null });
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Blue Pencil could not start.";
      self.postMessage({ id, error: message });
    });
};
