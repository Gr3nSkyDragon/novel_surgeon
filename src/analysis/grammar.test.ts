import { beforeAll, expect, it } from "vitest";
import { slimBinaryInlined } from "harper.js/slimBinaryInlined";
import { grammarFindings, paragraphsOf, readParagraphs, type Ask } from "./grammar";
import { openHarper, speechIn, type HarperReader } from "./harper";

let harper: HarperReader;
beforeAll(async () => {
  harper = await openHarper(slimBinaryInlined, false);
}, 30_000);

const asked: string[][] = [];
const ask: Ask = (texts) => {
  asked.push(texts);
  return harper(texts);
};
const notes = async (text: string) => (await harper([text]))[0].map((match) => [text.slice(match.at, match.at + match.length), match.fixes[0]]);
const chapter = { id: "c-1", title: "One", prose: "😀 The *the* river rose. She ate a apple. Then home.^[A note.]\n\n| a apple | b |\n| --- | --- |\n| c | d |\n\nI could of slept." };

it("finds its way back to the words on the page", async () => {
  await readParagraphs(paragraphsOf(chapter.prose), false, ask);
  expect(asked).toEqual([["😀 The the river rose. She ate a apple. Then home.", "I could of slept."]]);
  const found = grammarFindings(chapter, false, []);
  expect(found.map(({ spot, fixes, excerpt }) => [spot, fixes, excerpt])).toEqual([
    [{ block: 0, at: 3, text: "The the" }, ["The"], "😀 The the river rose."],
    [{ block: 0, at: 31, text: "a" }, ["an"], "She ate a apple."],
    [{ block: 5, at: 2, text: "could of" }, ["could have"], "I could of slept."],
  ]);
  expect(grammarFindings(chapter, false, [found[1].rule!])).toHaveLength(2);
});

it("reads only the paragraph that changed", async () => {
  const before = asked.length;
  const prose = `${chapter.prose}\n\nA new one.`;
  await readParagraphs(paragraphsOf(prose), false, ask);
  expect(asked.slice(before)).toEqual([["A new one."]]);
  await readParagraphs(paragraphsOf(`${prose}\n\nLater.`), false, ask, () => false);
  expect(asked).toHaveLength(before + 1);
});

it("catches slips, in the book’s own apostrophes", async () => {
  expect(await notes("The ferry lost it’s rope, and their was no boat.")).toEqual([["it’s", "its"], ["their", "there"]]);
  expect(await notes("He is taller then me.")).toEqual([["then", "than"]]);
  expect(await notes("Its a shame.")).toEqual([["Its", "It’s"]]);
});

it("lets characters talk as they talk", async () => {
  expect(await notes("“I ain’t goin’, an’ they was gonna leave,” Tobias said. “She don’t care.”")).toEqual([]);
  expect(await notes("She don’t care.")).toEqual([["don’t", "doesn’t"]]);
  expect(await notes("“The boat lost it’s rope.”")).toEqual([["it’s", "its"]]);
});

it("leaves names, spelling, fragments, and long sentences alone", async () => {
  expect(await notes("Rain. Mud. Mara Vey, of Coyle’s Landing, waited by the harbour--grey, and very good at it.")).toEqual([]);
});

it("knows where someone is speaking", () => {
  const spoken = (text: string) => speechIn(text).map(([from, to]) => text.slice(from, to));
  expect(spoken("“Go,” he said. “Now")).toEqual(["“Go,”", "“Now"]);
  expect(spoken("‘Don’t,’ said the ferryman’s wife. ‘Go.’")).toEqual(["‘Don’t,’", "‘Go.’"]);
  expect(spoken('"Go," he said.')).toEqual(['"Go,"']);
});
