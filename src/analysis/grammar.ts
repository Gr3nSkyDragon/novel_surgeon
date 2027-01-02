import { t } from "../i18n";
import { entryNames } from "../model/bibleMentions";
import { bible } from "../model/bible";
import { lexiconSpellings } from "../model/lexicon";
import { isCell, NOTE_MARK, parseProse, type ProseBlock } from "../model/markdown";
import type { Project } from "../model/types";
import type { Finding } from "./types";

/**
 * Grammar notes from LanguageTool, running on this computer (see
 * server/grammar.ts). Each paragraph is read once and remembered, so an edit
 * sends only the paragraph it is in.
 */
export type GrammarRule = { id: string; label: string };
export type GrammarTaste = { port: number; language: string; motherTongue: string; picky: boolean; ignored: GrammarRule[] };
export type GrammarMatch = { at: number; length: number; message: string; label: string; rule: GrammarRule; spelling: boolean; fixes: string[] };

type Answer = { matches?: { offset: number; length: number; message?: string; shortMessage?: string; replacements?: { value?: string }[]; rule?: { id?: string; description?: string; issueType?: string; category?: { name?: string } } }[] };
export type Ask = (body: Record<string, string>) => Promise<Answer>;

/** The words of a block as the page has them, without its footnotes. */
const wordsOf = (block: ProseBlock): string => ("inlines" in block && !isCell(block) ? block.inlines.map((inline) => inline.text).join("").replaceAll(NOTE_MARK, "").replace(/\n/g, " ") : "");

/** As much as goes in one request. Enough to be quick, and little enough to be answered soon. */
const MOST = 12_000;
const MOST_KEPT = 20_000;
const kept = new Map<string, GrammarMatch[]>();

/** What changes the answers. Ignored rules don't: their notes are left out when shown. */
const tasteKey = ({ port, language, motherTongue, picky }: GrammarTaste) => [port, language, motherTongue, picky].join("|");

/** What LanguageTool found in each paragraph, in the order asked. */
export function sortMatches(answer: Answer, starts: number[], lengths: number[]): GrammarMatch[][] {
  const out: GrammarMatch[][] = starts.map(() => []);
  for (const match of answer.matches ?? []) {
    let index = starts.length - 1;
    while (index > 0 && starts[index] > match.offset) index -= 1;
    const at = match.offset - starts[index];
    if (at < 0 || !(match.length > 0) || at + match.length > lengths[index]) continue;
    const { rule } = match;
    out[index].push({
      at,
      length: match.length,
      message: match.message?.trim() || match.shortMessage?.trim() || rule?.description?.trim() || t("Worth a look."),
      label: rule?.category?.name?.trim() || t("Grammar"),
      rule: { id: rule?.id ?? "", label: rule?.description?.trim() || rule?.id || "" },
      // "Misspelling" is also what it calls "a apple". Only these rules read a dictionary.
      spelling: /MORFOLOGIK|HUNSPELL|SPELL/.test(rule?.id ?? ""),
      fixes: (match.replacements ?? []).flatMap(({ value }) => (typeof value === "string" ? [value] : [])).slice(0, 4),
    });
  }
  return out;
}

/** Reads the paragraphs not read before. `wanted` is asked between requests, so that an old reading stops when the words change. */
export async function readParagraphs(texts: string[], taste: GrammarTaste, ask: Ask, wanted: () => boolean = () => true): Promise<void> {
  const key = tasteKey(taste);
  const fresh = [...new Set(texts)].filter((text) => /\p{L}/u.test(text) && !kept.has(`${key}|${text}`));
  while (fresh.length && wanted()) {
    const batch = [fresh.shift()!];
    let size = batch[0].length;
    while (fresh.length && size + fresh[0].length < MOST) {
      size += fresh[0].length;
      batch.push(fresh.shift()!);
    }
    const starts: number[] = [];
    let text = "";
    for (const paragraph of batch) {
      starts.push(text.length);
      text += `${paragraph}\n\n`;
    }
    const answer = await ask({ data: JSON.stringify({ annotation: [{ text }] }), language: taste.language, ...(taste.motherTongue ? { motherTongue: taste.motherTongue } : {}), ...(taste.picky ? { level: "picky" } : {}) });
    sortMatches(answer, starts, batch.map((paragraph) => paragraph.length)).forEach((found, index) => {
      if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
      kept.set(`${key}|${batch[index]}`, found);
    });
  }
}

/** Words this book spells its own way: its dictionary, its languages, and the names in its Story Bible. */
export function ownWords(project: Project): Set<string> {
  const names = bible(project).entries.flatMap((entry) => entryNames(entry).flatMap((name) => name.split(/[\s-]+/)));
  return new Set([...(project.dictionary ?? []), ...lexiconSpellings(project), ...names].map((word) => bare(word)));
}
const bare = (word: string) => word.toLowerCase().replace(/’/g, "'").replace(/'s?$/, "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

const sentenceAround = (text: string, at: number, length: number) => {
  const from = Math.max(text.lastIndexOf(". ", at), text.lastIndexOf("? ", at), text.lastIndexOf("! ", at));
  const to = text.slice(at + length).search(/[.?!](?:\s|[”"’]|$)/);
  return text.slice(from < 0 ? 0 : from + 2, to < 0 ? undefined : at + length + to + 1).trim();
};

/** A chapter's notes, from the paragraphs read so far. */
export function grammarFindings(chapter: { id: string; title: string; prose: string }, taste: GrammarTaste, own: Set<string>): Finding[] {
  const key = tasteKey(taste);
  const ignored = new Set(taste.ignored.map((rule) => rule.id));
  const seen = new Map<string, number>();
  return parseProse(chapter.prose).flatMap((block, index) => {
    const text = wordsOf(block);
    return (kept.get(`${key}|${text}`) ?? []).flatMap((match): Finding[] => {
      const word = text.slice(match.at, match.at + match.length);
      if (ignored.has(match.rule.id) || (match.spelling && word.split(/[\s-]+/).every((part) => own.has(bare(part))))) return [];
      // Without its place, so the same note keeps its id while words are added before it.
      const name = `${chapter.id}-grammar-${match.rule.id}-${word}`;
      const count = seen.get(name) ?? 0;
      seen.set(name, count + 1);
      return [{ id: `${name}-${count}`, group: "grammar", label: match.label, message: match.message, excerpt: sentenceAround(text, match.at, match.length), line: 0, column: 0, chapterId: chapter.id, chapterTitle: chapter.title, spot: { block: index, at: match.at, text: word }, rule: match.rule, fixes: match.fixes, ...(match.spelling ? { spelling: true as const } : {}) }];
    });
  });
}

export const paragraphsOf = (prose: string): string[] => parseProse(prose).map(wordsOf).filter((text) => text.trim());
