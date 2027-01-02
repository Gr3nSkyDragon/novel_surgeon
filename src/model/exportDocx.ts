import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  DropCapType,
  ExternalHyperlink,
  FootnoteReferenceRun,
  FrameAnchorType,
  FrameWrap,
  Header,
  HeadingLevel,
  HorizontalPositionAlign,
  HorizontalPositionRelativeFrom,
  ImageRun,
  LineRuleType,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TabStopType,
  TextRun,
  TextWrappingSide,
  TextWrappingType,
  VerticalPositionRelativeFrom,
  WidthType,
  XmlAttributeComponent,
  XmlComponent,
  type ParagraphChild,
} from "docx";
import { isCjk, isRtl } from "./bookLanguage";
import { chapterMark, isBoxLine, sceneClass, type BookBlock, type BookTable, type BookChapter, type BoxLine } from "./book";
import { COVER_RATIO } from "./cover";
import { INK, printLeading } from "./exportPrint";
import { logoInches, type BookPage } from "./frontPages";
import { fitMap, mapAlt } from "./maps";
import { HEADING_LINE, titledArt } from "./headings";
import { artOf } from "./boxArt";
import { boxWord, bareText, inlinesText, noteInlines, type Inline } from "./markdown";
import { openingOf } from "./openings";
import { artPng, needsSceneFont, sceneText, type Art, type BookArt } from "./ornaments";
import { pictureWords, readPicture, writePicture, type Picture } from "./pictures";
import { aboutWords, type Submission } from "./submission";
import { fontName } from "./fontName";
import type { FaceStyle, TextFile } from "./types";
import { dropLetter, dropSpace, fontById, initialOf, type PageStyle } from "./pageStyle";

export type DocxDesign = {
  page: PageStyle;
  accent: string;
  art: BookArt;
  /** The drop cap's font file, if its face is one of ours. */
  dropFont?: Uint8Array;
  /** The scene marks font, for a book whose scene break is one of the typed marks. */
  sceneFont?: Uint8Array;
  /** The text's typeface, if it isn't the computer's own. */
  textFont?: TextFile[];
  /** Draws an ornament as a PNG. Tests run without a browser and pass their own. */
  draw?: (art: Art) => Promise<Uint8Array>;
};

export type DocxOptions = {
  /** What the book is written in. English when not given. */
  language?: string;
  front?: BookPage[];
  back?: BookPage[];
  /** Set the file like the finished book. Without it, the file is a plain manuscript for editors and agents. */
  design?: DocxDesign;
  /** Standard Manuscript Format, which has nothing of the finished book: no design, cover, or front and back pages. */
  submission?: Submission;
  /** The ebook cover, a JPEG at Kindle's size, set on a page of its own at the front. */
  cover?: Uint8Array;
  /** The pictures in the chapters, by their paths. One that isn't here is left out. */
  pictures?: Record<string, Uint8Array>;
  /** A copy for readers to mark up: it turns on tracked changes, and each chapter carries its id so it can be found again when the file comes back. */
  review?: boolean;
};

/** Body text size of a designed book, in points, and the height of an ordinary serif's capitals at that size. */
const POINTS = 11;
const CAPITAL = 0.68 * POINTS;

export async function buildDocx(title: string, chapters: BookChapter[], { front = [], back = [], design, cover, submission, review, pictures = {}, language = "en" }: DocxOptions = {}): Promise<Uint8Array> {
  if (submission) return inLanguage(await standardManuscript(title, chapters, submission), language);
  const children: (Paragraph | Table)[] = [];
  const notes: Notes = Object.assign([], { pictures });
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
    children.push(...mapPages(page, pageIndex > 0));
    if (page.logo?.bytes) {
      // Word's pictures are measured in pixels, 96 to the inch.
      const { width, height } = logoInches(page.logo);
      children.push(
        new Paragraph({
          pageBreakBefore: pageIndex > 0 && page.paragraphs.length === 0,
          spacing: { before: 240, after: 200 },
          children: [new ImageRun({ type: "png", data: page.logo.bytes, transformation: { width: Math.round(width * 96), height: Math.round(height * 96) }, altText: { name: page.logo.name, description: `${page.logo.name} logo`, title: page.logo.name } })],
        }),
      );
    }
  });
  const book = design ? await designed(design, notes, pictures) : null;
  for (const [index, chapter] of chapters.entries()) {
    const afterFront = front.length > 0 && index === 0;
    children.push(...(book ? await book.chapter(chapter, afterFront || index > 0) : manuscriptChapter(chapter, afterFront, notes, pictures, review)));
  }
  for (const page of back) children.push(...backPage(page, !!book));
  const { styles, ...rest } = book?.document ?? {};
  const document = new Document({
    title,
    ...rest,
    ...(review ? { features: { trackRevisions: true } } : {}),
    ...(notes.length ? { footnotes: footnotes(notes) } : {}),
    styles: { ...styles, paragraphStyles: namedStyles(chapters) },
    sections: [...(cover ? [coverSection(cover, title)] : []), { children }],
  });
  const file = new Uint8Array(await Packer.toArrayBuffer(document));
  return inLanguage(design?.textFont?.length ? await joinStyles(file) : file, language);
}

/** Tells Word what the book is written in, and for a right-to-left language turns its paragraphs, tables and binding round. English is left as it is. */
async function inLanguage(file: Uint8Array, language: string): Promise<Uint8Array> {
  if (language === "en") return file;
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(file);
  const rtl = isRtl(language);
  const change = async (path: string, work: (xml: string) => string) => {
    const xml = await zip.file(path)?.async("string");
    if (xml) zip.file(path, work(xml));
  };
  const tag = `<w:lang w:${isCjk(language) ? "eastAsia" : rtl ? "bidi" : "val"}="${language}"/>`;
  await change("word/styles.xml", (xml) => {
    // Everything else builds on these two. They are added where the file has none.
    const whole = /<w:docDefaults>/.test(xml) ? xml : xml.replace(/(<w:styles[^>]*>)/, "$1<w:docDefaults></w:docDefaults>");
    const filled = whole
      .replace(/<w:rPrDefault\/>|<w:rPrDefault><w:rPr\/><\/w:rPrDefault>/, "<w:rPrDefault><w:rPr></w:rPr></w:rPrDefault>")
      .replace(/<w:pPrDefault\/>|<w:pPrDefault><w:pPr\/><\/w:pPrDefault>/, "<w:pPrDefault><w:pPr></w:pPr></w:pPrDefault>");
    const runs = filled.includes("<w:rPrDefault>") ? filled : filled.replace("<w:docDefaults>", "<w:docDefaults><w:rPrDefault><w:rPr></w:rPr></w:rPrDefault>");
    const both = runs.includes("<w:pPrDefault>") ? runs : runs.replace("</w:docDefaults>", "<w:pPrDefault><w:pPr></w:pPr></w:pPrDefault></w:docDefaults>");
    return both
      .replace(/(<w:rPrDefault><w:rPr>.*?)(<\/w:rPr>)/s, (_, start: string, end: string) => `${start.replace(/<w:lang [^>]*\/>/, "")}${rtl ? "<w:rtl/>" : ""}${tag}${end}`)
      .replace(/(<w:pPrDefault><w:pPr>)/, rtl ? "$1<w:bidi/>" : "$1");
  });
  if (rtl) {
    await change("word/document.xml", (xml) => xml.replace(/<w:tblPr>(<w:tblStyle [^>]*\/>)?/g, "$&<w:bidiVisual/>").replace(/<w:rPr>(.*?)<\/w:rPr>/gs, (_, inner: string) => `<w:rPr>${inner}<w:rtl/></w:rPr>`).replace(/<w:r>(?!<w:rPr)/g, "<w:r><w:rPr><w:rtl/></w:rPr>").replace(/<\/w:sectPr>/g, "<w:bidi/></w:sectPr>"));
  }
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

/** Names for what is not ordinary prose, so Word shows them in its list of styles and an import knows them again. */
const namedStyles = (chapters: BookChapter[]) => [
  { id: "Quote", name: "Quote", basedOn: "Normal", quickFormat: true },
  { id: "Poetry", name: "Poetry", basedOn: "Normal", quickFormat: true },
  { id: "PoetryStanza", name: "Poetry Stanza", basedOn: "Poetry", quickFormat: true },
  ...["Chapter Subtitle", "Epigraph", "Epigraph Source"].map((name) => ({ id: name.replace(" ", ""), name, basedOn: "Normal", quickFormat: true })),
  ...[...new Set(chapters.flatMap(({ blocks }) => blocks.flatMap((block) => (isBoxLine(block) ? boxWord(block) : block.type === "table" && block.box ? boxWord({ type: block.box }) : []))))].flatMap((name) => [
    { id: name.replaceAll(" ", ""), name, basedOn: "Normal", quickFormat: true },
    // The first line of one that comes straight after another.
    { id: `${name.replaceAll(" ", "")}Start`, name: `${name} Start`, basedOn: name.replaceAll(" ", ""), quickFormat: true },
  ]),
];
/** A table, and the empty line that Word needs after one. Its cells say what box they are in by their style. */
function tableParagraphs({ rows, box, end }: BookTable, notes: Notes, width: number, spacing: object = {}): (Paragraph | Table)[] {
  const side = box ? 480 : 0;
  const columns = rows[0].cells.length;
  const across = width - side * 2;
  const share = Math.floor(across / columns);
  const gap = () => new Paragraph({ spacing: box && !end ? { before: 0, after: 0, line: 60, lineRule: LineRuleType.EXACT } : { before: 0, after: 120 }, children: [] });
  return [
    new Table({
      width: { size: share * columns, type: WidthType.DXA },
      columnWidths: Array.from({ length: columns }, () => share),
      ...(side ? { indent: { size: side, type: WidthType.DXA } } : {}),
      margins: { top: 40, bottom: 40, left: 100, right: 100 },
      rows: rows.map(
        ({ head, cells }) =>
          new TableRow({
            cantSplit: true,
            ...(head ? { tableHeader: true } : {}),
            children: cells.map(
              ({ inlines, align }) =>
                new TableCell({
                  width: { size: share, type: WidthType.DXA },
                  children: [new Paragraph({ ...(box ? { style: boxStyle({ type: box }) } : {}), alignment: align === "center" ? AlignmentType.CENTER : align ? AlignmentType.RIGHT : AlignmentType.LEFT, spacing: { ...spacing, before: 0, after: 0 }, children: runsFrom(head ? inlines.map((inline) => ({ ...inline, bold: true })) : inlines, false, notes) })],
                }),
            ),
          }),
      ),
    }),
    gap(),
  ];
}

/** The subtitle under a chapter's title, and the quotation before its first words. An import and a reviewed copy leave them out of the prose by these names. */
function openingParagraphs(chapter: BookChapter, { align, after, spacing = {}, between }: { align: (typeof AlignmentType)["LEFT" | "CENTER" | "RIGHT"]; after: number; spacing?: object; /** What goes under the subtitle. */ between?: Paragraph }): Paragraph[] {
  const { subtitle, quote, source } = openingOf(chapter);
  const indent = { left: 1080, right: 1080 };
  return [
    ...(subtitle ? [new Paragraph({ style: "ChapterSubtitle", keepNext: true, alignment: align, spacing: { ...spacing, before: 0, after }, children: [new TextRun({ text: subtitle, size: 26 })] })] : []),
    ...(between ? [between] : []),
    ...(quote.length ? [new Paragraph({ style: "Epigraph", keepNext: true, keepLines: true, alignment: AlignmentType.LEFT, indent, spacing: { ...spacing, before: 0, after: source ? 60 : after }, children: lines(quote.join("\n"), { italics: true }) })] : []),
    ...(source ? [new Paragraph({ style: "EpigraphSource", keepNext: true, alignment: AlignmentType.RIGHT, indent, spacing: { ...spacing, before: 0, after }, children: [new TextRun(source)] })] : []),
  ];
}
const boxStyle = (design: Parameters<typeof boxWord>[0]) => boxWord(design).replaceAll(" ", "");
const verseAlign = ({ side }: { side?: "center" | "right" }) => (side === "center" ? AlignmentType.CENTER : side ? AlignmentType.RIGHT : AlignmentType.LEFT);
const verseStyle = (start: boolean, above?: { type: string }) => (start && above?.type === "verse" ? "PoetryStanza" : "Poetry");

/** A line of a box. In a manuscript it is only set in; in a designed book it has its bubble or its border. */
function boxParagraph(block: BoxLine, above: BookBlock | undefined, spacing: { line?: number; before?: number; after?: number; lineRule?: (typeof LineRuleType)["EXACT"] }, notes: Notes, look = false, extra: object = {}): Paragraph[] {
  const { type, start, end, right, side: put, sender, look: drawn } = block;
  const again = start && above?.type === type && (above as BoxLine).look === drawn;
  const art = type === "text" && drawn ? artOf(drawn) : undefined;
  const panel = look && type === "text";
  const edge = { style: BorderStyle.SINGLE, size: 6, space: 6, color: INK.slice(1) };
  const side = type === "letter" ? 960 : 480;
  const words = new Paragraph({
    style: `${boxStyle({ type, look: drawn, side: put })}${again ? "Start" : ""}`,
    alignment: AlignmentType.LEFT,
    indent: look && type === "text" ? { left: right ? 1100 : side, right: right ? side : 1100 } : { left: look ? side : 720, right: look ? side : 720 },
    spacing: { ...spacing, ...(start ? { before: spacing.before ?? 0 } : { before: 0 }), ...(look && type === "system" && !end ? { after: 0 } : {}) },
    ...((look && type === "system") || panel ? { border: art?.plain === "bar" ? { [right ? "right" : "left"]: { ...edge, size: 24 } } : art?.plain === "rules" ? { top: edge, bottom: edge } : { top: edge, bottom: edge, left: edge, right: edge } } : {}),
    children: [...(look && drawn === "caret" ? [new TextRun({ text: right ? "< " : "> ", bold: true })] : []), ...(sender ? [new TextRun({ text: `${sender}: `, bold: true })] : []), ...runsFrom(block.inlines, false, notes)],
    ...extra,
  });
  // Word draws one border around two boxes that touch.
  return (look && type === "system" && again) || (panel && above?.type === type) ? [new Paragraph({ spacing: { before: 0, after: 0 }, children: [] }), words] : [words];
}

/** A line break that goes on below whatever stands at the side. */
class Below extends XmlComponent {
  constructor() {
    super("w:br");
    class Kind extends XmlAttributeComponent<{ type: string; clear: string }> {
      protected readonly xmlKeys = { type: "w:type", clear: "w:clear" };
    }
    this.root.push(new Kind({ type: "textWrapping", clear: "all" }));
  }
}
/** Before a scene break, or a picture with no words beside it: goes below the picture at the side, if there are too few words since it to reach its end. */
function belowPicture(blocks: BookBlock[], at: number): TextRun[] {
  if (blocks[at].type === "scene" && sceneClass(blocks, at) !== "scene") return [];
  let since = 0;
  for (let index = at - 1; index >= 0; index -= 1) {
    const block = blocks[index];
    if (block.type === "scene") {
      // That one went below it already.
      if (sceneClass(blocks, index) === "scene") return [];
      since += 45;
      continue;
    }
    // A box is always below.
    if (isBoxLine(block) || block.type === "table") return [];
    const inset = block.type === "picture" ? null : block.inlines.flatMap(({ note }) => (note && readPicture(note)) || []).at(-1);
    const picture = block.type === "picture" ? block : inset;
    // In pixels, for lines of the usual size.
    const lines = (width: number) => Math.ceil(inlinesText(block.type === "picture" ? [] : block.inlines).length / Math.max(8, width / 6.5));
    if (!picture) {
      since += lines(600) * 18 + 8;
      continue;
    }
    const across = (600 * picture.width) / 100;
    return picture.place !== "center" && !picture.apart && since < (across / picture.ratio) * 1.3 ? [new TextRun({ children: [new Below()] })] : [];
  }
  return [];
}

/** The same before a box, whose border would run under the picture: an empty line of its own. */
function underPicture(blocks: BookBlock[], at: number): Paragraph[] {
  const below = belowPicture(blocks, at);
  return below.length ? [new Paragraph({ spacing: { before: 0, after: 0 }, children: below })] : [];
}

/** A picture at its side of the text, or on a line of its own. */
function pictureParagraph(picture: Picture, bytes: Uint8Array | undefined, below: TextRun[]): Paragraph[] {
  const drawn = pictureRun(picture, bytes);
  if (!drawn) return [];
  if (picture.apart || picture.place === "center") return [new Paragraph({ alignment: picture.place === "right" ? AlignmentType.RIGHT : picture.place === "left" ? AlignmentType.LEFT : AlignmentType.CENTER, spacing: { before: 200, after: 200 }, children: [...below, drawn] })];
  // What holds one at the side takes no room of its own.
  return [new Paragraph({ keepNext: true, spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [drawn] })];
}

/** The picture itself. Inside a paragraph it stands level with the line it is on, and a centered one between two lines. */
function pictureRun(picture: Picture, bytes: Uint8Array | undefined, inset = false): ImageRun | null {
  const { src, alt, place, width, ratio, apart } = picture;
  const type = src.split(".").pop();
  // Word can't show a WebP.
  if (!bytes || (type !== "jpg" && type !== "png" && type !== "gif")) return null;
  // In pixels, 96 to the inch: the text of an A4 page.
  const across = Math.min((600 * width) / 100, 860 * ratio);
  const side = place !== "center";
  const [gap, none] = [0.15 * 914400, 0];
  return new ImageRun({
    type,
    data: bytes,
    transformation: { width: Math.round(across), height: Math.round(across / ratio) },
    altText: { name: inset ? writePicture(picture) : "Picture", description: alt ?? "", title: alt ?? "" },
    ...((side && !apart) || inset
      ? {
          floating: {
            horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: place === "left" ? HorizontalPositionAlign.LEFT : place === "right" ? HorizontalPositionAlign.RIGHT : HorizontalPositionAlign.CENTER },
            verticalPosition: { relative: inset ? VerticalPositionRelativeFrom.LINE : VerticalPositionRelativeFrom.PARAGRAPH, offset: 0 },
            wrap: side && !apart ? { type: TextWrappingType.SQUARE, side: TextWrappingSide.BOTH_SIDES } : { type: TextWrappingType.TOP_AND_BOTTOM },
            margins: { top: gap / 3, bottom: gap / 3, left: place === "right" ? gap : none, right: place === "left" ? gap : none },
          },
        }
      : {}),
  });
}

/** The cover on a page of its own, whose narrow margins leave the rest of the book's alone. */
function coverSection(cover: Uint8Array, title: string) {
  // Word's pictures are measured in pixels, 96 to the inch. This is the tallest that sits on an A4 or letter page.
  const height = 940;
  const picture = new ImageRun({ type: "jpg", data: cover, transformation: { width: Math.round(height * COVER_RATIO), height }, altText: { name: "Cover", description: `Cover of ${title}`, title: "Cover" } });
  return {
    properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
    children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 0, after: 0 }, children: [picture] })],
  };
}

/** An inch, in twips. A letter page has one all the way round, which leaves six and a half for the text. */
const INCH = 1440;

/** The way agents and editors ask for a manuscript: twelve points, double-spaced, on letter pages, with a title page and a header on each page after it. */
async function standardManuscript(title: string, chapters: BookChapter[], { author, contact, surname, title: short, font }: Submission): Promise<Uint8Array> {
  const notes: Notes = [];
  const double = { line: 480, before: 0, after: 0 };
  const count = chapters.reduce((sum, chapter) => sum + chapter.blocks.reduce((words, block) => words + (block.type === "scene" ? 0 : wordsIn(block.inlines)), 0), 0);
  const address = contact.split("\n").map((row) => row.trim());
  while (address.length > 1 && !address[address.length - 1]) address.pop();
  /** Word drops the space above a paragraph that starts a page, so an empty line holds the words down. */
  const down = (inches: number, newPage = false) => new Paragraph({ pageBreakBefore: newPage, keepNext: true, spacing: { before: 0, after: 0, line: Math.round(inches * INCH), lineRule: LineRuleType.EXACT }, children: [] });
  const page = { size: { width: 8.5 * INCH, height: 11 * INCH }, margin: { top: INCH, right: INCH, bottom: INCH, left: INCH, header: INCH / 2 } };
  const opening = [
    ...address.map((row, at) => new Paragraph({ spacing: { before: 0, after: 0 }, tabStops: [{ type: TabStopType.RIGHT, position: 6.5 * INCH }], children: [new TextRun(at ? row : `${row}\t${aboutWords(count)}`)] })),
    down(Math.max(1, 3.4 - address.length * 0.19)),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: double, children: [new TextRun(title)] }),
    ...(author.trim() ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: double, children: [new TextRun(`by ${author.trim()}`)] })] : []),
  ];
  const body = chapters.flatMap((chapter, index) => [
    // A chapter begins about a third of the way down a new page.
    down(2, index > 0),
    new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, keepNext: true, spacing: { ...double, after: openingOf(chapter).subtitle ? 0 : 480 }, children: [new TextRun(chapter.title)] }),
    ...openingParagraphs(chapter, { align: AlignmentType.CENTER, after: 480, spacing: { line: 480 } }),
    ...chapter.blocks.flatMap((block, at) =>
      block.type === "table"
        ? tableParagraphs(block, notes, 6.5 * INCH)
        : isBoxLine(block)
        ? boxParagraph(block, chapter.blocks[at - 1], double, notes)
        : block.type === "scene"
        ? new Paragraph({ alignment: AlignmentType.CENTER, spacing: double, children: [new TextRun("#")] })
        : block.type === "picture"
        ? new Paragraph({ alignment: AlignmentType.CENTER, spacing: double, children: [new TextRun(pictureWords(block))] })
        : new Paragraph({
            style: block.type === "verse" ? verseStyle(block.start, chapter.blocks[at - 1]) : block.type === "quote" ? "Quote" : undefined,
            alignment: block.type === "verse" ? verseAlign(block) : AlignmentType.LEFT,
            indent: block.type === "verse" ? (block.side ? { left: 720, right: 720 } : { left: INCH, hanging: 360 }) : block.type === "quote" ? { left: 720, right: 720 } : { firstLine: 720 },
            spacing: double,
            children: runsFrom(block.inlines, false, notes),
          }),
    ),
  ]);
  const lead = [surname.trim(), short.trim().toUpperCase()].filter(Boolean).join(" / ");
  const header = new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ children: [lead ? `${lead} / ` : "", PageNumber.CURRENT] })] })] });
  const run = { font, size: 24 };
  const document = new Document({
    title,
    creator: author.trim() || undefined,
    ...(notes.length ? { footnotes: footnotes(notes) } : {}),
    styles: { default: { document: { run }, heading1: { run: { ...run, bold: false, color: "000000" } } }, paragraphStyles: namedStyles(chapters) },
    sections: [
      { properties: { page }, children: opening },
      // The title page isn't counted: page 1 is the first page of the story.
      { properties: { page: { ...page, pageNumbers: { start: 1 } } }, headers: { default: header }, children: body },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(document));
}

const wordsIn = (inlines: Inline[]) => bareText(inlinesText(inlines)).split(/\s+/).filter(Boolean).length;

function manuscriptChapter(chapter: BookChapter, newPage: boolean, notes: Notes, pictures: Record<string, Uint8Array>, marked = false): (Paragraph | Table)[] {
  return [
    new Paragraph({
      pageBreakBefore: newPage,
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 360, after: openingOf(chapter).subtitle ? 60 : 240 },
      children: marked ? [new Bookmark({ id: chapterMark(chapter.id), children: [new TextRun(chapter.title)] })] : [new TextRun(chapter.title)],
    }),
    ...openingParagraphs(chapter, { align: AlignmentType.LEFT, after: 240 }),
    ...chapter.blocks.flatMap((block, at) =>
      block.type === "table"
        ? [...underPicture(chapter.blocks, at), ...tableParagraphs(block, notes, 6.26 * INCH)]
        : isBoxLine(block)
        ? [...underPicture(chapter.blocks, at), ...boxParagraph(block, chapter.blocks[at - 1], { after: 120 }, notes, true)]
        : block.type === "scene"
        ? new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 200 }, children: [...belowPicture(chapter.blocks, at), new TextRun("* * *")] })
        : block.type === "picture"
        ? pictureParagraph(block, pictures[block.src], belowPicture(chapter.blocks, at))
        : new Paragraph({
            style: block.type === "verse" ? verseStyle(block.start, chapter.blocks[at - 1]) : block.type === "quote" ? "Quote" : undefined,
            ...(block.type === "verse" ? { alignment: verseAlign(block) } : {}),
            indent: block.type === "verse" ? (block.side ? { left: 720, right: 720 } : { left: 1080, right: 720, hanging: 360 }) : block.type === "quote" ? { left: 720 } : { firstLine: 720 },
            spacing: { after: block.type === "verse" && !block.end ? 0 : 120 },
            children: runsFrom(block.inlines, block.type === "quote", notes),
          }),
    ),
  ];
}

/** Each map on a page of its own. */
function mapPages(page: BookPage, after: boolean): Paragraph[] {
  const out: Paragraph[] = [];
  for (const [index, map] of (page.maps ?? []).filter((item) => item.bytes).entries()) {
    const newPage = after || index > 0;
    // In pixels, 96 to the inch: the text of an A4 page, with room for the name above.
    const { width, height } = fitMap(map, 600, map.name ? 800 : 850);
    if (map.name) out.push(new Paragraph({ pageBreakBefore: newPage, keepNext: true, alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: map.name, bold: true, size: 28 })] }));
    out.push(
      new Paragraph({
        pageBreakBefore: newPage && !map.name,
        alignment: AlignmentType.CENTER,
        children: [new ImageRun({ type: "jpg", data: map.bytes!, transformation: { width: Math.round(width), height: Math.round(height) }, altText: { name: map.name || (map.chart ? "Chart" : "Map"), description: mapAlt(map), title: map.name || (map.chart ? "Chart" : "Map") } })],
      }),
    );
  }
  return out;
}

function backPage(page: BookPage, centerHeading: boolean): Paragraph[] {
  if (page.maps) return mapPages(page, true);
  const alignment = page.id === "about" ? AlignmentType.LEFT : AlignmentType.CENTER;
  const body: ParagraphChild[][] = page.paragraphs.map((text) => lines(text, { italics: page.id === "works" }));
  if (page.link) body.push([new ExternalHyperlink({ link: page.link.href, children: [new TextRun({ text: page.link.label, style: "Hyperlink" })] })]);
  const out = body.map((children, at) => new Paragraph({ pageBreakBefore: at === 0 && !page.heading, alignment, spacing: { after: 160 }, children }));
  // Glossary entries: the name in bold, its definition after, the lines after the first hung under it.
  for (const { term, say, definition } of page.terms ?? []) {
    out.push(
      new Paragraph({
        pageBreakBefore: out.length === 0 && !page.heading,
        alignment: AlignmentType.LEFT,
        indent: { left: 360, hanging: 360 },
        spacing: { after: 120 },
        children: [new TextRun({ text: term, bold: true }), ...(say ? [new TextRun({ text: ` (${say})` })] : []), ...(definition ? [new TextRun({ text: `  ${definition}` })] : [])],
      }),
    );
  }
  for (const { title, entries } of page.sections ?? []) {
    out.push(new Paragraph({ pageBreakBefore: out.length === 0 && !page.heading, heading: HeadingLevel.HEADING_2, keepNext: true, spacing: { before: 280, after: 140 }, children: [new TextRun(title)] }));
    for (const { term, say, part, definition, details } of entries) {
      out.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          indent: { left: 360, hanging: 360 },
          spacing: { after: 120 },
          children: [
            ...(term ? [new TextRun({ text: term, bold: true })] : []),
            ...(say ? [new TextRun({ text: ` (${say})` })] : []),
            ...(part ? [new TextRun({ text: `  ${part}`, italics: true })] : []),
            ...(definition ? lines(term ? `  ${definition}` : definition, {}) : []),
            ...(details ?? []).flatMap(({ label, value }) => [new TextRun({ text: `${label}: `, italics: true, break: 1 }), ...lines(value, {})]),
          ],
        }),
      );
    }
  }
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
async function designed({ page, accent, art, dropFont, sceneFont, textFont: carried = [], draw = artPng }: DocxDesign, notes: Notes, pictures: Record<string, Uint8Array>) {
  const drawn: Partial<Record<Art["use"], { art: Art; data: Uint8Array }>> = {};
  const onArt = page.headPlace === "on" ? art.head : undefined;
  for (const piece of Object.values(art)) if (piece !== onArt) drawn[piece.use] = { art: piece, data: await draw(piece) };
  const picture = (use: Art["use"]) => {
    const item = drawn[use];
    if (!item) return null;
    // Word's pictures are measured in pixels, 96 to the inch. The text of a letter page is 624 wide.
    const width = Math.min(624, Math.round((item.art.em * POINTS * 96) / 72));
    const height = Math.max(1, Math.round((width * item.art.h) / item.art.w));
    return new ImageRun({ type: "png", data: item.data, transformation: { width, height } });
  };
  /** How wide the text is, in points: an A4 page, which the library uses unless told otherwise, less an inch each side. */
  const COLUMN = 9026 / 20;
  /** Space above a headpiece at the top of its page, in points. */
  const TOP = 24;
  /** The title as real text, with the headpiece on the page behind it. */
  const titled = async (title: string, newPage: boolean): Promise<Paragraph[]> => {
    const { art: behind, lines: rows, width, height, inset } = titledArt(onArt!, title, page, fontById(page.font).stack, INK, false, COLUMN / POINTS);
    const data = await draw(behind);
    const px = (em: number) => Math.round((em * POINTS * 96) / 72);
    const line = HEADING_LINE * POINTS;
    const around = (height * POINTS - rows.length * line) / 2;
    // Held to the headpiece's width.
    const side = Math.max(0, Math.round((COLUMN - width * POINTS) / 2 + (page.headAlign === "center" ? 0 : inset * POINTS)) * 20);
    const picture = new ImageRun({
      type: "png",
      data,
      transformation: { width: px(width), height: px(height) },
      floating: {
        horizontalPosition: { relative: HorizontalPositionRelativeFrom.MARGIN, align: HorizontalPositionAlign.CENTER },
        verticalPosition: { relative: VerticalPositionRelativeFrom.MARGIN, offset: TOP * 12700 },
        wrap: { type: TextWrappingType.NONE },
        behindDocument: true,
        allowOverlap: true,
      },
    });
    return [
      // An empty line holds the title down: Word ignores space above a paragraph that starts a page.
      new Paragraph({ pageBreakBefore: newPage, keepNext: true, spacing: { before: 0, after: 0, line: Math.round((TOP + around) * 20), lineRule: LineRuleType.EXACT }, children: [picture] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: headingAlign,
        indent: { left: side, right: side },
        spacing: { before: 0, after: Math.round((around + 24) * 20), line: Math.round(line * 20), lineRule: LineRuleType.EXACT },
        children: rows.map((text, at) => new TextRun({ text, break: at ? 1 : 0 })),
      }),
    ];
  };
  const headingAlign = page.headAlign === "left" ? AlignmentType.LEFT : page.headAlign === "right" ? AlignmentType.RIGHT : AlignmentType.CENTER;
  /** Twips (twentieths of a point) from line to line. */
  const line = Math.round(POINTS * printLeading(page.leading) * 20);
  const indented = page.paragraphs === "indent";
  const after = indented ? 0 : Math.round(POINTS * 0.8 * 20);
  const face = fontById(page.font);
  const textFont = face.faces ? face.name : face.probe;
  // Word takes only one kind of font inside its files.
  const inside = carried.filter(({ bytes }) => new DataView(bytes.buffer, bytes.byteOffset).getUint32(0) === 0x00010000);
  const dropFace = dropFont ? fontName(dropFont) : null;
  // Word may lack the fleurons and florettes too, so a typed mark is set in a font carried inside the file.
  const markFace = sceneFont && needsSceneFont(page) ? fontName(sceneFont) : null;
  const dropColor = (page.dropColor === "accent" ? accent : page.dropColor === "custom" ? page.dropHex : INK).slice(1);

  /** Set for the last lines of a chapter with a tailpiece, so that it never goes over to a new page alone. */
  let tied = false;
  const body = (children: ParagraphChild[], flush: boolean, extra: object = {}) =>
    new Paragraph({
      alignment: page.align === "justify" ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
      indent: indented && !flush ? { firstLine: Math.round(page.indent * POINTS * 20) } : undefined,
      spacing: { line, lineRule: LineRuleType.EXACT, after },
      children,
      ...(tied ? { keepNext: true } : {}),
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

  const chapter = async (item: BookChapter, newPage: boolean): Promise<(Paragraph | Table)[]> => {
    const head = picture("head");
    const tail = picture("tail");
    const out: (Paragraph | Table)[] = [];
    const above = page.headPlace === "above";
    const art = (first: boolean) => new Paragraph({ pageBreakBefore: newPage && first, alignment: AlignmentType.CENTER, keepNext: first, spacing: { before: first ? 480 : 0, after: first ? 0 : 480 }, children: [head!] });
    const close = openingOf(item).subtitle ? 100 : undefined;
    if (onArt) out.push(...(await titled(item.title, newPage)));
    else {
      if (head && !above) out.push(art(true));
      out.push(
        new Paragraph({
          pageBreakBefore: newPage && (!head || above),
          heading: HeadingLevel.HEADING_1,
          alignment: headingAlign,
          spacing: { before: !head ? 1200 : above ? 480 : 320, after: close ?? (head && above ? 320 : 480) },
          children: [new TextRun(item.title)],
        }),
      );
    }
    out.push(...openingParagraphs(item, { align: headingAlign, after: 400, between: !onArt && head && above ? art(false) : undefined }));
    item.blocks.forEach((block, at) => {
      tied = !!tail && at === item.blocks.length - 1;
      if (block.type === "scene") {
        out.push(new Paragraph({ alignment: AlignmentType.CENTER, keepNext: tied, spacing: { before: 200, after: 200 }, children: [...belowPicture(item.blocks, at), picture("scene") ?? new TextRun({ text: sceneText(page), ...(markFace ? { font: markFace } : {}) })] }));
        return;
      }
      if (block.type === "picture") {
        out.push(...pictureParagraph(block, pictures[block.src], belowPicture(item.blocks, at)));
        return;
      }
      if (block.type === "table") {
        out.push(...underPicture(item.blocks, at), ...tableParagraphs(block, notes, COLUMN * 20));
        return;
      }
      if (isBoxLine(block)) {
        const gap = Math.round(line * 0.6);
        out.push(...underPicture(item.blocks, at), ...boxParagraph(block, item.blocks[at - 1], { line, lineRule: LineRuleType.EXACT, before: gap, after: block.end ? gap : Math.round(line * 0.35) }, notes, true, tied ? { keepNext: true } : {}));
        return;
      }
      if (block.type === "quote") {
        out.push(body(runsFrom(block.inlines, true, notes), true, { style: "Quote", indent: { left: 480, right: 480 } }));
        return;
      }
      if (block.type === "verse") {
        const gap = Math.round(line * 0.6);
        out.push(body(runsFrom(block.inlines, false, notes), true, { style: verseStyle(block.start, item.blocks[at - 1]), alignment: verseAlign(block), indent: block.side ? { left: 480, right: 480 } : { left: 960, right: 480, hanging: 240 }, spacing: { line, lineRule: LineRuleType.EXACT, before: block.start ? gap : 0, after: block.end ? (item.blocks[at + 1]?.type === "verse" ? 0 : gap) : 0 } }));
        return;
      }
      const letter = block.opening && page.dropCap !== "off" ? initialOf(block.inlines.map((inline) => inline.text).join("")) : "";
      if (letter) {
        const { shown, rest } = splitInitial(block.inlines);
        if (page.dropCap === "drop") out.push(dropCap(letter, shown), body(runsFrom(rest, false, notes), true));
        // A raised letter needs its line to grow, so this paragraph alone has no exact height.
        else out.push(body([bigLetter(letter, shown), ...runsFrom(rest, false, notes)], true, { spacing: { after } }));
        return;
      }
      out.push(body(runsFrom(block.inlines, false, notes), page.flushOpening && (block.opening || item.blocks[at - 1]?.type === "scene")));
    });
    tied = false;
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
          heading2: { run: { font: textFont, size: 26, bold: true, color } },
        },
      },
      fonts: [
        ...(dropFont && dropFace && page.dropCap !== "off" ? [{ name: dropFace, data: dropFont as unknown as Buffer }] : []),
        ...(sceneFont && markFace ? [{ name: markFace, data: sceneFont as unknown as Buffer }] : []),
        ...inside.map(({ style, bytes }) => ({ name: `${textFont}${STYLE_MARK}${style}`, data: bytes as unknown as Buffer })),
      ],
    },
  };
}

const STYLE_MARK = " :: ";
const EMBEDS: Record<FaceStyle, string> = { regular: "embedRegular", bold: "embedBold", italic: "embedItalic", "bold-italic": "embedBoldItalic" };

/** The library lists each font file as a typeface of its own, so the styles of one typeface are brought together under its name. */
async function joinStyles(file: Uint8Array): Promise<Uint8Array> {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(file);
  const path = "word/fontTable.xml";
  const table = await zip.file(path)?.async("string");
  if (!table?.includes(STYLE_MARK)) return file;
  const found = new Map<string, string>();
  let frame = "";
  const rest = table.replace(/<w:font w:name="([^"]*)">.*?<\/w:font>/gs, (font, name: string) => {
    const [family, style] = name.split(STYLE_MARK);
    if (!style) return font;
    found.set(style, /<w:embedRegular[^>]*\/>/.exec(font)![0].replace("embedRegular", EMBEDS[style as FaceStyle]));
    frame ||= font.replace(name, () => family);
    return "";
  });
  // Word wants them in this order.
  const embeds = Object.keys(EMBEDS).flatMap((style) => found.get(style) ?? []).join("");
  zip.file(path, rest.replace("</w:fonts>", () => `${frame.replace(/<w:embedRegular[^>]*\/>/, () => embeds)}</w:fonts>`));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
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

function lines(text: string, style: { italics?: boolean; size?: number }): TextRun[] {
  return text.split("\n").map((line, at) => new TextRun({ text: line, break: at ? 1 : 0, ...style }));
}

/** The footnotes met so far, which go in a part of the file of their own. Word numbers them. */
/** The footnotes so far, and the files of the pictures that stand inside paragraphs. Without them a picture is what it shows. */
type Notes = Inline[][] & { pictures?: Record<string, Uint8Array> };

const faceOf = ({ bold, italic, underline, strike }: Inline) => ({ bold, italics: italic, strike, ...(underline ? { underline: {} } : {}) });

function runsFrom(inlines: Inline[], quote: boolean, notes: Notes): ParagraphChild[] {
  if (inlines.length === 0) return [new TextRun("")];
  return inlines.flatMap((inline): ParagraphChild[] => {
    if (inline.note === undefined) return [new TextRun({ text: inline.text, ...faceOf(inline), italics: inline.italic || quote })];
    const inset = readPicture(inline.note);
    if (inset) {
      const drawn = notes.pictures && pictureRun(inset, notes.pictures[inset.src], true);
      return notes.pictures ? (drawn ? [drawn] : []) : [new TextRun(pictureWords(inset))];
    }
    const words = noteInlines(inline.note);
    if (!words.some((item) => item.text.trim())) return [];
    notes.push(words);
    return [new FootnoteReferenceRun(notes.length)];
  });
}

const footnotes = (notes: Notes) =>
  Object.fromEntries(notes.map((words, at) => [at + 1, { children: [new Paragraph({ children: words.map((inline, index) => new TextRun({ text: index ? inline.text : ` ${inline.text}`, ...faceOf(inline), size: 20 })) })] }]));
