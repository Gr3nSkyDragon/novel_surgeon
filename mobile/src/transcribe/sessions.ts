/** Pictures of one project taken within this long of each other make one stack. */
const GAP = 10 * 60_000;
type Taken = { id: string; at: number; project: string; /** When the first picture of its stack was taken. Those from before there were stacks have none. */ session?: number };

/** Which stack a picture taken now goes in: the last one, if that is still fresh. */
export function sessionFor(pages: Taken[], project: string, now: number): number {
  const last = pages.filter((page) => page.project === project && page.at <= now).sort((a, b) => b.at - a.at)[0];
  return last && now - last.at <= GAP ? (last.session ?? last.at) : now;
}

/** The stacks, newest first, each in the order its pictures were taken. */
export function sessionsOf<T extends Taken>(pages: T[]): { project: string; at: number; pages: T[] }[] {
  const stacks: { project: string; at: number; pages: T[] }[] = [];
  for (const page of [...pages].sort((a, b) => a.at - b.at)) {
    const own = stacks.filter((stack) => stack.project === page.project);
    const stack = page.session === undefined ? own.find(({ pages: some }) => page.at - some.at(-1)!.at <= GAP) : own.find(({ at }) => at === page.session);
    if (stack) stack.pages.push(page);
    else stacks.push({ project: page.project, at: page.session ?? page.at, pages: [page] });
  }
  return stacks.sort((a, b) => b.at - a.at);
}
