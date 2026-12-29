import { useSyncExternalStore } from "react";

/**
 * Updates of the installed app (electron/updates.cjs does the work). On the
 * development server or in a browser there is nothing to update, and `status`
 * stays null.
 */
export type UpdateStatus = {
  version: string;
  auto: boolean;
  state: "idle" | "checking" | "current" | "downloading" | "ready" | "manual" | "failed";
  latest: string | null;
  progress: number;
  message: string | null;
  page: string;
  outcome: { ok: boolean; version: string } | null;
};

let status: UpdateStatus | null = null;
const listeners = new Set<() => void>();
let timer = 0;

export function useUpdates(): UpdateStatus | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
  );
}

async function ask(action = "", body?: unknown): Promise<void> {
  try {
    const reply = await fetch(`/api/updates${action && `/${action}`}`, action ? { method: "POST", body: JSON.stringify(body ?? {}) } : undefined);
    // A web server answers with a page of its own, or not at all.
    if (!reply.ok || !reply.headers.get("content-type")?.includes("json")) return;
    const next = (await reply.json()) as UpdateStatus;
    if (JSON.stringify(next) !== JSON.stringify(status)) {
      status = next;
      for (const listener of listeners) listener();
    }
    watch();
  } catch {
    // Nobody to ask.
  }
}

/** Look again soon while something is happening or about to, and now and then otherwise. */
function watch(): void {
  window.clearTimeout(timer);
  if (!status) return;
  const busy = status.state === "checking" || status.state === "downloading";
  timer = window.setTimeout(() => void ask(), busy ? 700 : status.state === "idle" && status.auto ? 2000 : 30_000);
}

export const startUpdates = () => ask();
export const checkForUpdate = () => ask("check");
export const setAutoUpdate = (auto: boolean) => ask("auto", { auto });
export const outcomeSeen = () => ask("seen");
/** Closes the app the usual way, so everything is saved, then opens the new version. */
export const restartToUpdate = () => ask("restart");
