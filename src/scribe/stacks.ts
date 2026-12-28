/** Missives in their stacks. A page with no stack is still to be sorted. */
export type Stacked = { id: string; at: number; stack?: string; /** Its place in the stack, once it has been moved. Those that came since follow it. */ order?: number };
export type Moved = { id: string; stack: string; order: number };

const place = (page: Stacked) => page.order ?? page.at;
export const inOrder = <T extends Stacked>(pages: T[]): T[] => [...pages].sort((a, b) => place(a) - place(b));

/** What a stack is called until the writer names it: its book, and when its photos were taken. */
export const stackName = (at: number, book = "") => [book.trim(), new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })].filter(Boolean).join(", ");

/** Unsorted first, then stacks with nothing in them yet (`also`), then the newest. */
export function stacksOf<T extends Stacked>(pages: T[], also: string[] = []): { name: string; pages: T[] }[] {
  const names = [...new Set([...also, ...pages.map((page) => page.stack ?? "")])];
  const stacks = names.map((name) => ({ name, pages: inOrder(pages.filter((page) => (page.stack ?? "") === name)) }));
  const rank = ({ name, pages: some }: (typeof stacks)[number]) => (name ? Math.max(...some.map((page) => page.at), some.length ? 0 : Number.MAX_VALUE) : Infinity);
  return stacks.sort((a, b) => (rank(a) === rank(b) ? a.name.localeCompare(b.name, undefined, { numeric: true }) : rank(b) - rank(a)));
}

/** What changes when a page is put in a stack, at a place counted without the page itself. */
export function putInStack(pages: Stacked[], id: string, stack: string, index = Infinity): Moved[] {
  const page = pages.find((item) => item.id === id);
  if (!page) return [];
  const there = inOrder(pages.filter((item) => item.id !== id && (item.stack ?? "") === stack));
  there.splice(Math.min(index, there.length), 0, page);
  return there.flatMap((item, at) => (item.order === at + 1 && (item.stack ?? "") === stack ? [] : [{ id: item.id, stack, order: at + 1 }]));
}
