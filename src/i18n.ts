import { Fragment, createElement, type ReactNode } from "react";

/**
 * The interface's words. Each is written in the code in English, which is
 * also its key in the language files (lang/*.json): `t("Add chapter")`. A file
 * that leaves one out shows the English.
 *
 * `{name}` in a text is filled from the values given after it. A translation
 * can put them in any order.
 */
/** One text, or one for each way the language counts: one, two, few, many, other. */
type Entry = string | Partial<Record<Intl.LDMLPluralRule, string>>;
export type Words = Record<string, Entry>;

let words: Words = {};
let code = "en";
let counting = new Intl.PluralRules("en");

/** Called once, before anything that has words in it is loaded. */
export function setWords(language: string, found: Words): void {
  words = found;
  code = language;
  counting = new Intl.PluralRules(language);
}
/** The language the interface is in, for dates, numbers, and names of languages. */
export const language = (): string => code;
/** What a worker needs to speak the same language. */
export type Spoken = { language: string; words: Words };
export const spoken = (): Spoken => ({ language: code, words });

type Values = Record<string, unknown>;
const HOLE = /\{\{|\{(\w+)\}/g;
const shown = (value: unknown) => (value === undefined || value === null || value === false || value === true ? "" : String(value));
const fill = (text: string, values?: Values) => text.replace(HOLE, (hole, name?: string) => (name === undefined ? "{" : values && name in values ? shown(values[name]) : hole));
const find = (key: string): string => {
  const entry = words[key];
  return (typeof entry === "string" ? entry : entry?.other) || key;
};
const counted = (count: number, one: string, other: string): string => {
  const entry = words[other];
  if (!entry) return count === 1 ? one : other;
  if (typeof entry === "string") return entry;
  return entry[counting.select(count)] || entry.other || (count === 1 ? one : other);
};

export const t = (text: string, values?: Values): string => fill(find(text), values);
/** A text that depends on a number. */
export const tn = (count: number, one: string, other: string, values?: Values): string => fill(counted(count, one, other), values);

/** The same, where a value can be a button, a link, or anything else drawn inside the sentence. */
function drawn(text: string, values: Record<string, ReactNode>): ReactNode {
  const parts: ReactNode[] = [];
  let from = 0;
  for (const hole of text.matchAll(HOLE)) {
    if (hole.index > from) parts.push(text.slice(from, hole.index));
    parts.push(hole[1] === undefined ? "{" : hole[1] in values ? values[hole[1]] : hole[0]);
    from = hole.index + hole[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return createElement(Fragment, null, ...parts);
}
export const tx = (text: string, values: Record<string, ReactNode> = {}): ReactNode => drawn(find(text), values);
export const tnx = (count: number, one: string, other: string, values: Record<string, ReactNode> = {}): ReactNode => drawn(counted(count, one, other), values);

/** "1,204 words": a number and what it counts. Say the plural where it isn't the word and an s. */
export const many = (count: number, one: string, more = `${one}s`): string => tn(count, `{count} ${one}`, `{count} ${more}`, { count: count.toLocaleString(code === "en" ? undefined : code) });
/** Marks a text that is kept in English and only shown in the writer's language, with `t(value)`, so that it gets into the language files. */
export const kept = <T extends string>(text: T): T => text;
