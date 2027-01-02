import { t } from "../i18n";
import { isCell, NOTE_MARK, parseProse, type ProseBlock } from "../model/markdown";
import type { Finding } from "./types";

/**
 * Grammar notes from Harper, which runs inside the app (see harper.ts). Each
 * paragraph is read once and remembered, so an edit has only the paragraph it
 * is in read again.
 */
export type GrammarRule = { id: string; label: string };
export type GrammarMatch = { at: number; length: number; kind: string; message: string; rule: GrammarRule; fixes: string[] };
export type Ask = (texts: string[], british: boolean) => Promise<GrammarMatch[][]>;

const LABELS: Record<string, string> = {
  Agreement: t("Agreement"),
  BoundaryError: t("One word or two"),
  Eggcorn: t("Wrong word"),
  Malapropism: t("Wrong word"),
  Punctuation: t("Punctuation"),
  Repetition: t("Repeated word"),
  Spelling: t("Wrong word"),
  Typo: t("Typo"),
  WordChoice: t("Wrong word"),
  WordOrder: t("Word order"),
};

/** The words of a block as the page has them, without its footnotes. */
const wordsOf = (block: ProseBlock): string => ("inlines" in block && !isCell(block) ? block.inlines.map((inline) => inline.text).join("").replaceAll(NOTE_MARK, "").replace(/\n/g, " ") : "");

/** As much as is read in one go, so that a change in the meantime is soon noticed. */
const MOST = 12_000;
const MOST_KEPT = 20_000;
const kept = new Map<string, GrammarMatch[]>();
const keyOf = (text: string, british: boolean) => `${british ? "gb" : "us"}|${text}`;

/** Reads the paragraphs not read before. `wanted` is asked between goes, so that an old reading stops when the words change. */
export async function readParagraphs(texts: string[], british: boolean, ask: Ask, wanted: () => boolean = () => true): Promise<void> {
  const fresh = [...new Set(texts)].filter((text) => /\p{L}/u.test(text) && !kept.has(keyOf(text, british)));
  while (fresh.length && wanted()) {
    const batch = [fresh.shift()!];
    let size = batch[0].length;
    while (fresh.length && size + fresh[0].length < MOST) {
      size += fresh[0].length;
      batch.push(fresh.shift()!);
    }
    (await ask(batch, british)).forEach((found, index) => {
      if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
      kept.set(keyOf(batch[index], british), found);
    });
  }
}

const sentenceAround = (text: string, at: number, length: number) => {
  const from = Math.max(text.lastIndexOf(". ", at), text.lastIndexOf("? ", at), text.lastIndexOf("! ", at));
  const to = text.slice(at + length).search(/[.?!](?:\s|[”"’]|$)/);
  return text.slice(from < 0 ? 0 : from + 2, to < 0 ? undefined : at + length + to + 1).trim();
};

/** A chapter's notes, from the paragraphs read so far. */
export function grammarFindings(chapter: { id: string; title: string; prose: string }, british: boolean, ignoredRules: GrammarRule[]): Finding[] {
  const ignored = new Set(ignoredRules.map((rule) => rule.id));
  const seen = new Map<string, number>();
  return parseProse(chapter.prose).flatMap((block, index) => {
    const text = wordsOf(block);
    return (kept.get(keyOf(text, british)) ?? []).flatMap((match): Finding[] => {
      if (ignored.has(match.rule.id)) return [];
      const word = text.slice(match.at, match.at + match.length);
      // Without its place, so the same note keeps its id while words are added before it.
      const name = `${chapter.id}-grammar-${match.rule.id}-${word}`;
      const count = seen.get(name) ?? 0;
      seen.set(name, count + 1);
      return [{ id: `${name}-${count}`, group: "grammar", label: LABELS[match.kind] ?? t("Grammar"), message: match.message, excerpt: sentenceAround(text, match.at, match.length), line: 0, column: 0, chapterId: chapter.id, chapterTitle: chapter.title, spot: { block: index, at: match.at, text: word }, rule: match.rule, fixes: match.fixes }];
    });
  });
}

export const paragraphsOf = (prose: string): string[] => parseProse(prose).map(wordsOf).filter((text) => text.trim());
