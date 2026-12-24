import { STOP_WORDS } from "../analysis/lexicon";
import { bible } from "./bible";
import { entryNames } from "./bibleMentions";
import { bareText } from "./markdown";
import { blockTexts } from "./notePins";
import { manuscriptOrder } from "./project";
import { castOf, chapterSpeeches } from "./speakers";
import type { Project } from "./types";

/**
 * How each character talks, side by side: how long their lines are, how often
 * they shorten "do not" to "don't", ask or exclaim, and the words that are
 * theirs. Who says what comes from model/speakers, with the writer's fixes.
 */
export type Fingerprint = {
  id: string;
  /** One speech in one paragraph, however often a tag breaks it up. */
  lines: number;
  words: number;
  /** Words in a line, on average. */
  length: number;
  /** Of the places that could be contracted, how many are. Null when there were none. */
  contractions: number | null;
  /** Of their sentences. */
  questions: number;
  exclamations: number;
  /** The words they use most, and the ones they use far more than everyone else does. */
  favorites: WordUse[];
  distinctive: WordUse[];
  /** Lines given to them by a guess, not a tag. */
  guessed: number;
};
export type WordUse = { word: string; count: number };
export type DialogueReport = { speakers: Fingerprint[]; /** Lines nobody could be found for. */ unknown: number; lines: number };

const PRONOUN = "(?:i|you|he|she|it|we|they|that|there|here|what|who|where|how)";
const SHORT = new RegExp(`\\b(?:\\p{L}+n't|i'm|${PRONOUN}'(?:re|ve|ll|d|s)|let's|gonna|wanna|gotta|ain't)(?!\\p{L})`, "gu");
/** Only where a contraction would fit: "it is late" could be "it's late", but "yes, it is" could not. */
const LONG = new RegExp(
  `\\b(?:(?:do|does|did|is|are|was|were|has|have|had|will|would|could|should|must) not|cannot|can not|i am(?= \\p{L})|(?:you|we|they) are(?= \\p{L})|(?:he|she|it|that|there|here|what|who|where|how) is(?= \\p{L})|${PRONOUN} (?:will|would)(?= \\p{L})|(?:i|you|we|they) have (?=been|had|got|never|not|always|just|already|done|seen|gone|\\p{L}+ed\\b)|let us(?= \\p{L}))`,
  "gu",
);
/** Small words that are left out of a book's word counts, but give a voice away. */
const TALK = new Set("well oh ah aye yes yeah yep no nope nah okay ok hey now please sorry maybe perhaps actually really just never always indeed quite rather anyway honestly look listen right sure".split(" "));

const count = (text: string, pattern: RegExp) => text.match(pattern)?.length ?? 0;
const plain = (text: string) => text.replace(/[’‘]/g, "'").toLowerCase();

type Heard = { lines: number; words: number; guessed: number; short: number; long: number; sentences: number; questions: number; exclamations: number; uses: Map<string, number> };
const nothing = (): Heard => ({ lines: 0, words: 0, guessed: 0, short: 0, long: 0, sentences: 0, questions: 0, exclamations: 0, uses: new Map() });

export function dialogueReport(project: Project, texts: Record<string, string>, chapterIds = manuscriptOrder(project)): DialogueReport {
  const cast = castOf(project, texts);
  const names = new Set(bible(project).entries.flatMap(entryNames).flatMap((name) => plain(name).split(/[^\p{L}']+/u)));
  const heard = new Map<string, Heard>();
  let unknown = 0;
  let lines = 0;
  for (const chapterId of chapterIds) {
    const prose = texts[chapterId] ?? "";
    if (!/["“]/.test(prose)) continue;
    const blocks = blockTexts(prose);
    // “Go,” she said. “Now.” is one line, said in two parts.
    const whole = new Map<string, { who: string | null; sure: boolean; parts: string[] }>();
    for (const { block, from, to, who, sure } of chapterSpeeches(project, chapterId, prose, cast)) {
      const key = `${block} ${who}`;
      const line = whole.get(key) ?? { who, sure: true, parts: [] };
      line.parts.push(bareText(blocks[block].slice(from, to)).replace(/^["“]|["”]$/g, "").trim());
      line.sure &&= sure;
      whole.set(key, line);
    }
    for (const { who, sure, parts } of whole.values()) {
      const text = plain(parts.join(" "));
      const words = text.match(/\p{L}[\p{L}'-]*|\d+/gu) ?? [];
      if (!words.length) continue;
      lines += 1;
      if (!who) {
        unknown += 1;
        continue;
      }
      const one = heard.get(who) ?? nothing();
      heard.set(who, one);
      one.lines += 1;
      one.words += words.length;
      if (!sure) one.guessed += 1;
      one.short += count(text, SHORT);
      one.long += count(text, LONG);
      // A line that trails off without a mark still ends a sentence.
      for (const [sentence] of text.matchAll(/[^.!?…]*\p{L}[^.!?…]*(?:[.!?…]+|$)/gu)) {
        one.sentences += 1;
        if (/\?[!?]*$/.test(sentence)) one.questions += 1;
        else if (sentence.endsWith("!")) one.exclamations += 1;
      }
      for (const raw of words) {
        const word = raw.replace(/^'+|['-]+$/g, "").replace(/'s$/, "");
        if (word.length < 2 || /^\d/.test(word) || names.has(word) || (STOP_WORDS.has(word) && !TALK.has(word))) continue;
        one.uses.set(word, (one.uses.get(word) ?? 0) + 1);
      }
    }
  }
  const all = [...heard.values()].reduce((sum, one) => sum + one.words, 0);
  const everyone = new Map<string, number>();
  for (const { uses } of heard.values()) for (const [word, times] of uses) everyone.set(word, (everyone.get(word) ?? 0) + times);
  const speakers = [...heard].map(([id, one]): Fingerprint => {
    const uses = [...one.uses].map(([word, times]) => ({ word, count: times })).filter((use) => use.count > 1);
    const others = all - one.words;
    /** How surprising it is to hear it so often from them: nothing at the others' rate, more the further above it. */
    const score = ({ word, count: times }: WordUse) => {
      const expected = (((everyone.get(word) ?? 0) - times + 0.5) / (others + 1)) * one.words;
      return times > expected * 2 ? times * Math.log(times / expected) : 0;
    };
    const byCount = (a: WordUse, b: WordUse) => b.count - a.count || a.word.localeCompare(b.word);
    return {
      id,
      lines: one.lines,
      words: one.words,
      length: one.words / one.lines,
      contractions: one.short + one.long ? one.short / (one.short + one.long) : null,
      questions: one.sentences ? one.questions / one.sentences : 0,
      exclamations: one.sentences ? one.exclamations / one.sentences : 0,
      favorites: [...uses].sort(byCount).slice(0, 8),
      distinctive: others ? uses.map((use) => ({ use, score: score(use) })).filter((item) => item.score > 3).sort((a, b) => b.score - a.score || byCount(a.use, b.use)).slice(0, 8).map((item) => item.use) : [],
      guessed: one.guessed,
    };
  });
  return { speakers: speakers.sort((a, b) => b.lines - a.lines || b.words - a.words), unknown, lines };
}
