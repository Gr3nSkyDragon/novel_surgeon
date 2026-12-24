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
export function bibleAtTab(tab: "overview" | "characters" | "world" | "relationships" | "appearances" | "glossary"): void {
  try {
    localStorage.setItem("novel-surgeon.bibleTab", tab);
  } catch {
    // Storage refused: the page opens at its last tab.
  }
}

export function onEntryRequest(listener: () => void): () => void {
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
