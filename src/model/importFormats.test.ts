import { describe, expect, it } from "vitest";
import mammoth from "mammoth";
import { WORD_STYLES, blocksFromHtml, blocksFromMarkdown, blocksFromPlain, blocksFromRtf, decodeText, type Block } from "./blocks";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { splitBlocks } from "./importPlan";
import { docToProse, parseInlines, proseToDoc } from "./markdown";
import { readInlines } from "./importInlines";
import { importIntoProject, manuscriptOrder, parseProject } from "./project";
import { createSample } from "./sample";

const show = (blocks: Block[]) => blocks.map((block) => (block.type === "scene" ? "---" : block.type === "heading" ? `${"#".repeat(block.level)} ${block.text}` : block.markdown));
const md = (text: string) => show(blocksFromMarkdown(text));

describe("Markdown", () => {
  it("reads emphasis however it is written", () => {
    expect(md("_soft_ and __loud__, ***both***, snake_case_name, 5 * 3 * 2, a*b")).toEqual(["*soft* and **loud**, ***both***, snake_case_name, 5 \\* 3 \\* 2, a\\*b"]);
    // Spaces go outside the marks.
    expect(md("**bold *both* bold** and *a **b** c*")).toEqual(["**bold** ***both*** **bold** and *a* ***b*** *c*"]);
  });

  it("keeps the words of links and code, and drops pictures and comments", () => {
    expect(md('See [the *old* mill](http://x.y/a_(b) "t"), [[Mara|her]], `code`, [ref][1], [DERF] and ![map](m.png)here.<!-- gone -->\n\n[1]: http://x.y\n\n![only](a.png)')).toEqual(["See the *old* mill, her, code, ref, [DERF] and here."]);
    expect(md("A &amp; B&mdash;C &lt;b&gt; <em>soft</em> ~~gone~~ <grin> \\*typed\\* 1\\. \\\"x\\\"")).toEqual(['A & B—C <b> *soft* ~~gone~~ <grin> \\*typed\\* 1. "x"']);
  });

  it("splits lists, tables, quotations, poems and line breaks into paragraphs", () => {
    expect(md("- milk\n- bread\n  and jam\n* [x] tea\n1. one\n2. two\n\n| Name | Age |\n|---|--:|\n| Mara | 30 |\n| Jo \\| Joe | |\n\nAfter.")).toEqual(["- milk", "- bread and jam", "☑ tea", "1. one", "2. two", "| Name | Age |\n| --- | ---: |\n| Mara | 30 |\n| Jo \\| Joe |  |", "After."]);
    expect(md("> One long\n> quote here\n>\n> second\nlazy\n>> nested\n\nOut.")).toEqual(["> One long quote here", "> second lazy", "> nested", "Out."]);
    expect(md("| *Low tide*\n|   bell\n|\n| again")).toEqual(["| *Low tide*", "|   bell", "|", "| again"]);
    expect(md("12 Mill Road  \nLeeds\\\nEngland<br>Earth")).toEqual(["12 Mill Road", "Leeds", "England", "Earth"]);
    expect(md("It was\n1984. It was cold.")).toEqual(["It was 1984. It was cold."]);
  });

  it("knows titles, scene breaks and what sits at the top of a file", () => {
    expect(md("---\ntitle: X\ntags: [a]\n---\n\nThe Mill\n===\n\nShe ran.\n---\nHe *ran*.\n\n\\*\\*\\*\n\n_ _ _\n\nThe Ford\n---\n\n## Two {#two}\n\n# #\n")).toEqual(["# The Mill", "She ran.", "---", "He *ran*.", "---", "---", "## The Ford", "## Two", "# #"]);
    expect(md("---\n\nShe ran.\n\n---\n\nEnd.")).toEqual(["---", "She ran.", "---", "End."]);
  });

  it("does not take a table drawn with dashes for scene breaks", () => {
    expect(md("Before.\n\n  ------ -----\n  Name   Age\n  Mara   30\n  ------ -----\n\nAfter.")).toEqual(["Before.", "Name — Age", "Mara — 30", "After."]);
  });

  it("puts footnotes where they are mentioned", () => {
    expect(md("# A\n\nOne[^1] and two[^b].\n\n[^1]: First\n    goes on.\n[^b]: Second.\n\n# B\n\nEnd.")).toEqual(["# A", "One^[First goes on.] and two^[Second.].", "# B", "End."]);
  });

  it("takes each long line as a paragraph when there are no blank lines", () => {
    const long = "She walked on. ".repeat(10).trim();
    expect(md(`# A\n${long}\n"No."\n${long}`)).toEqual(["# A", long, '"No."', long]);
    expect(md(`${long}\nmore.\n\nNext.`)).toEqual([`${long} more.`, "Next."]);
  });

  it("brings back every chapter this app writes", () => {
    const pieces = ["a", " ", ",", "b c", "\\", "[x]", "(y)", "<i>", "&amp;", "|", ">", "#", "-", "1.", "“q”", "`", "~~", "!", "^", "[", "]"];
    let seed = 7;
    const random = (size: number) => (seed = (seed * 48271) % 2147483647) % size;
    for (let round = 0; round < 3000; round += 1) {
      const content = Array.from({ length: 1 + random(4) }, (_, at) => ({ type: "text", text: Array.from({ length: 1 + random(4) }, () => pieces[random(pieces.length)]).join(""), marks: [[], [{ type: "italic" }], [{ type: "bold" }]][(round + at * (1 + (round % 2))) % 3] }));
      const prose = docToProse({ type: "doc", content: [{ type: "paragraph", content }] });
      const typed = parseInlines(prose);
      // Its own files are read by its own rules, so only plain emphasis has to agree here.
      if (/[\\_[\]()<>&`~!|#]/.test(prose) || /\s\*|\*\s|^\s|\s$|\*{4}/.test(prose)) continue;
      expect([prose, readInlines(prose)]).toEqual([prose, typed]);
    }
  });
});

describe("Word", () => {
  it("leaves out no words: lists, tables, line breaks and footnotes", () => {
    expect(show(blocksFromHtml('<h1>A</h1><p>One<br />two&amp;lt;<sup><a href="#footnote-1" id="footnote-ref-1">[1]</a></sup></p><ul><li>milk<ol><li>x</li><li>y</li></ol></li><li><p>bread</p></li></ul><table><tr><td><p>Name</p></td><td><p>A</p><p>B</p></td></tr></table><h1>B</h1><p>End</p><ol><li id="footnote-1"><p> The note. <a href="#footnote-ref-1">↑</a></p></li></ol>'))).toEqual(["# A", "One", "two&lt;^[The note.]", "• milk", "1. x", "2. y", "• bread", "Name — A B", "# B", "End"]);
  });

  it("brings an exported book back with its quotations and poems", async () => {
    const { project } = createSample();
    const prose = "She *sang* **twice**.\n\n> A letter.\n\n| *Low tide,*\n\n|   *the bell*\n\n|\n\n| asks\n\n---\n\nHe left \\*here\\*.^[In *1911*, [see] p. 3.] Then on.^[Two.]";
    const book = bookFromProject(project, Object.fromEntries(project.chapters.map((chapter) => [chapter.id, prose])));
    const data = await buildDocx("T", book);
    const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(data) }, { styleMap: WORD_STYLES });
    const drafts = splitBlocks(blocksFromHtml(value), 1);
    expect(drafts.map((draft) => draft.markdown)).toEqual(project.chapters.map(() => prose));
  });
});

describe("RTF", () => {
  it("keeps styles, curly quotes, letters, tables and footnotes, and leaves out what isn't text", () => {
    const rtf = String.raw`{\rtf1\ansi\ansicpg1252\uc1{\fonttbl{\f0 Times;}}{\stylesheet{\s0 Normal;}{\s1\outlinelevel0 heading 1;}{\s5\i Quote;}}{\info{\title No}}{\header Page \par}
\pard\plain \s1 Chapter One\par
\pard\plain \ldblquote Don\'92t,\rdblquote  she said\emdash {\i softly} and \b twice\b0 \u8230\'85 caf\'e9 \u263cma *star* 1\~2 \{x\}{\v hidden}.{\super\chftn}{\footnote \pard\plain {\super\chftn} A note.}\par
\pard\plain \s5\i A letter.\par
\pard\plain {\listtext\'b7\tab}milk\line and more\par
\trowd\pard\intbl Name\cell Age\cell\row\pard See {\field{\*\fldinst HYPERLINK "http://x"}{\fldrslt the link}}.\par * * *\par}`;
    expect(show(blocksFromRtf(rtf))).toEqual(["# Chapter One", "“Don’t,” she said—*softly* and **twice**… café ćma \\*star\\* 1 2 {x}.^[A note.]", "> A letter.", "• milk", "and more", "Name — Age", "See the link.", "---"]);
  });
});

describe("text files", () => {
  it("tells wrapped lines from whole paragraphs", () => {
    const long = "She walked on. ".repeat(10).trim();
    expect(show(blocksFromPlain(`Chapter One\n${long}\n"No."\n${long}`))).toEqual(["# Chapter One", long, '"No."', long]);
    expect(show(blocksFromPlain("The river was cold and it ran on down to the\nmill. She left.\nHe stayed where he was, as he had always done,\nand waited."))).toEqual(["The river was cold and it ran on down to the mill. She left.", "He stayed where he was, as he had always done, and waited."]);
    expect(show(blocksFromPlain("  One _soft_ line\nwraps.\n  Two.\n\n| bar\n\n> quoted\n> on"))).toEqual(["One *soft* line wraps.", "Two.", "\\| bar", "> quoted on"]);
  });

  it("reads files from older programs", () => {
    expect(decodeText(new Uint8Array([0x93, 0x48, 0x69, 0x94]).buffer)).toBe("“Hi”");
    expect(decodeText(new Uint8Array([0xff, 0xfe, 0x48, 0, 0x69, 0]).buffer)).toBe("Hi");
    expect(decodeText(new TextEncoder().encode("“é”").buffer)).toBe("“é”");
  });
});

describe("parts", () => {
  it("become acts, and the words under a part's name open its first chapter", () => {
    const { project } = createSample();
    const drafts = splitBlocks(blocksFromMarkdown("# Part One\n\n## Mill\n\nA.\n\n# Part Two\n\n> An epigraph.\n\n## Ford\n\nB.\n\n## Weir\n\nC."), 2);
    const { project: next, texts } = importIntoProject(project, drafts, {}, true);
    expect(next.acts.map((act) => [act.title, act.chapterIds.length])).toEqual([["Part One", 1], ["Part Two", 2]]);
    expect(manuscriptOrder(next).map((id) => texts[id])).toEqual(["A.", "> An epigraph.\n\nB.", "C."]);
    expect(parseProject(JSON.stringify(next)).acts).toHaveLength(2);
    const typed = splitBlocks(blocksFromPlain("Part One\n\nChapter One\n\nA.\n\nPart Two\n\nChapter Two\n\nB."), 1);
    expect(typed.map((draft) => [draft.title, draft.act?.title])).toEqual([["Chapter One", "Part One"], ["Chapter Two", "Part Two"]]);
  });

  it("keeps smaller headings when a file comes in as one chapter", () => {
    expect(splitBlocks(blocksFromMarkdown("# Mill\n\nA.\n\n## Later\n\nB."), 0)[0].markdown).toBe("A.\n\nLater\n\nB.");
  });
});

it("a chapter opens in the editor as it was imported", () => {
  const prose = md("*a* [b](c) \\| d\n\n\\> e\n\n| f").join("\n\n");
  expect(docToProse(proseToDoc(prose))).toBe(prose);
});
