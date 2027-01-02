import { expect, it } from "vitest";
import { parseProject } from "../model/project";
import { grammarFindings, ownWords, paragraphsOf, readParagraphs, type Ask, type GrammarTaste } from "./grammar";

const taste: GrammarTaste = { port: 8081, language: "en-US", motherTongue: "de", picky: true, ignored: [] };
const asked: { text: string; rest: object }[] = [];
/** Finds "teh" as a misspelling and "a apple" as grammar, as LanguageTool would answer. */
const ask: Ask = async ({ data, ...rest }) => {
  const text = (JSON.parse(data) as { annotation: { text: string }[] }).annotation[0].text;
  asked.push({ text, rest });
  const all = (pattern: RegExp, id: string, issueType: string, value: string) => [...text.matchAll(pattern)].map((match) => ({ offset: match.index, length: match[0].length, message: `About ${match[0]}`, replacements: [{ value }], rule: { id, description: `The ${id} rule`, issueType, category: { name: "Mistakes" } } }));
  return { matches: [...all(/Teh|Velra/g, "SPELL", "misspelling", "The"), ...all(/\ba(?= apple)/g, "A_AN", "grammar", "an")] };
};
const chapter = { id: "c-1", title: "One", prose: "Teh *river* rose. She ate a apple. Then home.^[A note.]\n\n| Teh | b |\n| --- | --- |\n| c | d |\n\nVelra slept." };

it("finds its way back to the words on the page", async () => {
  await readParagraphs(paragraphsOf(chapter.prose), taste, ask);
  expect(asked).toEqual([{ text: "Teh river rose. She ate a apple. Then home.\n\nVelra slept.\n\n", rest: { language: "en-US", motherTongue: "de", level: "picky" } }]);
  const found = grammarFindings(chapter, taste, new Set());
  expect(found.map(({ spot, fixes, spelling, excerpt }) => [spot, fixes, spelling, excerpt])).toEqual([
    [{ block: 0, at: 0, text: "Teh" }, ["The"], true, "Teh river rose."],
    [{ block: 0, at: 24, text: "a" }, ["an"], undefined, "She ate a apple."],
    [{ block: 5, at: 0, text: "Velra" }, ["The"], true, "Velra slept."],
  ]);
});

it("sends only the paragraph that changed", async () => {
  const before = asked.length;
  const prose = `${chapter.prose}\n\nA new one.`;
  await readParagraphs(paragraphsOf(prose), taste, ask);
  expect(asked.slice(before).map(({ text }) => text)).toEqual(["A new one.\n\n"]);
  await readParagraphs(paragraphsOf(`${prose}\n\nLater.`), taste, ask, () => false);
  expect(asked).toHaveLength(before + 1);
});

it("leaves out ignored rules and the book's own words", () => {
  const project = { ...parseProject(JSON.stringify({ version: 1, title: "B", chapters: [], acts: [] })), dictionary: ["Velra"] };
  expect(ownWords(parseProject(JSON.stringify(project)))).toEqual(new Set(["velra"]));
  expect(grammarFindings(chapter, { ...taste, ignored: [{ id: "A_AN", label: "" }] }, ownWords(project)).map(({ spot }) => spot!.text)).toEqual(["Teh"]);
});
