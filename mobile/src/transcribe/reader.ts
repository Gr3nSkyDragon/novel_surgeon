import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useSyncExternalStore } from "react";

/** Reads handwritten pages on the phone itself. Nothing leaves it. Only some Androids can; see PagesPlugin.java. */
type PagesPlugin = {
  status(): Promise<ReaderState>;
  download(): Promise<void>;
  read(options: { jpeg: string }): Promise<{ text: string }>;
  stop(): Promise<void>;
  remove(): Promise<void>;
  addListener(event: "progress", hear: (news: { missing: number }) => void): Promise<PluginListenerHandle>;
};
const Pages = registerPlugin<PagesPlugin>("Pages");

/** `missing` is how much of the model is still to be downloaded, in bytes. */
export type ReaderState = { able: boolean; ready: boolean; missing: number };

let state: ReaderState = { able: false, ready: false, missing: 0 };
const watchers = new Set<() => void>();
export const usePageReader = () =>
  useSyncExternalStore(
    (watch) => (watchers.add(watch), () => watchers.delete(watch)),
    () => state,
  );

async function look(): Promise<void> {
  if (Capacitor.getPlatform() !== "android") return;
  state = await Pages.status().catch(() => state);
  watchers.forEach((watch) => watch());
}
void look();

/** Settles once the model is here. `hear` is told what is left, or -1 while it is checked. */
export async function downloadModel(hear: (missing: number) => void): Promise<void> {
  const listener = await Pages.addListener("progress", ({ missing }) => hear(missing));
  await Pages.download().finally(() => (void listener.remove(), look()));
}

export const readPage = async (jpeg: string): Promise<string> => (await Pages.read({ jpeg })).text;
export const stopReader = () => void Pages.stop().catch(() => {});
export const removeModel = () => Pages.remove().then(look);
export const wasStopped = (reason: unknown) => (reason as { code?: string } | null)?.code === "STOPPED";
/** It has no chip that can. */
export const isUnable = (reason: unknown) => (reason as { code?: string } | null)?.code === "UNABLE";
/** What the engine said, for a report. */
export const detailsOf = (reason: unknown) => (reason as { data?: { details?: string } } | null)?.data?.details;
export const gigabytes = (bytes: number) => `${(Math.max(bytes, 1e7) / 1e9).toFixed(bytes < 1e9 ? 2 : 1)} GB`;
