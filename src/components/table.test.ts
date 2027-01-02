import { getSchema } from "@tiptap/core";
import { Node } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";
import { expect, it } from "vitest";
import { docToProse, parseProse, proseToDoc, sourceToDoc, type EditorDoc } from "../model/markdown";
import { plain } from "../model/find";
import { box } from "./box";
import { blockText, docBlocks } from "./editorText";
import { table } from "./table";
import { verse } from "./verse";

const TEXT = "Before.\n\n:::system\n\nLevel *up*\n\n| Stat | Value |\n| --- | ---: |\n| HP \\| MP |  |\n| *Luck* | 7 |\n\n:::\n\n|  |  |\n| --- | --- |\n| a | b |\n\nAfter.";

it("counts a table's cells as the chapter does, on the page and in Show Markdown", () => {
  const page = getSchema([StarterKit, verse, table, box]);
  const source = getSchema([StarterKit.configure({ bold: false, italic: false })]);
  for (const [schema, json] of [[page, proseToDoc(TEXT)], [source, sourceToDoc(TEXT)]] as const) {
    const doc = Node.fromJSON(schema, json);
    doc.check();
    const blocks = docBlocks(doc);
    expect(blocks.map((_, index) => blockText(doc, index, blocks)!.text)).toEqual(parseProse(TEXT).map(plain));
    const luck = blockText(doc, parseProse(TEXT).findIndex((block) => plain(block) === "Luck"), blocks)!;
    expect(doc.textBetween(luck.posAt(0), luck.posAt(4))).toBe("Luck");
  }
});

it("leaves out headings that are all empty, which are not saved", () => {
  const schema = getSchema([StarterKit, verse, table, box]);
  const cell = (type: string, text?: string) => ({ type, content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] });
  const json = { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("tableHeader"), cell("tableHeader")] }, { type: "tableRow", content: [cell("tableCell", "a"), cell("tableCell")] }] }] } as EditorDoc;
  expect(docBlocks(Node.fromJSON(schema, json))).toHaveLength(parseProse(docToProse(json)).length);
});
