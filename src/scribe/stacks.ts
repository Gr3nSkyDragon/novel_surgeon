/** Loose pages in their stacks. A page with no stack is still to be sorted. */
export type Stacked = { id: string; at: number; stack?: string; /** Its place in the stack, once it has been moved. Those that came since follow it. */ order?: number };
export type Moved = { id: string; stack: string; order: number };

const place = (page: Stacked) => page.order ?? page.at;
export const inOrder = <T extends Stacked>(pages: T[]): T[] => [...pages].sort((a, b) => place(a) - place(b));

/** Unsorted first, then the stacks by name. `also` are stacks with nothing in them yet. */
export function stacksOf<T extends Stacked>(pages: T[], also: string[] = []): { name: string; pages: T[] }[] {
  const names = [...new Set([...pages.map((page) => page.stack ?? ""), ...also])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return names.map((name) => ({ name, pages: inOrder(pages.filter((page) => (page.stack ?? "") === name)) }));
}

/** What changes when a page is put in a stack, at a place counted without the page itself. */
export function putInStack(pages: Stacked[], id: string, stack: string, index = Infinity): Moved[] {
  const page = pages.find((item) => item.id === id);
  if (!page) return [];
  const there = inOrder(pages.filter((item) => item.id !== id && (item.stack ?? "") === stack));
  there.splice(Math.min(index, there.length), 0, page);
  return there.flatMap((item, at) => (item.order === at + 1 && (item.stack ?? "") === stack ? [] : [{ id: item.id, stack, order: at + 1 }]));
}
