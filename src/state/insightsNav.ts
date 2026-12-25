import { useSyncExternalStore } from "react";
import type { InsightsTab } from "../analysis/summary";

/** The Insights tab last looked at, kept so that going back lands there, and so other pages can open one. */
let tab: InsightsTab = "overview";
const listeners = new Set<() => void>();

export function insightsAtTab(next: InsightsTab): void {
  tab = next;
  for (const listener of listeners) listener();
}

export function useInsightsTab(): InsightsTab {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => tab,
  );
}
