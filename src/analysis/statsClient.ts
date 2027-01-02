import { language, spoken, t } from "../i18n";
import type { BookStats, StatsChapterInput } from "./stats";

let worker: Worker | null = null;
let sequence = 0;
const waiting = new Map<number, { channel: string; resolve: (stats: BookStats) => void; reject: (error: Error) => void }>();

function ensureWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL("./statsWorker.ts", import.meta.url), { type: "module" });
  if (language() !== "en") created.postMessage({ speak: spoken() });
  created.addEventListener("message", (event: MessageEvent<{ id: number; stats?: BookStats; error?: string }>) => {
    const pending = waiting.get(event.data.id);
    if (!pending) return;
    waiting.delete(event.data.id);
    if (event.data.stats) pending.resolve(event.data.stats);
    else pending.reject(new Error(event.data.error ?? t("The statistics could not be computed.")));
  });
  created.addEventListener("error", () => {
    for (const pending of waiting.values()) pending.reject(new Error(t("The statistics worker stopped.")));
    waiting.clear();
    if (worker === created) worker = null;
    created.terminate();
  });
  worker = created;
  return created;
}

/** Computes statistics off the main thread. Per channel, only the latest request resolves. */
export function analyzeStats(chapters: StatsChapterInput[], channel = "book"): Promise<BookStats> {
  const current = ensureWorker();
  const id = ++sequence;
  for (const [staleId, pending] of waiting) {
    if (staleId < id && pending.channel === channel) {
      waiting.delete(staleId);
      pending.reject(new Error("superseded"));
    }
  }
  return new Promise((resolve, reject) => {
    waiting.set(id, { channel, resolve, reject });
    current.postMessage({ id, chapters });
  });
}
