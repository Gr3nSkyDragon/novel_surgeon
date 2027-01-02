import type { AlmanacSection } from "./almanac";
import { bible, type StoryBible } from "./bible";
import { createId } from "./ids";
import { sayingParts } from "../voice/ipa";
import type { Project } from "./types";

/**
 * The words of invented languages, kept with the Story Bible in project.json.
 * A word and its other forms count as spelled right, Read Aloud says them as
 * written here, and the dictionary page prints them at the back of the book.
 */
export type LexiconWord = {
  id: string;
  word: string;
  /** How it is said, by ear or in IPA between slashes, as in the Story Bible. */
  say?: string;
  /** Part of speech, in the writer's own words: "noun", "n.", "particle". */
  part?: string;
  meaning: string;
  etymology?: string;
  /** Plurals, tenses and cases as they are written in the book. */
  forms?: string[];
  morphology?: string;
  /** Kept out of the printed dictionary. */
  unprinted?: true;
};

export type Language = {
  id: string;
  name: string;
  /** Sounds, word order, and whatever else is true of the whole language. */
  notes?: string;
  words: LexiconWord[];
  unprinted?: true;
};

export const PARTS_OF_SPEECH = ["noun", "verb", "adjective", "adverb", "pronoun", "preposition", "conjunction", "particle", "interjection", "number", "name", "prefix", "suffix", "phrase"];

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

export const languages = (project: Project): Language[] => bible(project).languages ?? [];

/** A language's words in dictionary order. One with no spelling yet stays at the end. */
export const inOrder = (words: LexiconWord[]): LexiconWord[] =>
  [...words].sort((a, b) => Number(!a.word.trim()) - Number(!b.word.trim()) || collator.compare(a.word.trim().replace(/^-+/, ""), b.word.trim().replace(/^-+/, "")));

function withLanguages(project: Project, change: (all: Language[]) => Language[]): Project {
  const { languages: before = [], ...rest } = bible(project);
  const next = change(before);
  const book: StoryBible = next.length ? { ...rest, languages: next } : rest;
  return { ...project, bible: book };
}

export function addLanguage(project: Project, name = ""): { project: Project; id: string } {
  const id = createId("lang");
  return { project: withLanguages(project, (all) => [...all, { id, name, words: [] }]), id };
}

export const updateLanguage = (project: Project, id: string, patch: Partial<Omit<Language, "id" | "words">>): Project =>
  withLanguages(project, (all) => all.map((language) => (language.id === id ? { ...language, ...patch } : language)));

export const removeLanguage = (project: Project, id: string): Project => withLanguages(project, (all) => all.filter((language) => language.id !== id));

const withWords = (project: Project, id: string, change: (words: LexiconWord[]) => LexiconWord[]): Project =>
  withLanguages(project, (all) => all.map((language) => (language.id === id ? { ...language, words: change(language.words) } : language)));

export function addWord(project: Project, languageId: string, word = ""): { project: Project; id: string } {
  const id = createId("word");
  return { project: withWords(project, languageId, (words) => [...words, { id, word, meaning: "" }]), id };
}

export const updateWord = (project: Project, languageId: string, id: string, patch: Partial<Omit<LexiconWord, "id">>): Project =>
  withWords(project, languageId, (words) => words.map((word) => (word.id === id ? { ...word, ...patch } : word)));

export const removeWord = (project: Project, languageId: string, id: string): Project => withWords(project, languageId, (words) => words.filter((word) => word.id !== id));

/** The words that look for: in the word, its forms or its meaning. */
export function findWords(language: Language, query: string): LexiconWord[] {
  const needle = query.trim().toLowerCase();
  return inOrder(language.words.filter((word) => !needle || [word.word, word.meaning, ...(word.forms ?? [])].some((text) => text.toLowerCase().includes(needle))));
}

/** Every spelling the lexicon holds, a phrase cut into its words, for the spelling check. An ending on its own ("-ith") is not a word. */
export function lexiconSpellings(project: Project | null | undefined): string[] {
  if (!project) return [];
  const out = new Set<string>();
  for (const language of languages(project)) {
    for (const word of language.words) {
      for (const spelling of [word.word, ...(word.forms ?? [])]) {
        for (const part of spelling.trim().split(/\s+/)) if (/\p{L}/u.test(part) && !/^[-–]|[-–]$/.test(part)) out.add(part);
      }
    }
  }
  return [...out];
}

/** How the lexicon says its words, for Read Aloud, which goes word by word (see bibleSayings). */
export function lexiconSayings(project: Project): { word: string; as: string }[] {
  return languages(project).flatMap(({ words }) =>
    words.flatMap(({ word, say }) => {
      const [name, said] = [word.trim(), say?.trim()];
      if (!name || !said) return [];
      const spelled = name.split(/\s+/);
      if (spelled.length === 1) return [{ word: name, as: said }];
      const parts = sayingParts(said);
      return parts.length === spelled.length ? spelled.map((part, index) => ({ word: part, as: parts[index] })) : [];
    }),
  );
}

/** The dictionary as printed: a part for each language, its words in order. */
export function printedLexicon(project: Project): AlmanacSection[] {
  const say = project.back?.lexicon?.say;
  const brief = project.back?.lexicon?.brief;
  return languages(project).flatMap((language): AlmanacSection[] => {
    if (language.unprinted) return [];
    const entries = inOrder(language.words).flatMap((word) => {
      if (word.unprinted || !word.word.trim()) return [];
      const details = brief
        ? []
        : [
            { label: "Forms", value: (word.forms ?? []).join(", ") },
            { label: "From", value: word.etymology?.trim() ?? "" },
          ].filter(({ value }) => value);
      return [
        {
          id: word.id,
          term: word.word.trim(),
          definition: word.meaning.trim(),
          ...(say && word.say?.trim() ? { say: word.say.trim() } : {}),
          ...(word.part?.trim() ? { part: word.part.trim() } : {}),
          ...(details.length ? { details } : {}),
        },
      ];
    });
    return entries.length ? [{ title: language.name.trim() || "Dictionary", entries }] : [];
  });
}

/** Read languages from project.json, ignoring anything malformed. */
export function parseLanguages(value: unknown): Language[] {
  const text = (item: unknown, most = 5000) => (typeof item === "string" ? item.slice(0, most) : "");
  const optional = <K extends string>(key: K, item: unknown, most?: number) => (text(item, most) ? ({ [key]: text(item, most) } as Record<K, string>) : {});
  return (Array.isArray(value) ? value : []).flatMap((raw): Language[] => {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string") return [];
    const words = (Array.isArray(raw.words) ? raw.words : []).flatMap((item: Record<string, unknown> | null): LexiconWord[] => {
      if (!item || typeof item !== "object" || typeof item.id !== "string") return [];
      const forms = (Array.isArray(item.forms) ? item.forms : []).filter((form): form is string => typeof form === "string" && !!form.trim());
      return [
        {
          id: item.id,
          word: text(item.word, 300),
          ...optional("say", item.say, 300),
          ...optional("part", item.part, 100),
          meaning: text(item.meaning),
          ...optional("etymology", item.etymology),
          ...(forms.length ? { forms } : {}),
          ...optional("morphology", item.morphology),
          ...(item.unprinted === true ? { unprinted: true as const } : {}),
        },
      ];
    });
    return [{ id: raw.id, name: text(raw.name, 200), ...optional("notes", raw.notes), words, ...(raw.unprinted === true ? { unprinted: true as const } : {}) }];
  });
}
