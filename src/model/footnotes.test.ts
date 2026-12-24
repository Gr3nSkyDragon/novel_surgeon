import { describe, expect, it } from "vitest";
import mammoth from "mammoth";
import { bookFromProject } from "./book";
import { blocksFromFile, blocksFromHtml } from "./blocks";
import { compareProse } from "./compare";
import { buildDocx } from "./exportDocx";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { pinNotes } from "./footnotes";
import { NOTE_MARK, docToProse, notesIn, parseInlines, parseProse, plainText, proseToDoc, serializeProse, withoutNotes, wordCount } from "./markdown";
import { cutPassage, returnPassage } from "./passages";
import { createSample } from "./sample";
import { chapterForPosting } from "./serial";
import { chapterLines } from "../voice/lines";

const again = (prose: string) => serializeProse(parseProse(prose));

describe("footnotes in a chapter", () => {
  it("reads them where they stand, brackets and all", () => {
    expect(parseInlines("The bell^[Cast in *1911* [sic].] rang.")).toEqual([{ text: "The bell" }, { text: NOTE_MARK, note: "Cast in *1911* [sic]." }, { text: " rang." }]);
    expect(parseInlines("*a^[n]b* c")).toEqual([{ text: "a", italic: true }, { text: NOTE_MARK, note: "n" }, { text: "b", italic: true }, { text: " c" }]);
    expect(notesIn("One^[a].\n\n---\n\n> Two^[b].\n\n| three^[c]")).toEqual(["a", "b", "c"]);
  });

  it("comes back as it was written, through the editor too", () => {
    for (const prose of ["The bell^[Cast in *1911* [sic].] rang.", "*a*^[n]*b* c", "**x**^[one]^[two] y", "Typed \\^[not a note] here", "^[only]", "a^[lone \\[ bracket]", "2^nd^ and [x] and x^2"]) {
      expect(again(prose)).toBe(prose);
      expect(docToProse(proseToDoc(prose))).toBe(prose);
    }
    // Whatever is typed into a note is kept, matched or not.
    for (const note of ["a ] b", "a [ b", "ends \\", "[x] ] y", "\\]"]) {
      const saved = serializeProse([{ type: "paragraph", inlines: [{ text: "x" }, { text: NOTE_MARK, note }, { text: " y" }] }]);
      expect(parseProse(saved)[0]).toMatchObject({ inlines: [{ text: "x" }, {}, { text: " y" }] });
      expect(parseProse(again(saved))).toEqual(parseProse(saved));
    }
    // A caret and bracket the writer typed is not a note.
    expect(notesIn(docToProse({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x^[y] z" }] }] }))).toEqual([]);
  });

  it("is not counted, read aloud or taken for the story", () => {
    const prose = "The bell^[Cast long ago.] rang. “No.^[Really.]”";
    expect(wordCount(prose)).toBe(4);
    expect(withoutNotes(prose)).toBe("The bell rang. “No.”");
    expect(chapterLines("", prose).map((line) => line.text).join(" ")).not.toMatch(/Cast|Really|\u2060/);
  });

  it("finds its way from the page to Markdown and back", () => {
    const source = "ab^[note]cd";
    const { text, sourceAt } = plainText(source);
    expect(text).toBe(`ab${NOTE_MARK}cd`);
    expect([2, 3, 4].map(sourceAt)).toEqual([2, 9, 10]);
  });

  it("stays with its words when they are cut and put back, and shows in a comparison", () => {
    const prose = "She heard the bell^[Cast in 1911.] and left.";
    const cut = cutPassage(prose, "c", "One", { block: 0, at: 10 }, { block: 0, at: 19 })!;
    expect(cut.passage.text).toContain("^[Cast in 1911.]");
    expect(cut.prose).not.toContain("^[");
    expect(returnPassage(cut.prose, cut.passage).prose).toBe(prose);
    const { rows } = compareProse("Bell^[one] rang.", "Bell^[two] rang.");
    expect(rows[0].pieces.filter((piece) => piece.op !== "same").map((piece) => [piece.op, piece.note])).toEqual([["gone", "one"], ["new", "two"]]);
  });
});

describe("footnotes in and out of files", () => {
  const { project } = createSample();
  const first = project.chapters[0].id;
  const texts = { [first]: "The bell^[Cast in *1911*.] rang.\n\nTwice^[See [a] map.]." };

  it("are Word's own footnotes, and come back from them", async () => {
    const data = await buildDocx("T", bookFromProject(project, texts));
    const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(data) });
    const text = blocksFromHtml(value).map((block) => (block.type === "paragraph" ? block.markdown : "")).join("\n\n");
    expect(text).toContain(texts[first]);
  });

  it("are listed under the chapter in Markdown, and come back", async () => {
    const markdown = buildMarkdown(project, texts);
    expect(markdown).toContain("The bell[^1] rang.\n\nTwice[^2].\n\n[^1]: Cast in *1911*.\n\n[^2]: See [a] map.");
    const blocks = await blocksFromFile("a.md", new TextEncoder().encode(markdown).buffer as ArrayBuffer);
    expect(blocks.map((block) => (block.type === "paragraph" ? block.markdown : "")).join("\n\n")).toContain(texts[first]);
  });

  it("are listed at the end of the chapter in print and in a post", () => {
    const html = buildPrintHtml("T", bookFromProject(project, texts), "trade");
    expect(html).toContain('bell<sup class="note-ref">1</sup> rang');
    expect(html).toContain('<p class="footnote first"><span class="note-number">1</span> Cast in <em>1911</em>.</p>');
    const post = chapterForPosting({ title: "One" }, texts[first]);
    expect(post.text).toContain("The bell[1] rang.\n\nTwice[2].\n\n[1] Cast in 1911.\n\n[2] See [a] map.");
    expect(post.html).toContain("bell<sup>1</sup> rang");
  });

  it("can be pinned notes instead", () => {
    const { prose, pins } = pinNotes("c", "The bell^[Cast in *1911*.] rang. It was old.\n\n^[Alone.]\n\nTwice^[See map.].");
    expect(prose).toBe("The bell rang. It was old.\n\nTwice.");
    expect(pins.map(({ text, pin }) => [text, pin.block, pin.quote])).toEqual([["Cast in 1911.", 0, "The bell rang."], ["Alone.", 0, "It was old."], ["See map.", 1, "Twice."]]);
  });
});
