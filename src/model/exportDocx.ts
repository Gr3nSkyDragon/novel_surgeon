import {
  AlignmentType,
  Document,
  DropCapType,
  ExternalHyperlink,
  FrameAnchorType,
  FrameWrap,
  HeadingLevel,
  ImageRun,
  LineRuleType,
  Packer,
  Paragraph,
  TextRun,
  type ParagraphChild,
} from "docx";
import type { BookChapter } from "./book";
import { INK, printLeading } from "./exportPrint";
import type { BookPage } from "./frontPages";
import type { Inline } from "./markdown";
import { artPng, sceneText, type Art, type BookArt } from "./ornaments";
import { dropLetter, dropSpace, fontById, initialOf, type PageStyle } from "./pageStyle";

export type DocxDesign = {
  page: PageStyle;
  accent: string;
  art: BookArt;
  /** The drop cap's font file, if its face is one of ours. */
  dropFont?: Uint8Array;
  /** Draws an ornament as a PNG. Tests run without a browser and pass their own. */
  draw?: (art: Art) => Promise<Uint8Array>;
};

export type DocxOptions = {
  front?: BookPage[];
  back?: BookPage[];
  /** Set the file like the finished book. Without it, the file is a plain manuscript for editors and agents. */
  design?: DocxDesign;
};

/** Body text size of a designed book, in points, and the height of an ordinary serif's capitals at that size. */
const POINTS = 11;
const CAPITAL = 0.68 * POINTS;

export async function buildDocx(title: string, chapters: BookChapter[], { front = [], back = [], design }: DocxOptions = {}): Promise<Uint8Array> {
  const children: Paragraph[] = [];
  front.forEach((page, pageIndex) => {
    const dedication = page.id === "dedication";
    page.paragraphs.forEach((text, index) => {
      children.push(
        new Paragraph({
          pageBreakBefore: pageIndex > 0 && index === 0,
          alignment: dedication ? AlignmentType.CENTER : AlignmentType.LEFT,
          spacing: { before: dedication && index === 0 ? 2880 : 0, after: 200 },
          children: lines(text, { italics: dedication, size: dedication ? undefined : 18 }),
        }),
      );
    });
  });
  const book = design ? await designed(design) : null;
  for (const [index, chapter] of chapters.entries()) {
    const afterFront = front.length > 0 && index === 0;
    children.push(...(book ? book.chapter(chapter, afterFront || index > 0) : manuscriptChapter(chapter, afterFront)));
  }
  for (const page of back) children.push(...backPage(page, !!book));
  const document = new Document({
    title,
    ...(book?.document ?? {}),
    sections: [{ children }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(document));
}

function manuscriptChapter(chapter: BookChapter, newPage: boolean): Paragraph[] {
  return [
    new Paragraph({
      pageBreakBefore: newPage,
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 360, after: 240 },
      children: [new TextRun(chapter.title)],
    }),
    ...chapter.blocks.map((block) =>
      block.type === "scene"
        ? new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 200 }, children: [new TextRun("* * *")] })
        : new Paragraph({
            indent: block.type === "quote" ? { left: 720 } : { firstLine: 720 },
            spacing: { after: 120 },
            children: runsFrom(block.inlines, block.type === "quote"),
          }),
    ),
  ];
}

function backPage(page: BookPage, centerHeading: boolean): Paragraph[] {
  const alignment = page.id === "about" ? AlignmentType.LEFT : AlignmentType.CENTER;
  const body: ParagraphChild[][] = page.paragraphs.map((text) => lines(text, { italics: page.id === "works" }));
  if (page.link) body.push([new ExternalHyperlink({ link: page.link.href, children: [new TextRun({ text: page.link.label, style: "Hyperlink" })] })]);
  const out = body.map((children, at) => new Paragraph({ pageBreakBefore: at === 0 && !page.heading, alignment, spacing: { after: 160 }, children }));
  if (!page.heading) return out;
  const heading = new Paragraph({
    pageBreakBefore: true,
    heading: HeadingLevel.HEADING_1,
    alignment: centerHeading ? AlignmentType.CENTER : AlignmentType.LEFT,
    spacing: { before: 360, after: 240 },
    children: [new TextRun(page.heading)],
  });
  return [heading, ...out];
}

/** Chapters set like the finished book: the page's typeface and paragraphs, a real Word drop cap, and the ornaments. */
async function designed({ page, accent, art, dropFont, draw = artPng }: DocxDesign) {
  const drawn: Partial<Record<Art["use"], { art: Art; data: Uint8Array }>> = {};
  for (const piece of Object.values(art)) drawn[piece.use] = { art: piece, data: await draw(piece) };
  const picture = (use: Art["use"]) => {
    const item = drawn[use];
    if (!item) return null;
    // Word's pictures are measured in pixels, 96 to the inch. The text of a letter page is 624 wide.
    const width = Math.min(624, Math.round((item.art.em * POINTS * 96) / 72));
    const height = Math.max(1, Math.round((width * item.art.h) / item.art.w));
    return new ImageRun({ type: "png", data: item.data, transformation: { width, height } });
  };
  /** Twips (twentieths of a point) from line to line. */
  const line = Math.round(POINTS * printLeading(page.leading) * 20);
  const indented = page.paragraphs === "indent";
  const after = indented ? 0 : Math.round(POINTS * 0.8 * 20);
  const textFont = fontById(page.font).probe;
  const dropFace = dropFont ? fontName(dropFont) : null;
  const dropColor = (page.dropColor === "accent" ? accent : page.dropColor === "custom" ? page.dropHex : INK).slice(1);

  const body = (children: ParagraphChild[], flush: boolean, extra: object = {}) =>
    new Paragraph({
      alignment: page.align === "justify" ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
      indent: indented && !flush ? { firstLine: Math.round(page.indent * POINTS * 20) } : undefined,
      spacing: { line, lineRule: LineRuleType.EXACT, after },
      children,
      ...extra,
    });

  const bigSize = (letter: string) => (((page.dropLines - 1) * line) / 20 + CAPITAL) * dropLetter(page, letter).size;
  const bigLetter = (letter: string, shown: string, position?: `${number}pt`) => {
    const { file } = dropLetter(page, letter);
    const points = bigSize(letter);
    return new TextRun({ text: shown, font: file && dropFace ? dropFace : textFont, size: Math.round(points * 2), bold: page.dropBold, color: dropColor, position });
  };

  /** Word's own kind of drop cap: the letter in a small frame that the first lines wrap around. */
  const dropCap = (letter: string, shown: string) =>
    new Paragraph({
      keepNext: true,
      frame: {
        type: "alignment",
        dropCap: DropCapType.DROP,
        lines: page.dropLines,
        wrap: FrameWrap.AROUND,
        anchor: { horizontal: FrameAnchorType.TEXT, vertical: FrameAnchorType.TEXT },
        alignment: { x: "left", y: "top" },
        space: { horizontal: Math.round(dropSpace(page, letter) * POINTS * 20), vertical: 0 },
      },
      spacing: { line: page.dropLines * line, lineRule: LineRuleType.EXACT, after: 0 },
      // Word cuts off whatever reaches out of the frame, so a swash on the left moves the letter in.
      indent: { left: Math.ceil(dropLetter(page, letter).hang * bigSize(letter) * 20) },
      // Word rests a baseline four fifths of the way down its line, however tall. Lowering the letter brings it to the last line's.
      children: [bigLetter(letter, shown, `${-Math.round((0.2 * (page.dropLines - 1) * line) / 10) / 2}pt`)],
    });

  const chapter = (item: BookChapter, newPage: boolean): Paragraph[] => {
    const head = picture("head");
    const tail = picture("tail");
    const out: Paragraph[] = [];
    if (head) out.push(new Paragraph({ pageBreakBefore: newPage, alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 480, after: 0 }, children: [head] }));
    out.push(
      new Paragraph({
        pageBreakBefore: newPage && !head,
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { before: head ? 320 : 1200, after: 480 },
        children: [new TextRun(item.title)],
      }),
    );
    item.blocks.forEach((block, at) => {
      if (block.type === "scene") {
        out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 200 }, children: [picture("scene") ?? new TextRun(sceneText(page))] }));
        return;
      }
      if (block.type === "quote") {
        out.push(body(runsFrom(block.inlines, true), true, { indent: { left: 480, right: 480 } }));
        return;
      }
      const letter = block.opening && page.dropCap !== "off" ? initialOf(block.inlines.map((inline) => inline.text).join("")) : "";
      if (letter) {
        const { shown, rest } = splitInitial(block.inlines);
        if (page.dropCap === "drop") out.push(dropCap(letter, shown), body(runsFrom(rest, false), true));
        // A raised letter needs its line to grow, so this paragraph alone has no exact height.
        else out.push(body([bigLetter(letter, shown), ...runsFrom(rest, false)], true, { spacing: { after } }));
        return;
      }
      out.push(body(runsFrom(block.inlines, false), page.flushOpening && (block.opening || item.blocks[at - 1]?.type === "scene")));
    });
    if (tail) out.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 360 }, children: [tail] }));
    return out;
  };

  const color = INK.slice(1);
  return {
    chapter,
    document: {
      styles: {
        default: {
          document: { run: { font: textFont, size: POINTS * 2, color } },
          heading1: { run: { font: textFont, size: 32, bold: true, color } },
        },
      },
      fonts: dropFont && dropFace && page.dropCap !== "off" ? [{ name: dropFace, data: dropFont as unknown as Buffer }] : [],
    },
  };
}

/** Takes the opening letter, with any quote mark before it, off the front of a paragraph. */
function splitInitial(inlines: Inline[]): { shown: string; rest: Inline[] } {
  let shown = "";
  for (const [index, inline] of inlines.entries()) {
    const found = /[\p{L}\p{N}]/u.exec(inline.text);
    if (!found) {
      shown += inline.text;
      continue;
    }
    const end = found.index + found[0].length;
    const rest = [{ ...inline, text: inline.text.slice(end) }, ...inlines.slice(index + 1)].filter((item) => item.text);
    return { shown: shown + inline.text.slice(0, end), rest };
  }
  return { shown, rest: [] };
}

/** The family name written inside a font file, which is the name Word looks an embedded font up by. */
export function fontName(data: Uint8Array): string | null {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  for (let index = 0; index < view.getUint16(4); index += 1) {
    const record = 12 + index * 16;
    if (view.getUint32(record) !== 0x6e616d65) continue; // "name"
    const start = view.getUint32(record + 8);
    const strings = start + view.getUint16(start + 4);
    for (let item = 0; item < view.getUint16(start + 2); item += 1) {
      const at = start + 6 + item * 12;
      if (view.getUint16(at) !== 3 || view.getUint16(at + 6) !== 1) continue; // the family name, for Windows
      const from = strings + view.getUint16(at + 10);
      let name = "";
      for (let offset = 0; offset < view.getUint16(at + 8); offset += 2) name += String.fromCharCode(view.getUint16(from + offset));
      return name || null;
    }
  }
  return null;
}

function lines(text: string, style: { italics?: boolean; size?: number }): TextRun[] {
  return text.split("\n").map((line, at) => new TextRun({ text: line, break: at ? 1 : 0, ...style }));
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
