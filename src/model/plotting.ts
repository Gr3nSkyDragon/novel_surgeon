import { t } from "../i18n";
import { createId } from "./ids";
import { manuscriptOrder } from "./project";
import { readTimeLabel, type TimeLabel } from "./timeLabels";
import type { Project } from "./types";

/*
 * The plot grid and the timeline, in the Idea Garden. Both work on the book's
 * own chapters, so neither needs keeping in step with the manuscript: a chapter
 * added, moved or cut shows up, moves or goes in both at once.
 *
 * The ideas (plotlines across the chapters, story order beside reading order)
 * follow StoryLine's Plotgrid and Timeline views (see the README's credits);
 * the code here is Novel Surgeon's own.
 */

/** A thread of the story that runs through the chapters: a subplot, a character's arc, a mystery. */
export type Plotline = { id: string; name: string; hex: string; /** What the thread is about: shown in the Story Bible's Overview as a subplot. */ note?: string };

/** Something that happens in the story without a chapter of its own, such as backstory. */
export type StoryEvent = { id: string; title: string; when?: string; note?: string; lineId?: string };

export type Plotting = {
  /** The plot grid's columns, left to right. The timeline's lanes follow them. */
  lines: Plotline[];
  /** What happens to a plotline in a chapter, by cellKey(). */
  cells: Record<string, string>;
  /** Chapters on a plotline with nothing written for it yet (cellKey()s): stops on the Plotlines map. A cell with words is a stop anyway. */
  stops?: string[];
  /** Stops that are key moments for their plotline (cellKey()s), drawn as diamonds on the map. */
  moments?: string[];
  /** When each chapter happens in the story, in the writer's own words ("Day 3, dawn", "Spring 1888"). */
  when: Record<string, string>;
  /** Why a chapter is out of the story's order, such as a flashback (see model/timeLabels). */
  labels?: Record<string, TimeLabel>;
  events: StoryEvent[];
  /**
   * Chapter and event ids in the order things happen in the story. A chapter
   * not in it yet keeps its place from reading order (see storyOrder).
   */
  order: string[];
};

/** Colors for new plotlines, in turn. */
export const LINE_COLORS = ["#c0632b", "#3d7cc9", "#4f9a5a", "#9b59b6", "#c9a227", "#d0487a", "#2a9d8f", "#7a6a58"];

export function emptyPlotting(): Plotting {
  return { lines: [], cells: {}, when: {}, events: [], order: [] };
}

export function plotting(project: Project): Plotting {
  return project.plotting ?? emptyPlotting();
}

export function cellKey(chapterId: string, lineId: string): string {
  return `${chapterId}|${lineId}`;
}

function withPlotting(project: Project, change: (current: Plotting) => Plotting): Project {
  return { ...project, plotting: change(plotting(project)) };
}

/* ---------- Plotlines ---------- */

export function addLine(project: Project, name = t("New plotline"), hex?: string): { project: Project; id: string } {
  const id = createId("line");
  const lines = plotting(project).lines;
  const color = hex ?? LINE_COLORS[lines.length % LINE_COLORS.length];
  return { project: withPlotting(project, (current) => ({ ...current, lines: [...current.lines, { id, name, hex: color }] })), id };
}

/** A plotline for each tag the chapters carry that has none yet, named and colored like the tag. Tags no chapter uses are left out. */
export function linesFromTags(project: Project): Project {
  const taken = new Set(plotting(project).lines.map((line) => line.name.trim().toLowerCase()));
  const reading = new Set(manuscriptOrder(project));
  const used = new Set(project.chapters.filter((chapter) => reading.has(chapter.id)).map((chapter) => chapter.colorTagId));
  const fresh = project.colorTags.filter((tag) => used.has(tag.id) && tag.name.trim() && !taken.has(tag.name.trim().toLowerCase()));
  if (!fresh.length) return project;
  return withPlotting(project, (current) => ({ ...current, lines: [...current.lines, ...fresh.map((tag) => ({ id: createId("line"), name: tag.name.trim(), hex: tag.hex }))] }));
}

export function updateLine(project: Project, lineId: string, patch: Partial<Omit<Plotline, "id">>): Project {
  return withPlotting(project, (current) => ({ ...current, lines: current.lines.map((line) => (line.id === lineId ? { ...line, ...patch } : line)) }));
}

export function moveLine(project: Project, lineId: string, direction: -1 | 1): Project {
  return withPlotting(project, (current) => {
    const index = current.lines.findIndex((line) => line.id === lineId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= current.lines.length) return current;
    const lines = [...current.lines];
    [lines[index], lines[target]] = [lines[target], lines[index]];
    return { ...current, lines };
  });
}

/** Takes the plotline out, with what its cells said; its events stay, with no plotline. */
export function removeLine(project: Project, lineId: string): Project {
  return withPlotting(project, (current) => ({
    ...current,
    lines: current.lines.filter((line) => line.id !== lineId),
    cells: Object.fromEntries(Object.entries(current.cells).filter(([key]) => !key.endsWith(`|${lineId}`))),
    ...keyLists(current, (key) => !key.endsWith(`|${lineId}`)),
    events: current.events.map((event) => (event.lineId === lineId ? { ...event, lineId: undefined } : event)),
  }));
}

/** How many chapters say something for a plotline: what removing it would lose. */
export function lineCellCount(project: Project, lineId: string): number {
  return Object.entries(plotting(project).cells).filter(([key, text]) => key.endsWith(`|${lineId}`) && text.trim()).length;
}

/** The stops and key moments that pass a test; lists left empty are dropped. */
function keyLists(current: Plotting, keep: (key: string) => boolean): Pick<Plotting, "stops" | "moments"> {
  const stops = (current.stops ?? []).filter(keep);
  const moments = (current.moments ?? []).filter(keep);
  return { stops: stops.length ? stops : undefined, moments: moments.length ? moments : undefined };
}

/* ---------- Stops: which chapters a plotline runs through ---------- */

/** Is the chapter on the plotline: something written for it in the Plot Grid, or put on the line in Plotlines? */
export function onLine(current: Plotting, chapterId: string, lineId: string): boolean {
  const key = cellKey(chapterId, lineId);
  return !!current.cells[key]?.trim() || !!current.stops?.includes(key);
}

export function isMoment(current: Plotting, chapterId: string, lineId: string): boolean {
  return !!current.moments?.includes(cellKey(chapterId, lineId));
}

/** The chapters a plotline runs through, in reading order. */
export function lineStops(project: Project, lineId: string): string[] {
  const current = plotting(project);
  return manuscriptOrder(project).filter((chapterId) => onLine(current, chapterId, lineId));
}

/** Puts a chapter on a plotline, or takes it off, with what the Plot Grid said for it and its key moment. */
export function setStop(project: Project, chapterId: string, lineId: string, on: boolean): Project {
  const key = cellKey(chapterId, lineId);
  return withPlotting(project, (current) => {
    if (on) return onLine(current, chapterId, lineId) ? current : { ...current, stops: [...(current.stops ?? []), key] };
    const cells = { ...current.cells };
    delete cells[key];
    return { ...current, cells, ...keyLists(current, (item) => item !== key) };
  });
}

/** Marks a stop as a key moment for its plotline (putting the chapter on the line), or unmarks it. */
export function setMoment(project: Project, chapterId: string, lineId: string, on: boolean): Project {
  const key = cellKey(chapterId, lineId);
  const placed = on ? setStop(project, chapterId, lineId, true) : project;
  return withPlotting(placed, (current) => {
    const moments = (current.moments ?? []).filter((item) => item !== key);
    if (on) moments.push(key);
    return { ...current, moments: moments.length ? moments : undefined };
  });
}

/* ---------- Cells ---------- */

export function setCell(project: Project, chapterId: string, lineId: string, text: string): Project {
  return withPlotting(project, (current) => {
    const cells = { ...current.cells };
    if (text) cells[cellKey(chapterId, lineId)] = text;
    else delete cells[cellKey(chapterId, lineId)];
    return { ...current, cells };
  });
}

/** The plotlines a chapter has something written for, in column order. */
export function chapterLines(project: Project, chapterId: string): Plotline[] {
  const current = plotting(project);
  return current.lines.filter((line) => onLine(current, chapterId, line.id));
}

/* ---------- When things happen ---------- */

export function setWhen(project: Project, chapterId: string, when: string): Project {
  return withPlotting(project, (current) => {
    const next = { ...current.when };
    if (when) next[chapterId] = when;
    else delete next[chapterId];
    return { ...current, when: next };
  });
}

/** Says why a chapter is where it is in time, or stops saying so. */
export function setLabel(project: Project, chapterId: string, label: TimeLabel | undefined): Project {
  return withPlotting(project, ({ labels, ...current }) => {
    const { [chapterId]: _, ...rest } = labels ?? {};
    const next = label ? { ...rest, [chapterId]: label } : rest;
    return Object.keys(next).length ? { ...current, labels: next } : current;
  });
}

export function addEvent(project: Project, event: Omit<StoryEvent, "id"> = { title: "" }, before?: string): { project: Project; id: string } {
  const id = createId("event");
  const order = storyOrder(project);
  const at = before ? order.indexOf(before) : -1;
  // Backstory comes first unless the writer says where.
  order.splice(at >= 0 ? at : 0, 0, id);
  return { project: withPlotting(project, (current) => ({ ...current, events: [...current.events, { id, ...event }], order })), id };
}

export function updateEvent(project: Project, eventId: string, patch: Partial<Omit<StoryEvent, "id">>): Project {
  return withPlotting(project, (current) => ({ ...current, events: current.events.map((event) => (event.id === eventId ? { ...event, ...patch } : event)) }));
}

export function removeEvent(project: Project, eventId: string): Project {
  return withPlotting(project, (current) => ({
    ...current,
    events: current.events.filter((event) => event.id !== eventId),
    order: current.order.filter((id) => id !== eventId),
  }));
}

/**
 * Every chapter of the manuscript and every event, in the order they happen in
 * the story. A chapter the writer has not placed yet goes just after the
 * chapter before it in reading order, so a new book reads the same both ways.
 */
export function storyOrder(project: Project): string[] {
  const reading = manuscriptOrder(project);
  const { order, events } = plotting(project);
  const known = new Set([...reading, ...events.map((event) => event.id)]);
  const seen = new Set<string>();
  const result = order.filter((id) => known.has(id) && !seen.has(id) && seen.add(id));
  reading.forEach((id, index) => {
    if (seen.has(id)) return;
    seen.add(id);
    let after = -1;
    for (let back = index - 1; back >= 0 && after < 0; back -= 1) after = result.indexOf(reading[back]);
    if (after >= 0) result.splice(after + 1, 0, id);
    else {
      // Before every placed chapter, but after any backstory that leads up to the first of them.
      const firstChapter = result.findIndex((item) => reading.includes(item));
      result.splice(firstChapter >= 0 ? firstChapter : result.length, 0, id);
    }
  });
  for (const event of events) if (!seen.has(event.id)) result.push(event.id);
  return result;
}

/** Moves a chapter or event to a new place in story order. */
export function placeInStory(project: Project, id: string, index: number): Project {
  const order = storyOrder(project);
  const from = order.indexOf(id);
  if (from < 0) return project;
  order.splice(from, 1);
  order.splice(Math.max(0, Math.min(order.length, index)), 0, id);
  return withPlotting(project, (current) => ({ ...current, order }));
}

/** Story order back to reading order; events go back to the start. */
export function resetStoryOrder(project: Project): Project {
  return withPlotting(project, (current) => ({ ...current, order: current.events.map((event) => event.id) }));
}

/** For each chapter, where it is read and where it happens (both counted from 1, among chapters only). */
export function chapterPlaces(project: Project): Map<string, { read: number; happens: number }> {
  const reading = manuscriptOrder(project);
  const inStory = storyOrder(project).filter((id) => reading.includes(id));
  return new Map(reading.map((id, index) => [id, { read: index + 1, happens: inStory.indexOf(id) + 1 }]));
}

/* ---------- Reading it back ---------- */

const text = (value: unknown, max = 4000): string | undefined => (typeof value === "string" ? value.slice(0, max) : undefined);

export function parsePlotting(value: unknown, chapterIds: string[]): Plotting | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const chapters = new Set(chapterIds);
  const lines = (Array.isArray(raw.lines) ? raw.lines : []).flatMap((item): Plotline[] => {
    const line = item as Record<string, unknown> | null;
    if (!line || typeof line.id !== "string") return [];
    const note = text(line.note);
    return [{ id: line.id, name: text(line.name, 200) ?? "", hex: typeof line.hex === "string" && /^#[0-9a-f]{6}$/i.test(line.hex) ? line.hex : LINE_COLORS[0], ...(note ? { note } : {}) }];
  });
  const lineIds = new Set(lines.map((line) => line.id));
  const record = (input: unknown, keep: (key: string) => boolean): Record<string, string> =>
    input && typeof input === "object"
      ? Object.fromEntries(Object.entries(input as Record<string, unknown>).filter(([key, item]) => typeof item === "string" && item && keep(key)) as [string, string][])
      : {};
  const cells = record(raw.cells, (key) => {
    const [chapter, line] = key.split("|");
    return chapters.has(chapter) && lineIds.has(line);
  });
  const when = record(raw.when, (key) => chapters.has(key));
  const labels = Object.fromEntries(Object.entries(record(raw.labels, (key) => chapters.has(key))).flatMap(([id, item]) => (readTimeLabel(item) ? [[id, readTimeLabel(item)!]] : [])));
  const labeled = Object.keys(labels).length > 0;
  const keys = (input: unknown) => {
    const list = (Array.isArray(input) ? input : []).filter((key): key is string => {
      if (typeof key !== "string") return false;
      const [chapter, line] = key.split("|");
      return chapters.has(chapter) && lineIds.has(line);
    });
    return list.length ? [...new Set(list)] : undefined;
  };
  const stops = keys(raw.stops);
  const moments = keys(raw.moments);
  const events = (Array.isArray(raw.events) ? raw.events : []).flatMap((item): StoryEvent[] => {
    const event = item as Record<string, unknown> | null;
    if (!event || typeof event.id !== "string") return [];
    const lineId = typeof event.lineId === "string" && lineIds.has(event.lineId) ? event.lineId : undefined;
    return [{ id: event.id, title: text(event.title, 400) ?? "", ...(text(event.when, 200) ? { when: text(event.when, 200) } : {}), ...(text(event.note) ? { note: text(event.note) } : {}), ...(lineId ? { lineId } : {}) }];
  });
  const order = (Array.isArray(raw.order) ? raw.order : []).filter((id): id is string => typeof id === "string");
  if (!lines.length && !events.length && !Object.keys(when).length && !labeled && !order.length) return undefined;
  return { lines, cells, when, ...(labeled ? { labels } : {}), events, order, ...(stops ? { stops } : {}), ...(moments ? { moments } : {}) };
}
