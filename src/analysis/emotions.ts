import { inItsSentence, speechSpans, type FilterHit } from "./filters";

/**
 * Feelings named instead of shown: "she was furious", "he felt a wave of
 * dread". Only the narration is searched, and only where a verb hands someone
 * the feeling, so "the angry sea" and "a nervous laugh" are left alone.
 */
const ADJECTIVES = `angry furious enraged mad sad happy glad nervous anxious scared afraid terrified frightened jealous envious guilty ashamed
embarrassed lonely excited thrilled relieved frustrated annoyed irritated confused worried depressed miserable heartbroken devastated hopeful
grateful proud disappointed bitter resentful panicked uneasy shocked stunned amazed bored overwhelmed`.split(/\s+/);
const NOUNS = `anger fury rage sadness grief sorrow happiness joy fear terror dread panic anxiety jealousy envy guilt shame relief frustration
confusion worry despair hope gratitude pride disappointment bitterness resentment shock boredom`.split(/\s+/);
const WORDS = new Set([...ADJECTIVES, ...NOUNS]);

/** Whether a word is one of these feelings, so a paragraph with none needs no closer look. */
export const mayTell = (word: string): boolean => WORDS.has(word);

const START = "(?<![\\p{L}'’-])";
const END = "(?![\\p{L}'’-])";
const MODIFIER = "(?:(?:so|very|too|really|quite|a\\s+little|a\\s+bit|\\p{L}+ly)\\s+)";
const STATE = new RegExp(`${START}(?:was|were|is|are|am|feel|felt|feels|seemed|seems|looked|looks|grew|became|turned|remained)\\s+${MODIFIER}{0,2}(${ADJECTIVES.join("|")})${END}`, "giu");
const WAVE = new RegExp(
  `${START}(?:feel|feels|felt|feeling|filled\\s+with|overcome\\s+with|struck\\s+by|washed\\s+over\\s+with)\\s+(?:an?\\s+(?:(?:sudden|sharp|cold|hot)\\s+)?(?:wave|surge|pang|flash|rush|stab|jolt|spike|sense|feeling)\\s+of\\s+)?(${NOUNS.join("|")})${END}`,
  "giu",
);
/** "The coffee was bitter": a taste, unless it is a person who is. */
const PERSON = /(?<!\p{L})(?:[Ii]|[Hh]e|[Ss]he|[Tt]hey|[Ww]e|[Yy]ou|[Ww]ho|(?!(?:It|That|This|There|These|Those)\s)\p{Lu}[\p{L}'’-]*)\s+$/u;

/** A named feeling, and where in the paragraph it is, so that no other check reports the same words. */
export type EmotionHit = FilterHit & { span: [number, number] };

export function findEmotions(paragraph: string, spans = speechSpans(paragraph)): EmotionHit[] {
  const hits: EmotionHit[] = [];
  for (const pattern of [STATE, WAVE]) {
    for (const match of paragraph.matchAll(pattern)) {
      const [phrase, feeling] = match;
      const [from, to] = [match.index, match.index + phrase.length];
      if (spans.some(([start, end]) => from < end && to > start)) continue;
      // Joy and Hope, with a capital, are people.
      if (!/^\p{Ll}/u.test(feeling)) continue;
      const before = paragraph.slice(0, from);
      if (feeling === "bitter" && !PERSON.test(before)) continue;
      hits.push({ verb: feeling, kind: "emotion", phrase, span: [from, to], ...inItsSentence(paragraph, from, to) });
    }
  }
  return hits.sort((left, right) => left.span[0] - right.span[0]);
}
