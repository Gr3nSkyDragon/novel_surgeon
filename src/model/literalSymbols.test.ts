import { describe, expect, it } from "vitest";
import { blocksFromHtml, blocksFromMarkdown } from "./blocks";
import { replaceEdits } from "./find";
import { docToProse, parseInlines, parseProse, plainText, proseToDoc, wordCount, type EditorDoc } from "./markdown";

const typed = (...lines: string[]): EditorDoc => ({ type: "doc", content: lines.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) });

describe("symbols the writer typed", () => {
  it("come back exactly as typed", () => {
    const page = typed("*word* and **word**", "5*3*2", "***", "---", "#", "* * *", "•••", "> not a quote", "f***", "a \\ b \\* c \\", "\\*", "C:\\notes\\-old", "~ * ~");
    expect(proseToDoc(docToProse(page))).toEqual(page);
    expect(docToProse(proseToDoc(docToProse(page)))).toBe(docToProse(page));
  });

  it("are saved without backslashes where none are needed", () => {
    expect(docToProse(typed("f***", "5 * 3", "C:\\notes"))).toBe("f***\n\n5 * 3\n\nC:\\notes");
    expect(docToProse(typed("*word*"))).toBe("\\*word\\*");
  });

  it("stay apart from real formatting", () => {
    const page: EditorDoc = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "A " }, { type: "text", text: "5*3", marks: [{ type: "italic" }] }, { type: "text", text: "* and " }, { type: "text", text: "*", marks: [{ type: "bold" }] }] }, { type: "horizontalRule" }],
    };
    expect(proseToDoc(docToProse(page))).toEqual(page);
  });

  it("leave Markdown without backslashes as it was", () => {
    const prose = "She *never* **once** ***looked***.\n\n> Quoted\n\n---\n\nC:\\dir and 5 * 3.";
    expect(parseInlines("She *never*.")).toEqual([{ text: "She " }, { text: "never", italic: true }, { text: "." }]);
    expect(parseProse(prose).map((block) => block.type)).toEqual(["paragraph", "quote", "scene", "paragraph"]);
    expect(docToProse(proseToDoc(prose))).toBe(prose);
  });

  it("are found again in the Markdown", () => {
    const { text, sourceAt } = plainText("a \\*b\\* *c*");
    expect(text).toBe("a *b* c");
    expect("a \\*b\\* *c*".slice(sourceAt(3), sourceAt(3) + 1)).toBe("b");
    expect(wordCount("\\*\\*\\* one \\* two")).toBe(4);
  });

  it("survive a replacement and a Word import", () => {
    const [edit] = replaceEdits("the word", [{ chapterId: "a", block: 0, at: 4, length: 4 }], () => "*star*");
    expect(JSON.stringify(edit)).toContain("\\\\*star\\\\*");
    expect(blocksFromHtml("<p>a *b* <em>c</em></p><p>***</p>")).toEqual([{ type: "paragraph", markdown: "a \\*b\\* *c*" }, { type: "scene" }]);
  });
});

describe("bold and italic brought in from Word", () => {
  it("leaves no asterisks in a chapter title Word made bold", () => {
    expect(blocksFromHtml("<h1><strong>Chapter One</strong></h1><p>She said <strong>no</strong>.</p>")).toEqual([
      { type: "heading", level: 1, text: "Chapter One" },
      { type: "paragraph", markdown: "She said **no**." },
    ]);
    expect(blocksFromMarkdown("# **Chapter One**\n\nText")[0]).toEqual({ type: "heading", level: 1, text: "Chapter One" });
  });

  it("drops empty runs and keeps spaces outside the marks", () => {
    expect(blocksFromHtml("<p>He was <strong>very</strong><strong> </strong>tired.</p><p><strong></strong>Empty</p><p>Text <em>soft </em>here.</p>")).toEqual([
      { type: "paragraph", markdown: "He was **very** tired." },
      { type: "paragraph", markdown: "Empty" },
      { type: "paragraph", markdown: "Text *soft* here." },
    ]);
  });

  it("follows bold inside italic", () => {
    const [block] = blocksFromHtml("<p><em>a <strong>b</strong></em> c</p>");
    expect(block.type === "paragraph" && parseInlines(block.markdown)).toEqual([
      { text: "a", italic: true },
      { text: " " },
      { text: "b", bold: true, italic: true },
      { text: " c" },
    ]);
  });
});
