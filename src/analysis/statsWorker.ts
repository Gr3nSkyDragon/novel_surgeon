import { computeBookStats, type StatsChapterInput } from "./stats";

self.onmessage = (event: MessageEvent<{ id: number; chapters: StatsChapterInput[] }>) => {
  const { id, chapters } = event.data;
  try {
    self.postMessage({ id, stats: computeBookStats(chapters) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : "The statistics could not be computed." });
  }
};
