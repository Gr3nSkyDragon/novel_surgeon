/** Where the spare covers sit: in stacks of one or more, some of them in groups. */
export type CoverGroup = { id: string; name: string; /** Each stack is the covers' file names, the top one first. */ stacks: string[][] };
export type Arrangement = { loose: string[][]; groups: CoverGroup[] };

/** The part of the page a stack is in: a group's id, or "" for none. */
export const stacksIn = (arrangement: Arrangement, group: string): string[][] => (group ? arrangement.groups.find(({ id }) => id === group)?.stacks ?? [] : arrangement.loose);

const mapStacks = (arrangement: Arrangement, change: (stacks: string[][], group: string) => string[][]): Arrangement => ({
  loose: change(arrangement.loose, ""),
  groups: arrangement.groups.map((group) => ({ ...group, stacks: change(group.stacks, group.id) })),
});

/** Reads what was saved, whatever state it is in. */
export function parseArrangement(value: unknown): Arrangement {
  const raw = (value && typeof value === "object" ? value : {}) as { loose?: unknown; groups?: unknown };
  const list = (item: unknown): unknown[] => (Array.isArray(item) ? item : []);
  const seen = new Set<string>();
  const stacks = (item: unknown): string[][] =>
    list(item)
      .map((stack) => list(stack).filter((name): name is string => typeof name === "string" && !!name && !seen.has(name) && !!seen.add(name)))
      .filter((stack) => stack.length);
  const ids = new Set<string>();
  const groups = list(raw.groups).flatMap((item): CoverGroup[] => {
    const { id, name, stacks: inside } = (item && typeof item === "object" ? item : {}) as { id?: unknown; name?: unknown; stacks?: unknown };
    if (typeof id !== "string" || !id || ids.has(id)) return [];
    ids.add(id);
    return [{ id, name: typeof name === "string" ? name : "", stacks: stacks(inside) }];
  });
  return { groups, loose: stacks(raw.loose) };
}

/** The arrangement of the covers there are: those that are gone are left out, and new ones come last. */
export function arrangeCovers(names: string[], arrangement: Arrangement): Arrangement {
  const left = new Set(names);
  const kept = mapStacks(arrangement, (stacks) => stacks.map((stack) => stack.filter((name) => left.delete(name))).filter((stack) => stack.length));
  return { ...kept, loose: [...kept.loose, ...[...left].map((name) => [name])] };
}

export const renameInArrangement = (arrangement: Arrangement, from: string, to: string): Arrangement =>
  mapStacks(arrangement, (stacks) => stacks.map((stack) => stack.flatMap((name) => (name === from ? [to] : name === to ? [] : [name]))).filter((stack) => stack.length));

/** Takes out the stack with this cover on top. */
function lift(arrangement: Arrangement, top: string): { stack: string[]; rest: Arrangement } {
  let stack: string[] = [];
  const rest = mapStacks(arrangement, (stacks) => stacks.filter((item) => item[0] !== top || ((stack = item), false)));
  return { stack, rest };
}

/** Moves a stack into a group, or out of them all, before another stack or to the end. */
export function moveStack(arrangement: Arrangement, top: string, group: string, before: string | null = null): Arrangement {
  const { stack, rest } = lift(arrangement, top);
  if (!stack.length || before === top || (group && !rest.groups.some(({ id }) => id === group))) return arrangement;
  return mapStacks(rest, (stacks, id) => {
    if (id !== group) return stacks;
    const at = stacks.findIndex((item) => item[0] === before);
    return at < 0 ? [...stacks, stack] : [...stacks.slice(0, at), stack, ...stacks.slice(at)];
  });
}

/** Puts one stack under another. */
export function stackOnto(arrangement: Arrangement, top: string, onto: string): Arrangement {
  const { stack, rest } = lift(arrangement, top);
  if (top === onto || !stack.length) return arrangement;
  return mapStacks(rest, (stacks) => stacks.map((item) => (item[0] === onto ? [...item, ...stack] : item)));
}

export const putOnTop = (arrangement: Arrangement, name: string): Arrangement =>
  orderStack(arrangement, name, 0);

/** Moves a cover to another place in its stack, counted without it. The first is on top. */
export const orderStack = (arrangement: Arrangement, name: string, index: number): Arrangement =>
  mapStacks(arrangement, (stacks) =>
    stacks.map((stack) => {
      if (!stack.includes(name)) return stack;
      const rest = stack.filter((item) => item !== name);
      return [...rest.slice(0, index), name, ...rest.slice(index)];
    }),
  );

/** Takes a cover out of its stack, and leaves it just after. */
export const unstack = (arrangement: Arrangement, name: string): Arrangement =>
  mapStacks(arrangement, (stacks) => stacks.flatMap((stack) => (stack.length > 1 && stack.includes(name) ? [stack.filter((item) => item !== name), [name]] : [stack])));

export function moveGroup(arrangement: Arrangement, id: string, index: number): Arrangement {
  const moved = arrangement.groups.find((group) => group.id === id);
  if (!moved) return arrangement;
  const rest = arrangement.groups.filter((group) => group !== moved);
  return { ...arrangement, groups: [...rest.slice(0, index), moved, ...rest.slice(index)] };
}

/** Removes a group. Its covers stay, outside of it. */
export const dropGroup = (arrangement: Arrangement, id: string): Arrangement => ({
  groups: arrangement.groups.filter((group) => group.id !== id),
  loose: [...arrangement.loose, ...stacksIn(arrangement, id)],
});
