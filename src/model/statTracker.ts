import { t } from "../i18n";
import { bible, entryById, type StoryBible } from "./bible";
import { entryNames } from "./bibleMentions";
import { calculate, formulaBody, FormulaError } from "./formula";
import { createId } from "./ids";
import { cellLine, isCell, parseProse, tableAt, writeTable, type ProseBlock } from "./markdown";
import { storyOrder } from "./plotting";
import { manuscriptOrder } from "./project";
import type { Project } from "./types";

/**
 * Game stats for LitRPG and progression stories. The writer names the stats
 * once, and each character has a list of what changes, chapter by chapter:
 * "+2 CON", "Stealth becomes 3", "loses 1 healing potion". What a character
 * has in any chapter is worked out from that list, in story order, so a number
 * changed early on carries through to the end.
 */
export type Stat = { id: string; name: string; /** Worked out from other stats: "CON * 10". */ formula?: string };
export type StepKind = "stat" | "skill" | "item";
export type StatStep = {
  id: string;
  /** Empty for what they have as the story starts. */
  chapterId: string;
  kind: StepKind;
  /** A stat's id, or the name of a skill or an item. */
  name: string;
  op: "add" | "set";
  /** As typed. A rank ("Adept", "D") can be set, and only a number added. */
  value: string;
};
export type StatTrack = { entryId: string; steps: StatStep[] };
export type StatTracker = { stats: Stat[]; tracks: StatTrack[] };

export type Amount = number | string;
export type Sheet = { stats: { stat: Stat; value: Amount | undefined; error?: string }[]; skills: { name: string; value: Amount }[]; items: { name: string; value: Amount }[] };

export const START = "";

const keyOf = (name: string) => name.trim().toLowerCase();

/** "1,200" is a number, "Adept" is not. */
export function readAmount(text: string): Amount {
  const plain = text.trim().replace(/−/g, "-").replace(/(?<=\d),(?=\d{3}(?!\d))/g, "");
  return /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(plain) ? Number(plain) : text.trim();
}

export const showAmount = (value: Amount | undefined): string => (value === undefined ? "" : typeof value === "number" ? value.toLocaleString("en-US", { maximumFractionDigits: 2 }) : value);

export const statTracker = (project: Project): StatTracker => bible(project).stats ?? { stats: [], tracks: [] };
export const trackOf = (project: Project, entryId: string): StatTrack | undefined => statTracker(project).tracks.find((track) => track.entryId === entryId);

/* ---------- Working it out ---------- */

/** What has been counted so far: stats by id, the rest by name. A stat with a formula holds what is added to it. */
type Tally = Record<StepKind, Map<string, { name: string; value: Amount }>>;
const nothing = (): Tally => ({ stat: new Map(), skill: new Map(), item: new Map() });

function statValue(stats: Stat[], tally: Tally, id: string, asked: string[] = []): number | string | undefined {
  const stat = stats.find((item) => item.id === id);
  const held = tally.stat.get(id)?.value;
  if (!stat?.formula || !formulaBody(stat.formula)) return held;
  if (asked.includes(id)) throw new FormulaError(t("{map} goes around in a circle.", { map: [...asked.slice(asked.indexOf(id)), id].map((item) => stats.find((other) => other.id === item)?.name).join(" → ") }));
  const names = [...stats.filter((other) => other.name.trim()).map((other) => other.name.trim()), ...[...tally.skill.values()].map(({ name }) => name)];
  const found = calculate(stat.formula, names, (name) => {
    const other = stats.find((item) => keyOf(item.name) === keyOf(name));
    const value = other ? statValue(stats, tally, other.id, [...asked, id]) : tally.skill.get(keyOf(name))?.value;
    if (typeof value === "string") throw new FormulaError(t("{name} isn’t a number.", { name }));
    return value ?? 0;
  });
  return typeof held === "number" ? Math.round((found + held) * 100) / 100 : found;
}

function take(stats: Stat[], tally: Tally, step: StatStep): void {
  const key = step.kind === "stat" ? step.name : keyOf(step.name);
  if (!key || !step.value.trim()) return;
  const into = tally[step.kind];
  const value = readAmount(step.value);
  const now = into.get(key)?.value;
  const name = into.get(key)?.name ?? step.name.trim();
  const put = (next: Amount) => into.set(key, { name, value: next });
  if (step.op === "add") {
    if (typeof value === "number") put((typeof now === "number" ? now : 0) + value);
    return;
  }
  if (step.kind === "stat" && typeof value === "number" && stats.find((stat) => stat.id === key)?.formula) {
    // "HP becomes 90" keeps its formula: what is over or under it stays from then on.
    try {
      into.delete(key);
      const plain = statValue(stats, tally, key);
      put(typeof plain === "number" ? value - plain : value);
    } catch {
      // A formula that doesn't work out has nothing to be over or under.
    }
    return;
  }
  put(value);
}

/** A track's steps in the order they happen. Those in a chapter that is no longer in the book are left out. */
export function stepsInOrder(project: Project, track: StatTrack): StatStep[] {
  const places = new Map([[START, -1], ...storyOrder(project).map((id, index): [string, number] => [id, index])]);
  return track.steps.filter((step) => places.has(step.chapterId)).map((step, index) => ({ step, index })).sort((a, b) => places.get(a.step.chapterId)! - places.get(b.step.chapterId)! || a.index - b.index).map(({ step }) => step);
}

function sheetOf(stats: Stat[], tally: Tally): Sheet {
  const held = (kind: "skill" | "item") => [...tally[kind].values()].filter(({ value }) => value !== 0);
  return {
    stats: stats.map((stat) => {
      try {
        return { stat, value: statValue(stats, tally, stat.id) };
      } catch (reason) {
        return { stat, value: undefined, error: (reason as Error).message };
      }
    }),
    skills: held("skill"),
    items: held("item"),
  };
}

/** What a character has by the end of a chapter, or as the story starts. */
export function sheetAt(project: Project, entryId: string, chapterId: string = START): Sheet {
  const { stats } = statTracker(project);
  const tally = nothing();
  const track = trackOf(project, entryId);
  if (track) {
    const order = storyOrder(project);
    const now = order.indexOf(chapterId);
    for (const step of stepsInOrder(project, track)) if (step.chapterId === START || order.indexOf(step.chapterId) <= now) take(stats, tally, step);
  }
  return sheetOf(stats, tally);
}

/** One stat or skill for a character by the end of each chapter, in reading order, for the power curve. */
export function curve(project: Project, entryId: string, pick: { kind: "stat" | "skill"; name: string }): (number | null)[] {
  return manuscriptOrder(project).map((id) => {
    const sheet = sheetAt(project, entryId, id);
    const value = pick.kind === "stat" ? sheet.stats.find(({ stat }) => stat.id === pick.name)?.value : sheet.skills.find(({ name }) => keyOf(name) === keyOf(pick.name))?.value;
    return typeof value === "number" ? value : null;
  });
}

/* ---------- Changing it ---------- */

function withTracker(project: Project, change: (now: StatTracker) => StatTracker): Project {
  const { stats: _, ...rest } = bible(project);
  const next = change(statTracker(project));
  const book: StoryBible = next.stats.length || next.tracks.length ? { ...rest, stats: next } : rest;
  return { ...project, bible: book };
}

/** What most of these books start from. */
export const USUAL_STATS: Omit<Stat, "id">[] = [{ name: "Level" }, { name: "HP", formula: "CON * 10" }, { name: "MP", formula: "INT * 10" }, ...["STR", "DEX", "CON", "INT", "WIS", "CHA"].map((name) => ({ name }))];

export function addStats(project: Project, added: Omit<Stat, "id">[]): { project: Project; ids: string[] } {
  const fresh = added.map((stat) => ({ ...stat, id: createId("stat") }));
  return { project: withTracker(project, (now) => ({ ...now, stats: [...now.stats, ...fresh] })), ids: fresh.map(({ id }) => id) };
}

export function updateStat(project: Project, id: string, patch: Partial<Omit<Stat, "id">>): Project {
  return withTracker(project, (now) => ({ ...now, stats: now.stats.map((stat) => (stat.id === id ? { ...stat, ...patch } : stat)) }));
}

/** A new name, once it is typed, goes into the formulas that use the old one. */
export function renameInFormulas(project: Project, from: string, to: string): Project {
  if (!from.trim() || !to.trim() || from.trim() === to.trim()) return project;
  const old = new RegExp(`(?<![\\p{L}\\p{N}_])${from.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "giu");
  return withTracker(project, (now) => ({ ...now, stats: now.stats.map((stat) => (stat.formula ? { ...stat, formula: stat.formula.replace(old, () => to.trim()) } : stat)) }));
}

export const removeStat = (project: Project, id: string): Project =>
  withTracker(project, (now) => ({ stats: now.stats.filter((stat) => stat.id !== id), tracks: now.tracks.map((track) => ({ ...track, steps: track.steps.filter((step) => step.kind !== "stat" || step.name !== id) })) }));

export const addTrack = (project: Project, entryId: string): Project => withTracker(project, (now) => (now.tracks.some((track) => track.entryId === entryId) ? now : { ...now, tracks: [...now.tracks, { entryId, steps: [] }] }));
export const removeTrack = (project: Project, entryId: string): Project => withTracker(project, (now) => ({ ...now, tracks: now.tracks.filter((track) => track.entryId !== entryId) }));

const withSteps = (project: Project, entryId: string, change: (steps: StatStep[]) => StatStep[]): Project =>
  withTracker(project, (now) => ({ ...now, tracks: now.tracks.map((track) => (track.entryId === entryId ? { ...track, steps: change(track.steps) } : track)) }));

export function addStep(project: Project, entryId: string, step: Omit<StatStep, "id">): { project: Project; id: string } {
  const id = createId("step");
  return { project: withSteps(addTrack(project, entryId), entryId, (steps) => [...steps, { ...step, id }]), id };
}
export const updateStep = (project: Project, entryId: string, id: string, patch: Partial<Omit<StatStep, "id">>): Project => withSteps(project, entryId, (steps) => steps.map((step) => (step.id === id ? { ...step, ...patch } : step)));
export const removeStep = (project: Project, entryId: string, id: string): Project => withSteps(project, entryId, (steps) => steps.filter((step) => step.id !== id));

/** The value a character starts with, typed straight into the sheet. */
export function setStart(project: Project, entryId: string, kind: StepKind, name: string, value: string): Project {
  const same = (step: StatStep) => step.chapterId === START && step.kind === kind && (kind === "stat" ? step.name === name : keyOf(step.name) === keyOf(name));
  const found = trackOf(project, entryId)?.steps.find(same);
  if (!value.trim()) return found ? removeStep(project, entryId, found.id) : project;
  return found ? updateStep(project, entryId, found.id, { value, op: "set" }) : addStep(project, entryId, { chapterId: START, kind, name, op: "set", value }).project;
}

/* ---------- In the manuscript ---------- */

/** A character's sheet by the end of a chapter as a system box, ready to put in it. */
export function statBox(project: Project, entryId: string, chapterId: string): string {
  const sheet = sheetAt(project, entryId, chapterId);
  const words = (text: string) => cellLine([{ text }]);
  const headless = (rows: [string, Amount | undefined][]) => writeTable(rows.map(([name, value]) => [words(name), words(showAmount(value))]), [], false);
  const parts = [`**${words(entryById(project, entryId)?.name ?? "") || "Status"}**`];
  const stats = sheet.stats.filter(({ stat, value }) => stat.name.trim() && value !== undefined).map(({ stat, value }): [string, Amount | undefined] => [stat.name.trim(), value]);
  if (stats.length) parts.push(headless(stats));
  for (const [title, list] of [["Skills", sheet.skills], ["Inventory", sheet.items]] as const) if (list.length) parts.push(title, headless(list.map(({ name, value }) => [name, value])));
  return `:::system\n\n${parts.join("\n\n")}\n\n:::`;
}

const plain = (block: ProseBlock) => ("inlines" in block ? block.inlines.map((inline) => inline.text).join("") : "");
const inSystem = (block: ProseBlock) => block.type === "system" || (isCell(block) && block.box === "system");

/** The system boxes of a chapter, each as its blocks. */
function systemBoxes(blocks: ProseBlock[]): ProseBlock[][] {
  const boxes: ProseBlock[][] = [];
  blocks.forEach((block, at) => {
    if (!inSystem(block)) return;
    if (at && inSystem(blocks[at - 1]) && !("stanza" in block && block.stanza)) boxes[boxes.length - 1].push(block);
    else boxes.push([block]);
  });
  return boxes;
}

/** Numbers as written: "1,200", "80/150". One with a sign is a change, not a total. */
const numbersIn = (text: string): number[] => [...text.matchAll(/(?<![\p{L}\p{N}.,+−-])\d[\d,]*(?:\.\d+)?/gu)].map(([number]) => Number(number.replace(/,/g, "")));

/** What a box says each of these names is: every number given for it. */
export function readBox(box: ProseBlock[], names: string[]): { name: string; numbers: number[] }[] {
  const found: { name: string; numbers: number[] }[] = [];
  const add = (name: string, text: string) => {
    const numbers = /^[^\p{L}]*$/u.test(text.trim().split(/\s*[(;]/)[0]) ? numbersIn(text) : [];
    if (numbers.length) found.push({ name, numbers });
  };
  const named = (text: string) => names.find((name) => keyOf(name) === keyOf(text.replace(/[:：]\s*$/, "")));
  box.forEach((block, index) => {
    const rows = tableAt(box, index)?.map((row) => row.map((at) => plain(box[at])));
    if (rows) {
      // Names down the side with the number next to them, or along the top with the number below.
      const side = rows.flatMap((row) => row.flatMap((cell, at) => (at + 1 < row.length && named(cell) && !named(row[at + 1]) ? [{ name: named(cell)!, text: row[at + 1] }] : [])));
      const top = rows[0].filter((cell) => named(cell)).length > 1 && rows.length > 1 ? rows[0].flatMap((cell, at) => (named(cell) ? [{ name: named(cell)!, text: rows[1][at] ?? "" }] : [])) : [];
      for (const { name, text } of top.length ? top : side) add(name, text);
    }
    if (isCell(block)) return;
    const text = plain(block);
    for (const name of names) {
      const at = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[:：=]\\s*([^\\p{L}|;]*)`, "giu");
      for (const match of text.matchAll(at)) add(name, match[1]);
    }
  });
  return found;
}

export type StatClash =
  | { kind: "reads"; entryId: string; chapterId: string; name: string; says: number; has: Amount }
  | { kind: "short"; entryId: string; chapterId: string; name: string; has: number }
  | { kind: "formula"; statId: string; name: string; error: string };

/**
 * Where the numbers no longer agree: a system box that gives a total other than
 * the one worked out for its chapter, something used that they don't have, and
 * a formula that can't be worked out. A box belongs to the character it names,
 * or to the only one with stats.
 */
export function statClashes(project: Project, texts: Record<string, string>): StatClash[] {
  const { stats, tracks } = statTracker(project);
  const known = tracks.filter((track) => entryById(project, track.entryId));
  if (!stats.length && !known.length) return [];
  const clashes: StatClash[] = [];
  const order = storyOrder(project);
  const broken = new Map<string, StatClash>();
  const people = known.map((track) => {
    const steps = stepsInOrder(project, track);
    const tally = nothing();
    const short = new Set<string>();
    /** All the sheets that are true at some point in each chapter. */
    const sheets = new Map<string, Sheet[]>();
    let at = 0;
    for (const id of [START, ...order]) {
      const here = [sheetOf(stats, tally)];
      for (; at < steps.length && steps[at].chapterId === id; at += 1) {
        const step = steps[at];
        take(stats, tally, step);
        here.push(sheetOf(stats, tally));
        const key = keyOf(step.name);
        const left = tally.item.get(key)?.value;
        if (step.kind === "item" && typeof left === "number" && left < 0 && !short.has(key)) {
          short.add(key);
          clashes.push({ kind: "short", entryId: track.entryId, chapterId: id, name: step.name.trim(), has: left });
        }
      }
      sheets.set(id, here);
    }
    for (const { stat, error } of sheetOf(stats, tally).stats) if (error && !broken.has(stat.id)) broken.set(stat.id, { kind: "formula", statId: stat.id, name: stat.name.trim() || "Untitled", error });
    const names = entryNames(entryById(project, track.entryId)!).map((name) => new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu"));
    return { track, sheets, names };
  });
  for (const chapterId of order) {
    const text = texts[chapterId];
    if (!text?.includes(":::")) continue;
    for (const box of systemBoxes(parseProse(text))) {
      const words = box.map(plain).join("\n");
      const named = people.filter(({ names }) => names.some((name) => name.test(words)));
      const owner = named.length === 1 ? named[0] : !named.length && people.length === 1 ? people[0] : null;
      const sheets = owner?.sheets.get(chapterId);
      if (!owner || !sheets) continue;
      const all = sheets.map((sheet) => new Map([...sheet.items, ...sheet.skills, ...sheet.stats.map(({ stat, value }) => ({ name: stat.name, value }))].map(({ name, value }) => [keyOf(name), value] as const)));
      const last = all[all.length - 1];
      const names = [...stats.map((stat) => stat.name.trim()), ...sheets[sheets.length - 1].skills.map(({ name }) => name), ...sheets[sheets.length - 1].items.map(({ name }) => name)].filter(Boolean);
      for (const { name, numbers } of readBox(box, [...new Set(names)])) {
        const has = last.get(keyOf(name));
        if (typeof has !== "number" || all.some((sheet) => numbers.includes(sheet.get(keyOf(name)) as number))) continue;
        if (!clashes.some((clash) => clash.kind === "reads" && clash.entryId === owner.track.entryId && clash.chapterId === chapterId && clash.name === name)) {
          clashes.push({ kind: "reads", entryId: owner.track.entryId, chapterId, name, says: numbers[numbers.length - 1], has });
        }
      }
    }
  }
  return [...broken.values(), ...clashes];
}

/** How many of a chapter's words are in system boxes. */
export function systemShare(prose: string, count: (text: string) => number): { system: number; words: number } {
  let [system, words] = [0, 0];
  for (const block of parseProse(prose)) {
    const here = count(plain(block));
    words += here;
    if (inSystem(block)) system += here;
  }
  return { system, words };
}

/** Read stats from project.json, ignoring anything malformed. */
export function parseStats(value: unknown, known: Set<string>): StatTracker | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const text = (item: unknown, most = 300) => (typeof item === "string" ? item.slice(0, most) : "");
  const rows = (list: unknown) => (Array.isArray(list) ? list : []).filter((item): item is Record<string, unknown> => !!item && typeof item === "object");
  const stats = rows(raw.stats).flatMap((item): Stat[] => (typeof item.id === "string" ? [{ id: item.id, name: text(item.name), ...(text(item.formula) ? { formula: text(item.formula) } : {}) }] : []));
  const ids = new Set(stats.map((stat) => stat.id));
  const tracks = rows(raw.tracks).flatMap((item): StatTrack[] => {
    if (typeof item.entryId !== "string" || !known.has(item.entryId)) return [];
    const steps = rows(item.steps).flatMap((step): StatStep[] => {
      const kind = step.kind;
      if (typeof step.id !== "string" || (kind !== "stat" && kind !== "skill" && kind !== "item") || (kind === "stat" && !ids.has(text(step.name)))) return [];
      return [{ id: step.id, chapterId: text(step.chapterId), kind, name: text(step.name), op: step.op === "add" ? "add" : "set", value: text(step.value) }];
    });
    return [{ entryId: item.entryId, steps }];
  });
  return stats.length || tracks.length ? { stats, tracks } : undefined;
}
