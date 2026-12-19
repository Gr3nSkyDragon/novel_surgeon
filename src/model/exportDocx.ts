import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import type { BookChapter } from "./book";
import type { Inline } from "./markdown";

export async function buildDocx(title: string, chapters: BookChapter[]): Promise<Uint8Array> {
  const children: Paragraph[] = [];
  for (const chapter of chapters) {
    children.push(
      new Paragraph({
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
