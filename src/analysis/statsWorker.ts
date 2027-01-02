import { setWords, t, type Spoken } from "../i18n";
import { computeBookStats, type StatsChapterInput } from "./stats";

self.onmessage = (event: MessageEvent<{ id: number; chapters: StatsChapterInput[] } & { speak?: Spoken }>) => {
  if (event.data.speak) return setWords(event.data.speak.language, event.data.speak.words);
  const { id, chapters } = event.data;
  try {
    self.postMessage({ id, stats: computeBookStats(chapters) });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : t("The statistics could not be computed.") });
  }
};
