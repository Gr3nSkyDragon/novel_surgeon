import { normalizeFindings } from "./normalize";
import type { Finding } from "./types";

type Response = { id: number; findings?: Finding[]; error?: string };

let worker: Worker | null = null;
let sequence = 0;

export function analyzeProse(text: string): Promise<Finding[]> {
  if (!text.trim()) return Promise.resolve([]);
  const current = worker ?? new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker = current;
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<Response>) => {
      if (event.data.id !== id) return;
      current.removeEventListener("message", onMessage);
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data.findings ?? []);
    };
    current.addEventListener("message", onMessage);
    current.postMessage({ id, text });
  });
}

export { normalizeFindings };
