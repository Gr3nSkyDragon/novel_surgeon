import { describe, expect, it } from "vitest";
import { blockSpans, docToProse, docToSource, lineBlocks, parseProse, proseToDoc, readSource, serializeProse, sourceToDoc, wordCount, isCell, type ProseBlock } from "./markdown";

const words = (block: ProseBlock) => (block.type === "scene" ? "" : block.inlines.map(({ text }) => text).join(""));
const TABLE = "| Stat | Value |\n| --- | ---: |\n| *Strength* | 14 |\n| Luck |  |";
const BARE = "|  |  |\n| --- | --- |\n| HP | 120 |\n| MP | 30 |";
const samples: Record<string, string> = {
  plain: `Before.\n\n${TABLE}\n\nAfter.`,
  bare: BARE,
  boxed: `:::system\n\nLevel up!\n\n${TABLE}\n\nChoose a skill.\n\n:::`,
  "only a table in a box": `:::system\n\n${BARE}\n\n:::\n\n:::system\n\n${TABLE}\n\n:::`,
  "two tables": `${TABLE}\n\n${BARE}\n\n${TABLE}`,
  "beside a poem": `| A line of verse\n\n${TABLE}\n\n| Another line`,
  "symbols in cells": "| # | --- |\n| :---: | --- |\n| a \\| b | > 5 |\n| ^[A note \\[here\\] | there] | C:\\\\\\| |",
};

describe("tables", () => {
  for (const [name, text] of Object.entries(samples)) {
    it(`comes back as written: ${name}`, () => {
      expect(serializeProse(parseProse(text))).toBe(text);
      expect(docToProse(proseToDoc(text))).toBe(text);
      expect(docToSource(sourceToDoc(text))).toBe(text);
      expect(docToProse(readSource(sourceToDoc(text)))).toBe(text);
      // Each block's place in the Markdown, and each line's first block.
      const blocks = parseProse(text);
      const spans = blockSpans(text);
      expect(spans).toHaveLength(blocks.length);
      spans.forEach(({ from, to, cell }, at) => {
        expect(!!cell).toBe(isCell(blocks[at]));
        if (cell) expect(words(parseProse(`| x |\n| --- |\n| ${text.slice(from, to)} |`)[1])).toBe(words(blocks[at]));
      });
      const lines = text.split("\n");
      lineBlocks(text).forEach((place, at) => place?.cells?.forEach(({ from, to }, index) => expect(words(blocks[place.block + index]).length > 0).toBe(lines[at].slice(from, to).length > 0)));
      const last = lineBlocks(text).filter(Boolean).at(-1)!;
      expect(last.block + (last.cells?.length ?? 1)).toBe(blocks.length);
    });
  }

  it("reads its cells", () => {
    const cells = parseProse(TABLE);
    expect(cells.map(words)).toEqual(["Stat", "Value", "Strength", "14", "Luck", ""]);
    expect(cells[0]).toMatchObject({ table: true, row: true, head: true });
    expect(cells[3]).toMatchObject({ align: "right" });
    expect(parseProse("| # |\n| --- |\n| a \\| b |").map(words)).toEqual(["#", "a | b"]);
    expect(wordCount(TABLE)).toBe(5);
  });

  it("keeps poetry as it was", () => {
    expect(parseProse("| one |\n\n| two |").map(({ type }) => type)).toEqual(["verse", "verse"]);
    expect(parseProse(":::text\n\n| a |\n| --- |\n\n:::").map(({ type }) => type)).toEqual(["text", "text"]);
  });

  it("fills up rows that are short, and drops what is too long", () => {
    expect(serializeProse(parseProse("| a | b |\n|---|---|\n| 1 |\n| 1 | 2 | 3 |"))).toBe("| a | b |\n| --- | --- |\n| 1 |  |\n| 1 | 2 |");
    const cells = parseProse(TABLE);
expect(serializeProse(cells.slice(1))).toBe("| Value |  |\n| --- | ---: |\n| *Strength* | 14 |\n| Luck |  |");
  });
});
