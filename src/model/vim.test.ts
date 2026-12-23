import { describe, expect, it } from "vitest";
import { lastChar, nextParagraph, nextSentence, nextWord, paragraphEnd, previousParagraph, previousSentence, previousWord, rest, wordEnd } from "./vim";

const text = "The river didn’t rise. It fell!\n\n“Go,” she said.\n";
const at = (words: string) => text.indexOf(words);

describe("Vim movement keys", () => {
  it("moves by word, stopping at punctuation and across paragraphs", () => {
    expect(nextWord(text, 0)).toBe(at("river"));
    expect(nextWord(text, at("didn’t"))).toBe(at("rise"));
    expect(nextWord(text, at("rise"))).toBe(at(". It"));
    expect(nextWord(text, at("!"))).toBe(at("“Go"));
    expect(wordEnd(text, 0)).toBe(2);
    expect(wordEnd(text, 2)).toBe(at("river") + 4);
    expect(previousWord(text, at("river"))).toBe(0);
    expect(previousWord(text, at("river") + 3)).toBe(at("river"));
    expect(previousWord(text, 0)).toBe(0);
  });

  it("moves by sentence and paragraph", () => {
    expect(nextSentence(text, 0)).toBe(at("It fell"));
    expect(nextSentence(text, at("It fell"))).toBe(at("“Go"));
    expect(previousSentence(text, at("“Go"))).toBe(at("It fell"));
    expect(previousSentence(text, 5)).toBe(0);
    expect(nextParagraph(text, 0)).toBe(at("!") + 2);
    expect(previousParagraph(text, at("she"))).toBe(at("“Go"));
    expect(previousParagraph(text, at("“Go"))).toBe(at("“Go") - 1);
    expect(previousParagraph(text, 0)).toBe(0);
  });

  it("stays inside the text at its ends", () => {
    expect(lastChar(text)).toBe(text.length - 2);
    expect(nextParagraph(text, at("she"))).toBe(lastChar(text));
    expect(nextSentence(text, at("she"))).toBe(lastChar(text));
    expect(wordEnd(text, lastChar(text))).toBe(lastChar(text));
    expect(nextWord(text, text.length)).toBe(text.length);
    for (const move of [nextWord, wordEnd, previousWord, nextSentence, previousSentence, nextParagraph, previousParagraph, rest]) expect(move("\n", 0)).toBeLessThanOrEqual(1);
    expect(lastChar("\n")).toBe(0);
  });

  it("rests on a letter, or on an empty paragraph", () => {
    expect(rest(text, paragraphEnd(text, 0))).toBe(at("!"));
    expect(rest(text, at("!") + 2)).toBe(at("!") + 2);
    expect(rest(text, 3)).toBe(3);
  });
});
