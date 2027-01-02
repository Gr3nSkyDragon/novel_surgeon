import { slimBinary } from "harper.js/slimBinary";
import { openHarper, type HarperReader } from "./harper";

/** Reads paragraphs for grammar, away from the page being written on. */
const readers = new Map<boolean, Promise<HarperReader>>();

self.onmessage = async ({ data }: MessageEvent<{ id: number; texts: string[]; british: boolean }>) => {
  const { id, texts, british } = data;
  try {
    if (!readers.has(british)) readers.set(british, openHarper(slimBinary, british));
    self.postMessage({ id, found: await (await readers.get(british)!)(texts) });
  } catch (reason) {
    self.postMessage({ id, error: reason instanceof Error ? reason.message : String(reason) });
  }
};
