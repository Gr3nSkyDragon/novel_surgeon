import init, { analyze } from "bluepencil-node/browser";
import { normalizeFindings } from "./normalize";

let ready: Promise<unknown> | null = null;

function start(): Promise<unknown> {
  ready ??= init({ module_or_path: new URL("../../node_modules/bluepencil-node/browser/bluepencil_web_bg.wasm", import.meta.url) });
  return ready;
}

self.onmessage = (event: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = event.data;
  start()
    .then(() => {
      const findings = normalizeFindings(JSON.parse(analyze(text, "markdown")));
      self.postMessage({ id, findings });
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : "Blue Pencil could not start.";
      self.postMessage({ id, error: message });
    });
};
