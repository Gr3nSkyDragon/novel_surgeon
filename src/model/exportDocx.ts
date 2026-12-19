import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type { BookChapter } from "./book";
import type { BookPage } from "./frontPages";
import type { Inline } from "./markdown";

export async function buildDocx(title: string, chapters: BookChapter[], front: BookPage[] = []): Promise<Uint8Array> {
  const children: Paragraph[] = [];
  front.forEach((page, pageIndex) => {
    const dedication = page.id === "dedication";
    page.paragraphs.forEach((text, index) => {
      children.push(
        new Paragraph({
          pageBreakBefore: pageIndex > 0 && index === 0,
          alignment: dedication ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: dedication && index === 0 ? 2880 : 0, after: 200 },
          children: text.split("\n").map((line, at) => new TextRun({ text: line, break: at ? 1 : 0, italics: dedication, size: dedication ? undefined : 18 })),
        }),
      );
    });
  });
  for (const [chapterIndex, chapter] of chapters.entries()) {
    children.push(
      new Paragraph({
        pageBreakBefore: front.length > 0 && chapterIndex === 0,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 360, after: 240 },
        children: [new TextRun(chapter.title)],
      }),
    );
    for (const block of chapter.blocks) {
      if (block.type === "scene") {
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 200, after: 200 },
            children: [new TextRun("* * *")],
          }),
        );
        continue;
      }
      children.push(
        new Paragraph({
          indent: block.type === "quote" ? { left: 720 } : { firstLine: 720 },
          spacing: { after: 120 },
          children: runsFrom(block.inlines, block.type === "quote"),
        }),
      );
    }
  }
  const document = new Document({
    title,
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(document));
}

function runsFrom(inlines: Inline[], quote: boolean): TextRun[] {
  if (inlines.length === 0) return [new TextRun("")];
  return inlines.map(
    (inline) =>
      new TextRun({
        text: inline.text,
        bold: inline.bold,
        italics: inline.italic || quote,
      }),
  );
}
