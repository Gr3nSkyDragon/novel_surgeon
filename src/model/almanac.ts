import { t } from "../i18n";
import { entriesOf, sheetSections, type Entry, type EntryKind } from "./bible";
import { plotting, storyOrder } from "./plotting";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * The Almanac: a reader's guide to the book's world, printed after the last
 * chapter. It is put together from the Story Bible and the Timeline each time,
 * so it is never out of date. Only what a reader may see goes in: names,
 * one-line summaries, and what a place, people or thing is like. A character's
 * sheet (their flaws, their secrets) and every entry's page stay with the writer.
 */
export type AlmanacPart = "character" | "place" | "race" | "group" | "thing" | "term" | "events" | "chapters";

export const ALMANAC_PARTS: { id: AlmanacPart; label: string; title: string }[] = [
  { id: "events", label: t("Timeline Events"), title: t("Timeline") },
  { id: "chapters", label: t("Dated Chapters"), title: t("Timeline") },
  { id: "place", label: t("Places"), title: t("Places") },
  { id: "race", label: t("Races"), title: t("Peoples") },
  { id: "group", label: t("Groups"), title: t("Groups") },
  { id: "character", label: t("Characters"), title: t("Characters") },
  { id: "thing", label: t("Things"), title: t("Things") },
  { id: "term", label: t("Terms"), title: t("Terms") },
];

export type AlmanacChoices = {
  /** Parts the writer turned off. */
  off?: AlmanacPart[];
  /** Entries, events and chapters kept out, by id. */
  leftOut?: string[];
  /** World details left off, so each entry is its one line. */
  brief?: boolean;
};

export type AlmanacEntry = { id: string; term: string; /** How to say it. */ say?: string; /** Part of speech, in a dictionary. */ part?: string; definition: string; details?: { label: string; value: string }[] };
export type AlmanacSection = { title: string; entries: AlmanacEntry[] };

const choices = (project: Project): AlmanacChoices => project.back?.almanac?.almanac ?? {};

export function setAlmanac(project: Project, patch: Partial<AlmanacChoices>): Project {
  const page = project.back?.almanac;
  if (!page) return project;
  const next = parseAlmanac({ ...choices(project), ...patch });
  const { almanac: _, ...rest } = page;
  return { ...project, back: { ...project.back, almanac: { ...rest, ...(next ? { almanac: next } : {}) } } };
}

const toggled = <T>(list: T[] | undefined, item: T, on: boolean) => [...(list ?? []).filter((one) => one !== item), ...(on ? [item] : [])];
export const setAlmanacPart = (project: Project, part: AlmanacPart, on: boolean): Project => setAlmanac(project, { off: toggled(choices(project).off, part, !on) });
export const leaveOut = (project: Project, id: string, out: boolean): Project => setAlmanac(project, { leftOut: toggled(choices(project).leftOut, id, out) });

function worldDetails(project: Project, entry: Entry): AlmanacEntry["details"] {
  if (entry.kind === "character") return undefined;
  const found = sheetSections(project, entry).flatMap(({ fields }) => fields).flatMap(({ key, label }) => (entry.values[key]?.trim() ? [{ label, value: entry.values[key].trim() }] : []));
  return found.length ? found : undefined;
}

/** The parts and what is in them, as chosen. `everything` also lists what the writer left out, to choose it back in. */
export function almanac(project: Project, everything = false): AlmanacSection[] {
  const { off = [], leftOut = [], brief } = choices(project);
  const shown = (id: string) => everything || !leftOut.includes(id);
  const sections: AlmanacSection[] = [];
  const { events, when } = plotting(project);
  const reading = new Set(manuscriptOrder(project));
  const dated = storyOrder(project).flatMap((id): AlmanacEntry[] => {
    if (!shown(id)) return [];
    const event = events.find((item) => item.id === id);
    if (event) return off.includes("events") || !event.title.trim() ? [] : [{ id, term: event.when?.trim() ?? "", definition: event.title.trim() }];
    const time = when[id]?.trim();
    if (off.includes("chapters") || !time || !reading.has(id)) return [];
    return [{ id, term: time, definition: project.chapters.find((chapter) => chapter.id === id)?.title.trim() || t("Untitled Chapter") }];
  });
  if (dated.length) sections.push({ title: t("Timeline"), entries: dated });
  for (const { id: kind, title } of ALMANAC_PARTS) {
    if (kind === "events" || kind === "chapters" || off.includes(kind)) continue;
    const entries = entriesOf(project, kind as EntryKind).flatMap((entry): AlmanacEntry[] => {
      if (!entry.name.trim() || !shown(entry.id)) return [];
      const say = project.back?.almanac?.say && entry.say?.trim();
      const details = brief ? undefined : worldDetails(project, entry);
      return [{ id: entry.id, term: entry.name.trim(), definition: entry.summary.trim(), ...(say ? { say } : {}), ...(details ? { details } : {}) }];
    });
    if (entries.length) sections.push({ title, entries });
  }
  return sections;
}

export function parseAlmanac(value: unknown): AlmanacChoices | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { off, leftOut, brief } = value as Record<string, unknown>;
  const parts = [...new Set((Array.isArray(off) ? off : []).filter((part): part is AlmanacPart => ALMANAC_PARTS.some((known) => known.id === part)))];
  const out = [...new Set((Array.isArray(leftOut) ? leftOut : []).filter((id): id is string => typeof id === "string"))];
  if (!parts.length && !out.length && brief !== true) return undefined;
  return { ...(parts.length ? { off: parts } : {}), ...(out.length ? { leftOut: out } : {}), ...(brief === true ? { brief: true } : {}) };
}
