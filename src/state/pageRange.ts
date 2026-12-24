import { useSyncExternalStore } from "react";

/** Which chapters the continuous page shows: from one through another, or null for the whole book. Not remembered between launches. */
export type PageRange = { from: string; to: string } | null;

let range: PageRange = null;
const listeners = new Set<() => void>();

export function setPageRange(next: PageRange): void {
  if (next?.from === range?.from && next?.to === range?.to) return;
  range = next;
  for (const listener of listeners) listener();
}

export function usePageRange(): PageRange {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => range,
  );
}

/** The chapters a range covers, in the book's order, whichever end was picked first. Everything, if a chapter of it is gone. */
export function chaptersIn(order: string[], span: PageRange): string[] {
  if (!span) return order;
  const ends = [order.indexOf(span.from), order.indexOf(span.to)];
  if (ends.includes(-1)) return order;
  return order.slice(Math.min(...ends), Math.max(...ends) + 1);
}
