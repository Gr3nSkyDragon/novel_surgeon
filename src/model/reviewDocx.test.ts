import { CommentRangeEnd, CommentRangeStart, CommentReference, DeletedTextRun, Document, HeadingLevel, InsertedTextRun, Packer, Paragraph, TextRun } from "docx";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { parseProse, serializeProse } from "./markdown";
import { mergeProse } from "./mergeText";
import { parseProject } from "./project";
import { applyReview, readReview, withReview } from "./reviewDocx";
import { chapterMarks, takeBack } from "./revisions";

const project = parseProject(JSON.stringify({ version: 1, title: "Tides", chapters: [{ id: "c-1", title: "One" }, { id: "c-2", title: "Two" }], acts: [{ id: "a-1", title: "Act One", chapterIds: ["c-1", "c-2"] }] }));
const texts = { "c-1": "The harbor was quiet.\n\nMara waited by the *old* boat.\n\n---\n\nNight fell.", "c-2": "> A letter came.\n\nShe read it twice." };
const day = { date: "2026-01-02T00:00:00Z" };
const buffer = async (doc: Document) => (await Packer.toArrayBuffer(doc)) as ArrayBuffer;
const merge = (base: string, mine: string, theirs: string) => {
  const { blocks, clashes } = mergeProse(parseProse(base), parseProse(mine), parseProse(theirs));
  return { text: serializeProse(blocks), clashes: clashes.length };
};

describe("putting two people's changes together", () => {
  it("takes what only one of them changed, in one paragraph too", () => {
    expect(merge("The red boat sailed at dawn.\n\nTwo.\n\nThree.", "The blue boat sailed at dawn.\n\nTwo.\n\nThree.\n\nFour.", "The red boat sailed at noon.\n\nThree.")).toEqual({ text: "The blue boat sailed at noon.\n\nThree.\n\nFour.", clashes: 0 });
  });
  it("keeps mine where both changed the same words", () => {
    expect(merge("The red boat sailed.", "The blue boat sailed.", "The green boat sailed.")).toEqual({ text: "The blue boat sailed.", clashes: 1 });
    expect(merge("One.\n\nThe red boat sailed.", "One.\n\nThe blue boat sailed.", "One.")).toEqual({ text: "One.\n\nThe blue boat sailed.", clashes: 1 });
  });
  it("does not add the same thing twice", () => {
    expect(merge("One.\n\nTwo.", "One.\n\nNew here.\n\nTwo.", "One.\n\nNew here.\n\nTwo.")).toEqual({ text: "One.\n\nNew here.\n\nTwo.", clashes: 0 });
  });
});

describe("a review from Word", () => {
  it("comes back unchanged when nothing was done to it", async () => {
    const bytes = await buildDocx("Tides", bookFromProject(project, texts), { review: true });
    const zip = await JSZip.loadAsync(bytes);
    expect(await zip.file("word/settings.xml")!.async("string")).toContain("trackRevisions");
    const review = await readReview(bytes.buffer as ArrayBuffer);
    expect(review.parts.map((part) => part.mark)).toEqual(["ch_c_1", "ch_c_2"]);
    expect(applyReview(project, texts, review)).toMatchObject({ texts: {}, notes: [], lost: [] });
    // Typed over with tracking off: the words it was sent with tell.
    const edited = (await zip.file("word/document.xml")!.async("string")).replace("Night fell.", "Night fell fast.");
    zip.file("word/document.xml", edited);
    const untracked = await readReview(await zip.generateAsync({ type: "arraybuffer" }));
    expect(applyReview(project, texts, untracked, texts).texts).toEqual({ "c-1": texts["c-1"].replace("fell", "fell fast") });
  });

  it("merges tracked changes with later work and pins the comments", async () => {
    const doc = new Document({
      comments: { children: [{ id: 0, author: "Priya", date: new Date(), children: [new Paragraph("Which boat?")] }] },
      sections: [{ children: [
        new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("One")] }),
        new Paragraph({ children: [new TextRun("The harbor was "), new DeletedTextRun({ text: "quiet", id: 1, author: "Priya", ...day }), new InsertedTextRun({ text: "silent", id: 2, author: "Priya", ...day }), new TextRun(".")] }),
        new Paragraph({ children: [new TextRun("Mara waited by the "), new CommentRangeStart(0), new TextRun({ text: "old", italics: true }), new TextRun(" boat"), new CommentRangeEnd(0), new TextRun({ children: [new CommentReference(0)] }), new TextRun(".")] }),
        new Paragraph("* * *"),
        new Paragraph("Night fell."),
        new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Nowhere")] }),
        new Paragraph({ children: [new InsertedTextRun({ text: "Hm.", id: 3, author: "Priya", ...day })] }),
      ] }],
    });
    const review = await readReview(await buffer(doc));
    expect(review.authors).toEqual(["Priya"]);
    const now = { ...texts, "c-1": `A new first line.\n\n${texts["c-1"]}` };
    const result = applyReview(project, now, review);
    expect(result.texts).toEqual({ "c-1": now["c-1"].replace("quiet", "silent") });
    expect(result.notes).toEqual([{ text: "Priya: Which boat?", pin: { chapterId: "c-1", block: 2, at: 19, length: 8, quote: "old boat" } }]);
    expect(result.lost).toEqual(["Nowhere"]);
    const next = withReview(project, now, result.texts, result, "Priya’s review");
    const after = { ...now, ...result.texts };
    const marks = chapterMarks(next, after, "c-1");
    expect(marks.map((mark) => mark.came)).toEqual(["silent"]);
    expect(takeBack(next, "c-1", after["c-1"], marks).text).toBe(now["c-1"]);
    expect(next.revision?.active).toBeUndefined();
  });

  it("joins and splits paragraphs the way the reviewer did", async () => {
    const mark = (kind: string) => `<w:pPr><w:rPr><w:${kind} w:id="9" w:author="Lee"/></w:rPr></w:pPr>`;
    const line = (text: string, look = "") => `<w:p>${look}<w:r><w:t>${text}</w:t></w:r></w:p>`;
    const zip = new JSZip();
    zip.file("word/document.xml", `<w:document><w:body>${line("She ran. ", mark("del"))}${line("She fell.")}${line("One more. ", mark("ins"))}${line("And then.")}</w:body></w:document>`);
    const { parts } = await readReview(await zip.generateAsync({ type: "arraybuffer" }));
    expect(serializeProse(parts[0].before)).toBe("She ran.\n\nShe fell.\n\nOne more. And then.");
    expect(serializeProse(parts[0].after)).toBe("She ran. She fell.\n\nOne more.\n\nAnd then.");
  });
});
