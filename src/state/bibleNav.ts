/**
 * Opening an entry's page in the Story Bible from anywhere: the glossary, a
 * name in the manuscript. The page may not be showing yet, so the request
 * waits until it is.
 */
const EVENT = "novel-surgeon:open-entry";
let pending: string | null = null;

export function requestEntry(id: string): void {
  pending = id;
  window.dispatchEvent(new Event(EVENT));
}

/** The entry waiting to be opened, if any; taking it clears it. */
export function takeEntry(): string | null {
  const id = pending;
  pending = null;
  return id;
}

/** Opens the Story Bible at a tab (the page reads the remembered tab when it opens). */
export function bibleAtTab(tab: "overview" | "characters" | "world" | "relationships" | "family" | "maps" | "charts" | "appearances" | "glossary" | "languages" | "stats"): void {
  try {
    localStorage.setItem("novel-surgeon.bibleTab", tab);
  } catch {
    // Storage refused: the page opens at its last tab.
  }
  window.dispatchEvent(new Event(TAB_EVENT));
}

const TAB_EVENT = "novel-surgeon:bible-tab";
/** Heard by the Story Bible when it is open already. */
export function onTabRequest(listener: () => void): () => void {
  window.addEventListener(TAB_EVENT, listener);
  return () => window.removeEventListener(TAB_EVENT, listener);
}

export function onEntryRequest(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** The same for a map: asked for from a place's page, taken by the Maps tab, or the Charts tab for a chart. */
const MAP_EVENT = "novel-surgeon:open-map";
let pendingMap: { id: string; tab: "maps" | "charts" } | null = null;

export function requestMap(id: string, tab: "maps" | "charts" = "maps"): void {
  pendingMap = { id, tab };
  window.dispatchEvent(new Event(MAP_EVENT));
}

export function takeMap(): string | null {
  const id = pendingMap?.id ?? null;
  pendingMap = null;
  return id;
}

/** The tab it is on. */
export const mapWaiting = () => pendingMap?.tab ?? null;

export function onMapRequest(listener: () => void): () => void {
  window.addEventListener(MAP_EVENT, listener);
  return () => window.removeEventListener(MAP_EVENT, listener);
}
