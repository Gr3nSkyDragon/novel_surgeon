import { t } from "../i18n";
/** Named shelves of books on the project page. Kept in shelves.json beside the books. */

export type Shelf = {
  id: string;
  name: string;
  bookIds: string[];
  /** The books are a series: what changes about an entry in one is carried to the others. */
  synced?: boolean;
  /** The books' stories laid into each other, as series ids (see model/series). Unset when they follow one another. */
  story?: string[];
  /** Continuity checks the writer has waved through. */
  hidden?: string[];
};

const strings = (value: unknown): string[] => (Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && !!item))] : []);

export function parseShelves(value: unknown): Shelf[] {
  if (!value || typeof value !== "object") return [];
  const list = Array.isArray(value) ? value : (value as { shelves?: unknown }).shelves;
  if (!Array.isArray(list)) return [];
  const shelves: Shelf[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const raw = item as { id?: unknown; name?: unknown; bookIds?: unknown; synced?: unknown; story?: unknown; hidden?: unknown };
    const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const bookIds = Array.isArray(raw.bookIds) ? raw.bookIds.filter((book): book is string => typeof book === "string" && !!book) : [];
    shelves.push({
      id,
      name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : t("Shelf"),
      bookIds: [...new Set(bookIds)],
      ...(raw.synced === true ? { synced: true } : {}),
      ...(strings(raw.story).length ? { story: strings(raw.story) } : {}),
      ...(strings(raw.hidden).length ? { hidden: strings(raw.hidden) } : {}),
    });
  }
  return shelves;
}

/** Keep known book ids, in the saved order, and append any that are new. */
export function tidyOrder(order: string[], bookIds: string[]): string[] {
  const known = new Set(bookIds);
  const seen = new Set<string>();
  const next: string[] = [];
  for (const id of order) {
    if (!known.has(id) || seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  for (const id of bookIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    next.push(id);
  }
  return next;
}

export function parseOrder(value: unknown): string[] {
  if (!value || typeof value !== "object") return [];
  const list = Array.isArray(value) ? value : (value as { order?: unknown }).order;
  if (!Array.isArray(list)) return [];
  return list.filter((id): id is string => typeof id === "string" && !!id);
}

/** Drop books that are gone, and keep each book on only one shelf. */
export function tidyShelves(shelves: Shelf[], bookIds: string[]): Shelf[] {
  const known = new Set(bookIds);
  const placed = new Set<string>();
  return shelves.map((shelf) => ({
    ...shelf,
    bookIds: shelf.bookIds.filter((id) => {
      if (!known.has(id) || placed.has(id)) return false;
      placed.add(id);
      return true;
    }),
  }));
}

export function unshelvedIds(shelves: Shelf[], bookIds: string[], order: string[] = []): string[] {
  const placed = new Set(shelves.flatMap((shelf) => shelf.bookIds));
  const loose = bookIds.filter((id) => !placed.has(id));
  if (!order.length) return loose;
  const rank = new Map(order.map((id, index) => [id, index]));
  return [...loose].sort((left, right) => (rank.get(left) ?? loose.length) - (rank.get(right) ?? loose.length));
}

/** Put a book in an ordered list, optionally before another book already there. */
export function placeInOrder(order: string[], bookId: string, beforeId?: string | null): string[] {
  const ids = order.filter((id) => id !== bookId);
  if (!beforeId || beforeId === bookId) return [...ids, bookId];
  const at = ids.indexOf(beforeId);
  if (at < 0) return [...ids, bookId];
  ids.splice(at, 0, bookId);
  return ids;
}

export function moveBookToShelf(shelves: Shelf[], bookId: string, shelfId: string | null): Shelf[] {
  const next = shelves.map((shelf) => ({ ...shelf, bookIds: shelf.bookIds.filter((id) => id !== bookId) }));
  if (!shelfId) return next;
  return next.map((shelf) => (shelf.id === shelfId ? { ...shelf, bookIds: [...shelf.bookIds, bookId] } : shelf));
}

/** Put a book on a shelf, optionally before another book already there. */
export function placeBook(shelves: Shelf[], bookId: string, shelfId: string | null, beforeId?: string | null): Shelf[] {
  const next = moveBookToShelf(shelves, bookId, shelfId);
  if (!shelfId || !beforeId || beforeId === bookId) return next;
  return next.map((shelf) => {
    if (shelf.id !== shelfId) return shelf;
    const ids = shelf.bookIds.filter((id) => id !== bookId);
    const at = ids.indexOf(beforeId);
    if (at < 0) return { ...shelf, bookIds: [...ids, bookId] };
    ids.splice(at, 0, bookId);
    return { ...shelf, bookIds: ids };
  });
}

/** Move a shelf so it sits before another shelf, or after it. */
export function moveShelf(shelves: Shelf[], fromId: string, toId: string, after = false): Shelf[] {
  const from = shelves.findIndex((shelf) => shelf.id === fromId);
  if (from < 0) return shelves;
  const next = [...shelves];
  const [item] = next.splice(from, 1);
  const to = next.findIndex((shelf) => shelf.id === toId);
  if (to < 0) return shelves;
  next.splice(after ? to + 1 : to, 0, item);
  return next;
}
