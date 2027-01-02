import { language, spoken, t } from "../i18n";
import { withoutNotes } from "../model/markdown";
import { normalizeFindings } from "./normalize";
import type { Finding } from "./types";

export type AnalysisResult = {
  findings: Finding[];
  note: string | null;
};

type Response = { id: number; findings?: Finding[]; note?: string | null; error?: string };

type Job = { id: number; text: string; resolve: (result: AnalysisResult) => void; reject: (reason: Error) => void };
type Reader = { worker: Worker; job: Job | null };

/** Opening a book reads every chapter: a few readers share that. After it one stays, for the chapter being written. */
const MOST_READERS = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
let readers: Reader[] = [];
let queue: Job[] = [];
let sequence = 0;

function addReader(): Reader {
  const reader: Reader = { worker: new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }), job: null };
  if (language() !== "en") reader.worker.postMessage({ speak: spoken() });
  reader.worker.addEventListener("message", ({ data }: MessageEvent<Response>) => {
    const { job } = reader;
    if (!job || data.id !== job.id) return;
    reader.job = null;
    if (data.error) job.reject(new Error(data.error));
    else job.resolve({ findings: data.findings ?? [], note: data.note ?? null });
    handOut();
  });
  reader.worker.addEventListener("error", () => {
    dismiss(reader);
    // Whatever stopped it would likely stop the next one too: the rest waits for the next change.
    const stopped = [...(reader.job ? [reader.job] : []), ...queue];
    queue = [];
    for (const job of stopped) job.reject(new Error(t("Blue Pencil stopped while reading this chapter.")));
  });
  readers.push(reader);
  return reader;
}

function dismiss(reader: Reader): void {
  readers = readers.filter((item) => item !== reader);
  reader.worker.terminate();
}

function handOut(): void {
  while (queue.length) {
    const reader = readers.find((item) => !item.job) ?? (readers.length < MOST_READERS ? addReader() : null);
    if (!reader) return;
    const job = queue.shift()!;
    reader.job = job;
    reader.worker.postMessage({ id: job.id, text: job.text });
  }
  for (const reader of readers.slice(1)) if (!reader.job) dismiss(reader);
}

export function analyzeProse(text: string): Promise<AnalysisResult> {
  if (!text.trim()) return Promise.resolve({ findings: [], note: null });
  return new Promise((resolve, reject) => {
    queue.push({ id: ++sequence, text, resolve, reject });
    handOut();
  });
}

// Results keyed by the chapter's exact text: editing one chapter re-reads only that chapter.
const cache = new Map<string, AnalysisResult>();
const CACHE_LIMIT = 1000;

/** Chapters being read now, so that an edit elsewhere in the meantime doesn't have them read twice. */
const reading = new Map<string, Promise<AnalysisResult>>();

function analyzeCached(chapter: string): Promise<AnalysisResult> {
  const text = withoutNotes(chapter);
  const hit = cache.get(text);
  if (hit) return Promise.resolve(hit);
  const under = reading.get(text);
  if (under) return under;
  const result = analyzeProse(text)
    .then((found) => {
      if (cache.size >= CACHE_LIMIT) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined) cache.delete(oldest);
      }
      cache.set(text, found);
      return found;
    })
    .finally(() => reading.delete(text));
  reading.set(text, result);
  return result;
}

export async function analyzeBook(
  chapters: { id: string; title: string; prose: string }[],
): Promise<AnalysisResult> {
  const findings: Finding[] = [];
  const notes: string[] = [];
  const results = await Promise.all(chapters.map((chapter) => analyzeCached(chapter.prose)));
  for (const [index, chapter] of chapters.entries()) {
    const result = results[index];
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
