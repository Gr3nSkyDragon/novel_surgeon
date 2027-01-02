import JSZip from "jszip";
import mammoth from "mammoth";
import { expect, it } from "vitest";
import { WORD_STYLES, blocksFromHtml } from "./blocks";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { settled } from "./clashes";
import { blocksToMarkdown } from "./importPlan";
import { cutPassage, returnPassage } from "./passages";
import { bookMatches, replaceEdits } from "./find";
import { parseProject } from "./project";
import { applyReview, readReview } from "./reviewDocx";
import { applyEdits } from "./words";
import { parseProse } from "./markdown";

const WIDE = "| Ferry | Leaves | Fare |\n| --- | :---: | ---: |\n| *Maiden* | Six | 4p |\n| Coyle^[A note.] |  | 2p |";
const SHEET = "|  |  |\n| --- | --- |\n| Strength | 14 |\n| Luck | 3 |";
const TEXT = `Before the table.\n\n${WIDE}\n\nAfter it.\n\n:::system\n\nLevel up!\n\n${SHEET}\n\nChoose a skill.\n\n:::`;

const made = (text: string) => {
  const id = "c-1";
  const project = parseProject(JSON.stringify({ version: 1, title: "Book", chapters: [{ id, title: "One" }], acts: [{ id: "a-1", title: "", chapterIds: [id] }] }));
  const texts = { [id]: text };
  return { project, id, texts, book: bookFromProject(project, texts) };
};
const fileIn = async (data: Uint8Array, name: string) => (await JSZip.loadAsync(data)).file(name)!.async("string");

it("is a real table in an ebook, which stacks where the screen is narrow", async () => {
  const { book } = made(TEXT);
  const epub = await buildEpub("Book", book);
  const page = await fileIn(epub, "OEBPS/chapter-001.xhtml");
  expect(page).toContain('<table class="wide"><thead><tr><th scope="col">Ferry</th><th scope="col" class="center">Leaves</th>');
  expect(page).toContain('<td data-label="Ferry"><em>Maiden</em></td>');
  expect(page).toContain('href="#note-1"');
  // Two columns fit any screen.
  expect(page).toMatch(/<blockquote class="system"><p>Level up!<\/p>\n<table><tbody><tr><td>Strength<\/td>[\s\S]*<\/table>\n<p>Choose a skill\.<\/p><\/blockquote>/);
  expect(await fileIn(epub, "OEBPS/style.css")).toContain("content: attr(data-label)");
});

it("is in print and in the Markdown file", () => {
  const { project, texts, book } = made(TEXT);
  const print = buildPrintHtml("Book", book, "trade");
  expect(print).toContain('<div class="table"><table class="wide">');
  expect(print).toContain('<div class="table box box-system"><table>');
  expect(buildMarkdown(project, texts)).toContain("| Coyle[^1] |  | 2p |");
});

it("comes back from Word as it was sent, and with what a reader changed", async () => {
  const { project, id, texts, book } = made(TEXT);
  const file = await buildDocx("Book", book, { review: true });
  expect(await fileIn(file, "word/document.xml")).toContain("<w:tblHeader/>");
  const review = await readReview(file.buffer as ArrayBuffer);
  expect(applyReview(project, texts, review, texts).texts).toEqual({});
  expect(applyReview(project, texts, review).texts).toEqual({});
  const zip = await JSZip.loadAsync(file);
  const xml = (await zip.file("word/document.xml")!.async("string")).replace(/<w:r>(?:(?!<w:r>)[^])*?<w:t[^>]*>14<\/w:t><\/w:r>/, '<w:del w:id="90" w:author="Ann"><w:r><w:delText>14</w:delText></w:r></w:del><w:ins w:id="91" w:author="Ann"><w:r><w:t>15</w:t></w:r></w:ins>');
  zip.file("word/document.xml", xml);
  const changed = await readReview(await zip.generateAsync({ type: "arraybuffer" }));
  expect(applyReview(project, texts, changed, texts).texts).toEqual({ [id]: TEXT.replace("14", "15") });
  // And as a file to import.
  const back = blocksToMarkdown(blocksFromHtml((await mammoth.convertToHtml({ buffer: Buffer.from(file) }, { styleMap: WORD_STYLES })).value).filter(({ type }) => type === "paragraph"));
  expect(back).toContain(SHEET);
  expect(back).toContain(":::system\n\nLevel up!");
  expect(back.match(/:::system/g)).toHaveLength(1);
});

it("only takes an HTML table for one when it has rows and columns", () => {
  expect(blocksFromHtml("<table><tr><td>a</td><td>b</td></tr></table>")).toEqual([{ type: "paragraph", markdown: "a — b" }]);
  expect(blocksFromHtml("<table><tr><td>a|</td><td>b</td></tr><tr><td></td><td>c</td></tr></table>")).toEqual([{ type: "paragraph", markdown: "|  |  |\n| --- | --- |\n| a\\| | b |\n|  | c |" }]);
});

it("keeps its shape when words are replaced, cut, put back, or settled", () => {
  const replaced = replaceEdits(WIDE, bookMatches(["a"], { a: WIDE }, /Six|4p/g), (found) => (found === "Six" ? "" : "5|p"));
  expect(applyEdits(WIDE, replaced).text).toBe(WIDE.replace("Six", "").replace("4p", "5\\|p"));
  const at = parseProse(TEXT).findIndex((block) => block.type === "cell" && block.inlines[0]?.text === "Six");
  const one = cutPassage(TEXT, "a", "One", { block: at, at: 0 }, { block: at, at: 3 })!;
  expect(one.passage.text).toBe("Six");
  expect(one.prose).toBe(TEXT.replace("| Six |", "|  |"));
  expect(returnPassage(one.prose, one.passage).prose).toBe(TEXT);
  // More than a cell takes the whole table.
  const all = cutPassage(TEXT, "a", "One", { block: at, at: 0 }, { block: at + 1, at: 1 })!;
  expect(all.passage.text).toBe(WIDE);
  expect(returnPassage(all.prose, all.passage).prose).toBe(TEXT);
  expect(settled(WIDE, { id: "x", chapterId: "a", block: 4, mine: "Six", theirs: "Seven \\| eight" }, "theirs")).toBe(WIDE.replace("Six", "Seven \\| eight"));
});
