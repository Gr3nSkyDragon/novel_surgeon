import { expect, it } from "vitest";
import { blocksFromMarkdown } from "./blocks";
import { replaceEdits } from "./find";
import { applyEdits } from "./words";
import { blockSpans, docToProse, docToSource, lineBlocks, parseProse, proseToDoc, readSource, serializeProse, sourceToDoc, wordCount } from "./markdown";
import { cutPassage, returnPassage } from "./passages";

const poem = "She sang.\n\n| *Low tide,*\n\n|   *and the bell*\n\n|\n\n| *asks again.*\n\nHe left.";

it("keeps lines, stanzas and indents, through the page and back", () => {
  const blocks = parseProse(poem);
  expect(blocks.map((block) => block.type)).toEqual(["paragraph", "verse", "verse", "verse", "paragraph"]);
  expect(blocks.map((block) => block.type === "verse" && !!block.stanza)).toEqual([false, false, false, true, false]);
  expect(blocks[2]).toMatchObject({ inlines: [{ text: "  " }, { text: "and the bell", italic: true }] });
  expect(serializeProse(blocks)).toBe(poem);
  const doc = proseToDoc(poem);
  expect(doc.content.map((node) => [node.type, node.content?.length])).toEqual([["paragraph", 1], ["verse", 2], ["verse", 1], ["paragraph", 1]]);
  expect(docToProse(doc)).toBe(poem);
  expect(wordCount(poem)).toBe(11);
});

it("reads poems written close together, as other apps save them", () => {
  expect(serializeProse(parseProse("| One\n| two\n|\n| three"))).toBe("| One\n\n| two\n\n|\n\n| three");
});

it("shows the same Markdown in Show Markdown, stanzas included", () => {
  const source = sourceToDoc(poem);
  expect(docToSource(source)).toBe(poem);
  expect(docToProse(readSource(source))).toBe(poem);
});

it("counts blocks alike everywhere", () => {
  expect(blockSpans(poem).map(({ from, to }) => poem.slice(from, to))).toEqual(["She sang.", "| *Low tide,*", "|   *and the bell*", "| *asks again.*", "He left."]);
  const lines = lineBlocks(poem);
  expect(lines.filter(Boolean).map((line) => line!.block)).toEqual([0, 1, 2, 3, 4]);
  expect(lines[2]!.offset).toBe(-2);
});

it("leaves a paragraph that only starts with a bar as prose", () => {
  const doc = { type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text: "| not verse" }] }] };
  expect(docToProse(doc)).toBe("\\| not verse");
  expect(proseToDoc(docToProse(doc))).toEqual(doc);
});

it("stays poetry when words are replaced, cut out and put back, or imported", () => {
  const edited = applyEdits(poem, replaceEdits(poem, [{ chapterId: "a", block: 3, at: 0, length: 4 } as never], () => "calls")).text;
  expect(edited).toBe(poem.replace("asks", "calls"));
  const cut = cutPassage(poem, "a", "A", { block: 3, at: 0 }, { block: 3, at: 4 })!;
  expect(cut.prose).toContain("|\n\n| *again.*");
  expect(returnPassage(cut.prose, cut.passage).prose).toBe(poem.replace("*asks again.*", "*asks* *again.*"));
  expect(blocksFromMarkdown("| One\n| two").map((block) => block.type === "paragraph" && block.markdown)).toEqual(["| One", "| two"]);
});
