import { createId } from "../../../src/model/ids";

/**
 * A numbered and lettered outline, kept as a flat list in reading order.
 * Depth 0 is the top level, and a point is never more than one level deeper
 * than the point above it.
 */
export type Point = { id: string; text: string; depth: number; /** A desktop chapter's synopsis, to read. */ note?: string };

/**
 * A point that Enter has just made and that has not been written in yet.
 * Pressing Enter again moves it instead of making another. There is no time
 * limit: it stays pending until its text changes.
 */
export type Pending = { id: string; originId: string; presses: number; text: string };

export type Step = { points: Point[]; focus: string; caret: number; pending: Pending | null };

export function newPoint(text = "", depth = 0): Point {
  return { id: createId("point"), text, depth };
}

/**
 * Where a run of Enter presses puts the new point, starting from a point at
 * `depth`: one is the same level, two is a sub level, three is one level up,
 * four is two levels up, and so on until the top, where it stays.
 */
export function depthAfter(depth: number, presses: number): number {
  if (presses <= 1) return depth;
  if (presses === 2) return depth + 1;
  return Math.max(0, depth - (presses - 2));
}

/** How many presses reach each level from a point at `depth`, deepest level first. */
export function pressesFor(depth: number): number[] {
  return [2, 1, ...Array.from({ length: depth }, (_, index) => index + 3)];
}

/** The index just past a point and everything under it. */
export function branchEnd(points: Point[], index: number): number {
  let end = index + 1;
  while (end < points.length && points[end].depth > points[index].depth) end += 1;
  return end;
}

/**
 * Puts a point in at `depth`, after the whole branch it follows, so it never
 * takes another point's sub-points for its own.
 */
function place(points: Point[], originId: string, point: Point, depth: number): Point[] {
  let anchor = points.findIndex((item) => item.id === originId);
  while (anchor > 0 && points[anchor].depth > depth) anchor -= 1;
  const at = branchEnd(points, anchor);
  return [...points.slice(0, at), { ...point, depth }, ...points.slice(at)];
}

/** A pending point, worked out from where it stands if the writer has been elsewhere since. */
export function pendingAt(points: Point[], id: string, pending: Pending | null): Pending | null {
  const index = points.findIndex((point) => point.id === id);
  const point = points[index];
  if (!point) return null;
  if (pending?.id === id && pending.text === point.text && points.some((item) => item.id === pending.originId)) return pending;
  if (point.text.trim() || index === 0 || branchEnd(points, index) > index + 1) return null;
  const origin = points[index - 1];
  const presses = point.depth > origin.depth ? 2 : point.depth === origin.depth ? 1 : 2 + origin.depth - point.depth;
  return { id, originId: origin.id, presses, text: point.text };
}

/** Put the pending point where `presses` presses of Enter would. */
export function pressTo(points: Point[], pending: Pending, presses: number): Step {
  const rest = points.filter((point) => point.id !== pending.id);
  const origin = rest.find((point) => point.id === pending.originId)!;
  const point = points.find((item) => item.id === pending.id)!;
  const depth = depthAfter(origin.depth, presses);
  return { points: place(rest, origin.id, point, depth), focus: point.id, caret: 0, pending: { ...pending, presses } };
}

/** Enter, with the words on either side of the caret. */
export function pressEnter(points: Point[], id: string, before: string, after: string, pending: Pending | null): Step {
  const current = pendingAt(points, id, pending);
  if (current && before === "") return pressTo(points, current, current.presses + 1);
  const origin = points.find((point) => point.id === id)!;
  // Nothing to follow yet: an empty outline waits for its first point.
  if (!before && !after) return { points, focus: id, caret: 0, pending: null };
  const tail = after.trimStart();
  const point = newPoint(tail, origin.depth);
  const kept = points.map((item) => (item.id === id ? { ...item, text: before.trimEnd() } : item));
  return {
    points: place(kept, id, point, origin.depth),
    focus: point.id,
    caret: 0,
    pending: { id: point.id, originId: id, presses: 1, text: tail },
  };
}

/** A blank point after this one and its branch, on the same level, whatever is written in this one. */
export function addPoint(points: Point[], id: string): Step {
  const origin = points.find((point) => point.id === id)!;
  const point = newPoint("", origin.depth);
  return { points: place(points, id, point, origin.depth), focus: point.id, caret: 0, pending: { id: point.id, originId: id, presses: 1, text: "" } };
}

/** Backspace at the start of a point: takes back one press of Enter, or joins it to the point above. */
export function pressBackspace(points: Point[], id: string, pending: Pending | null): Step | null {
  const current = pendingAt(points, id, pending);
  if (current && current.presses > 1) return pressTo(points, current, current.presses - 1);
  const index = points.findIndex((point) => point.id === id);
  if (index <= 0) return null;
  const into = current ? points.findIndex((point) => point.id === current.originId) : index - 1;
  const head = points[into].text;
  const tail = points[index].text;
  const text = head && tail ? `${head} ${tail}` : head + tail;
  const joined = points.map((point, at) => (at === into ? { ...point, text } : point)).filter((_, at) => at !== index);
  return { points: settle(joined), focus: points[into].id, caret: head.length, pending: null };
}

/** No point more than one level below the one above it. */
export function settle(points: Point[]): Point[] {
  let above = -1;
  return points.map((point) => {
    const depth = Math.min(point.depth, above + 1);
    above = depth;
    return depth === point.depth ? point : { ...point, depth };
  });
}

/** Move a point and its branch a level in (1) or out (-1). */
export function shift(points: Point[], id: string, by: 1 | -1): Point[] {
  const index = points.findIndex((point) => point.id === id);
  const point = points[index];
  if (!point || point.depth + by < 0) return points;
  if (by === 1 && (index === 0 || points[index - 1].depth < point.depth)) return points;
  const end = branchEnd(points, index);
  return points.map((item, at) => (at >= index && at < end ? { ...item, depth: item.depth + by } : item));
}

/**
 * Move a point and its branch past its neighbor on the same level. The first
 * under its parent goes to the end of the parent before, and the last to the
 * start of the one after.
 */
export function reorder(points: Point[], id: string, by: 1 | -1): Point[] {
  const index = points.findIndex((point) => point.id === id);
  const { depth } = points[index];
  const end = branchEnd(points, index);
  const branch = points.slice(index, end);
  if (by === 1) {
    const sibling = points[end]?.depth === depth;
    const parent = sibling ? -1 : points.findIndex((point, at) => at >= end && point.depth === depth - 1);
    if (!sibling && parent < 0) return points;
    const next = sibling ? branchEnd(points, end) : parent + 1;
    return [...points.slice(0, index), ...points.slice(end, next), ...branch, ...points.slice(next)];
  }
  let above = index - 1;
  while (above >= 0 && points[above].depth > depth) above -= 1;
  if (above < 0) return points;
  if (points[above].depth !== depth) {
    const parent = points.findLastIndex((point, at) => at < above && point.depth === depth - 1);
    if (parent < 0) return points;
    above = branchEnd(points, parent);
  }
  return [...points.slice(0, above), ...branch, ...points.slice(above, index), ...points.slice(end)];
}

export function removeBranch(points: Point[], id: string): Point[] {
  const index = points.findIndex((point) => point.id === id);
  const rest = [...points.slice(0, index), ...points.slice(branchEnd(points, index))];
  return rest.length ? rest : [newPoint()];
}

/** Several lines pasted at once: a point for each, at this point's level. */
export function pasteLines(points: Point[], id: string, value: string): Step {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const index = points.findIndex((point) => point.id === id);
  const { depth } = points[index];
  const made = lines.slice(1).map((line) => newPoint(line, depth));
  const kept = points.map((point) => (point.id === id ? { ...point, text: lines[0] ?? "" } : point));
  const at = branchEnd(points, index);
  const last = made.at(-1) ?? kept[index];
  return { points: [...kept.slice(0, at), ...made, ...kept.slice(at)], focus: last.id, caret: last.text.length, pending: null };
}

function letters(count: number): string {
  let left = count;
  let out = "";
  while (left > 0) {
    out = String.fromCharCode(97 + ((left - 1) % 26)) + out;
    left = Math.floor((left - 1) / 26);
  }
  return out;
}

function roman(count: number): string {
  let left = count;
  let out = "";
  for (const [value, mark] of [[100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]] as const) {
    for (; left >= value; left -= value) out += mark;
  }
  return out;
}

/** 1, a, i, then round again for deeper levels. */
export function mark(count: number, depth: number): string {
  return [String, letters, roman][depth % 3](count);
}

/** Every point's own mark and its full path, such as "a" and "1.a". */
export function numbering(points: Point[]): Map<string, { mark: string; path: string }> {
  const counts: number[] = [];
  const out = new Map<string, { mark: string; path: string }>();
  for (const { id, depth } of points) {
    counts.length = depth + 1;
    counts[depth] = (counts[depth] ?? 0) + 1;
    const marks = counts.map((count, level) => mark(count ?? 1, level));
    out.set(id, { mark: marks[depth], path: marks.join(".") });
  }
  return out;
}

/** The places a new point can go from here, deepest level first, with the number each would get. */
export function choices(points: Point[], id: string, pending: Pending | null): { presses: number; path: string }[] {
  const current = pendingAt(points, id, pending);
  const origin = points.find((point) => point.id === (current?.originId ?? id));
  if (!origin || (!current && !origin.text.trim())) return [];
  const probe = current ?? { id: "probe", originId: origin.id, presses: 1, text: "" };
  const list = current ? points : [...points, { id: "probe", text: "", depth: 0 }];
  return pressesFor(origin.depth).map((presses) => ({ presses, path: numbering(pressTo(list, probe, presses).points).get(probe.id)!.path }));
}

/** A nested Markdown list, which the desktop's "From an outline…" reads. */
export function toMarkdown(points: Point[]): string {
  return settle(points.filter((point) => point.text.trim()))
    .map((point) => `${"  ".repeat(point.depth)}- ${point.text.trim()}`)
    .join("\n");
}

/** The outline as it looks on the page, numbers and all. */
export function toNumbered(points: Point[]): string {
  const kept = settle(points.filter((point) => point.text.trim()));
  const marks = numbering(kept);
  return kept.map((point) => `${"    ".repeat(point.depth)}${marks.get(point.id)!.mark}. ${point.text.trim()}`).join("\n");
}

/**
 * "Next point", "go deeper" and "go back up" are the ones offered: the speech
 * model hears them reliably. The rest are other ways to say it, and what the
 * model tends to hear instead.
 */
const COMMANDS: [RegExp, number][] = [
  [/^(?:(?:a|the) )?(?:next|new|you|x(?:d| to)?) ?point$/, 1],
  [/^(?:go deeper|(?:sub|so|some)[ -]?points?|sub[ -]?level)$/, 2],
  [/^(?:go (?:back )?up|(?:up|of) (?:a|one) level|upper level|a pi?o?level)$/, 3],
  [/^(?:go (?:back )?)?up two levels$/, 4],
  [/^(?:go (?:back )?to the top|top level)$/, Infinity],
];

/** A phrase that is nothing but a command, as the number of Enter presses it stands for. */
export function spokenPresses(phrase: string): number | null {
  const bare = phrase.toLowerCase().replace(/[^a-z -]/g, "").trim();
  return COMMANDS.find(([words]) => words.test(bare))?.[1] ?? null;
}

/** Dictation at a point: a command moves to a new one, and anything else is written on the end. */
export function speakInto(points: Point[], id: string, phrase: string, pending: Pending | null): Step {
  const at = (from: Point[], wanted: string) => from.find((point) => point.id === wanted)!;
  const presses = spokenPresses(phrase);
  if (presses !== null) {
    const { text, depth } = at(points, id);
    const now = pendingAt(points, id, pending);
    const base = now ? { points, pending: now } : pressEnter(points, id, text, "", null);
    if (!base.pending) return { points, focus: id, caret: 0, pending };
    const from = now ? at(points, now.originId).depth : depth;
    // From the top itself, the top is simply the same level.
    const top = from === 0 ? 1 : from + 2;
    return pressTo(base.points, base.pending, presses === Infinity ? top : presses);
  }
  let step: Step = { points, focus: id, caret: 0, pending };
  phrase.split(/\n+/).forEach((part, index) => {
    if (index > 0) step = pressEnter(step.points, step.focus, at(step.points, step.focus).text, "", step.pending);
    // Points are headings, not sentences: no full stop on the end.
    const said = part.trim().replace(/(?<!\.)[.,]$/, "");
    if (!said) return;
    const text = [at(step.points, step.focus).text.trimEnd(), said].filter(Boolean).join(" ");
    step = { points: step.points.map((point) => (point.id === step.focus ? { ...point, text } : point)), focus: step.focus, caret: text.length, pending: null };
  });
  return step;
}
