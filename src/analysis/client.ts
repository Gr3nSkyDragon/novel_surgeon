import { withoutNotes } from "../model/markdown";
import { normalizeFindings } from "./normalize";
import type { Finding } from "./types";

export type AnalysisResult = {
  findings: Finding[];
  note: string | null;
};

type Response = { id: number; findings?: Finding[]; note?: string | null; error?: string };

let worker: Worker | null = null;
let sequence = 0;

function ensureWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker = created;
  created.addEventListener("error", () => {
    if (worker === created) worker = null;
    created.terminate();
  });
  return created;
}

export function analyzeProse(text: string): Promise<AnalysisResult> {
  if (!text.trim()) return Promise.resolve({ findings: [], note: null });
  const current = ensureWorker();
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<Response>) => {
      if (event.data.id !== id) return;
      current.removeEventListener("message", onMessage);
      if (event.data.error) reject(new Error(event.data.error));
      else resolve({ findings: event.data.findings ?? [], note: event.data.note ?? null });
    };
    current.addEventListener("message", onMessage);
    current.addEventListener(
      "error",
      () => {
        current.removeEventListener("message", onMessage);
        reject(new Error("Blue Pencil stopped while reading this chapter."));
      },
      { once: true },
    );
    current.postMessage({ id, text });
  });
}

// Results keyed by the chapter's exact text: editing one chapter re-reads only that chapter.
const cache = new Map<string, AnalysisResult>();
const CACHE_LIMIT = 400;

async function analyzeCached(chapter: string): Promise<AnalysisResult> {
  const text = withoutNotes(chapter);
  const hit = cache.get(text);
  if (hit) return hit;
  const result = await analyzeProse(text);
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(text, result);
  return result;
}

export async function analyzeBook(
  chapters: { id: string; title: string; prose: string }[],
): Promise<AnalysisResult> {
  const findings: Finding[] = [];
  const notes: string[] = [];
  for (const chapter of chapters) {
    const result = await analyzeCached(chapter.prose);
    if (result.note) notes.push(`${chapter.title}: ${result.note}`);
    for (const finding of result.findings) {
      findings.push({
        ...finding,
        id: `${chapter.id}-${finding.id}`,
        chapterId: chapter.id,
        chapterTitle: chapter.title,
      });
    }
  }
  return { findings, note: notes[0] ?? null };
}

export { normalizeFindings };
