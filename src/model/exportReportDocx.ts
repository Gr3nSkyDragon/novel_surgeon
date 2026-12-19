import { AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, HeadingLevel, ImageRun, Packer, PageNumber, Paragraph, TabStopType, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType, type ParagraphChild } from "docx";
import { svgPng } from "./raster";
import { cellOf, partsOf, type Cell, type Paper, type Report, type ReportBlock, type ReportColumn, type Rich } from "./report";
import { chartSize, chartSvg, type Chart } from "./reportCharts";

const INK = "1F1D1A";
const MUTED = "66615A";
const LINE = "D9D5CD";
const SERIF = "Georgia";
const MARGIN = 1080;
/** Page sizes in twips (1,440 to the inch). */
const PAGE: Record<Paper, { width: number; height: number }> = { letter: { width: 12240, height: 15840 }, a4: { width: 11906, height: 16838 } };

export type DrawChart = (chart: Chart) => Promise<Uint8Array>;

const drawChart: DrawChart = (chart) => {
  const { w, h } = chartSize(chart);
  return svgPng(chartSvg(chart).replace(/width="\d+" height="\d+"/, `width="${w * 3}" height="${h * 3}"`), w * 3, h * 3);
};

/** A report (see report.ts) as a Word file. */
export async function buildReportDocx(report: Report, paper: Paper, draw: DrawChart = drawChart): Promise<Uint8Array> {
  const width = PAGE[paper].width - 2 * MARGIN;
  const children: (Paragraph | Table)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 60 }, children: [new TextRun({ text: report.title, font: SERIF, size: 44, color: INK })] }),
    new Paragraph({ spacing: { after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: INK, space: 8 } }, children: [new TextRun({ text: report.subtitle, color: MUTED })] }),
  ];
  let sections = 0;
  for (const block of report.blocks) {
    if (block.type === "heading" && block.level === 1) sections += 1;
    children.push(...(await blockDocx(block, sections > 1, width, draw)));
  }
  const document = new Document({
    title: `${report.title}: ${report.subtitle}`,
    styles: {
      default: {
        document: { run: { font: "Calibri", size: 21, color: INK } },
        heading1: { run: { font: SERIF, size: 32, bold: true, color: INK }, paragraph: { spacing: { before: 360, after: 120 }, keepNext: true } },
        heading2: { run: { size: 24, bold: true, color: INK }, paragraph: { spacing: { before: 280, after: 60 }, keepNext: true } },
        heading3: { run: { size: 21, bold: true, color: INK }, paragraph: { spacing: { before: 200, after: 40 }, keepNext: true } },
      },
    },
    sections: [
      {
        properties: { page: { size: PAGE[paper], margin: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                tabStops: [{ type: TabStopType.RIGHT, position: width }],
                children: [new TextRun({ size: 16, color: MUTED, children: [report.title, "\t", PageNumber.CURRENT] })],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
  return new Uint8Array(await Packer.toArrayBuffer(document));
}

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];

async function blockDocx(block: ReportBlock, newPage: boolean, width: number, draw: DrawChart): Promise<(Paragraph | Table)[]> {
  switch (block.type) {
    case "heading":
      return [new Paragraph({ heading: HEADINGS[block.level - 1], pageBreakBefore: block.level === 1 && newPage && !block.flow, children: [...dot(block.dot), new TextRun(block.text)] })];
    case "text":
      return [new Paragraph({ spacing: { after: 120 }, children: runs(block.text, block.muted ? { color: MUTED, size: 18 } : {}) })];
    case "list":
      return block.items.map((item) => new Paragraph({ bullet: { level: 0 }, spacing: { after: 60 }, children: runs(item) }));
    case "facts":
      return [factsTable(block.items, width), gap()];
    case "table":
      return [table(block.columns, block.rows, width), gap()];
    case "chart": {
      const { w, h } = chartSize(block.chart);
      // Word measures pictures in pixels, 96 to the inch, so 15 twips each.
      const across = Math.round(width / 15);
      return [
        new Paragraph({
          spacing: { before: 80, after: 160 },
          children: [new ImageRun({ type: "png", data: await draw(block.chart), transformation: { width: across, height: Math.round((across * h) / w) }, altText: { title: block.chart.title, description: block.chart.title, name: block.chart.title } })],
        }),
      ];
    }
    case "notes":
      return block.items.map(
        (item) =>
          new Paragraph({
            spacing: { after: 50 },
            children: [...dot(item.dot), new TextRun({ text: `${item.kind} `, bold: true, size: 19 }), new TextRun({ text: item.message, size: 19 }), ...(item.quote ? [new TextRun({ text: ` “${item.quote}”`, italics: true, size: 19 })] : []), new TextRun({ text: ` ${item.where}`, color: MUTED, size: 17 })],
          }),
      );
  }
}

function runs(text: Rich, style: { color?: string; size?: number } = {}): ParagraphChild[] {
  return partsOf(text).flatMap((part): ParagraphChild[] => {
    const lines = part.text.split("\n").map((line, at) => new TextRun({ text: line, break: at ? 1 : 0, bold: part.bold, italics: part.italic, ...style, ...(part.href ? { style: "Hyperlink" } : {}) }));
    return part.href ? [new ExternalHyperlink({ link: part.href, children: lines })] : lines;
  });
}

function dot(color: string | undefined): TextRun[] {
  return color ? [new TextRun({ text: "● ", color: color.replace("#", "") })] : [];
}

/** Word runs two tables in a row together without something between them. */
function gap(): Paragraph {
  return new Paragraph({ spacing: { after: 60 }, children: [] });
}

const NONE = { style: BorderStyle.NONE, size: 0, color: "auto" };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

function table(columns: ReportColumn[], rows: Cell[][], width: number): Table {
  const total = columns.reduce((sum, column) => sum + (column.width ?? 1), 0);
  const widths = columns.map((column) => Math.floor(((column.width ?? 1) / total) * width));
  const cell = (value: Cell, index: number, header: boolean) => {
    const { text, bold, dot: color } = cellOf(value);
    return new TableCell({
      width: { size: widths[index], type: WidthType.DXA },
      margins: { top: 40, bottom: 40, left: 0, right: columns[index].number ? 140 : 100 },
      borders: { top: NONE, left: NONE, right: NONE, bottom: { style: BorderStyle.SINGLE, size: header ? 8 : 4, color: header ? INK : LINE } },
      children: [new Paragraph({ alignment: columns[index].number ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [...dot(color), new TextRun({ text, bold: bold || header, size: 18, color: header ? MUTED : INK })] })],
    });
  };
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: width, type: WidthType.DXA },
    columnWidths: widths,
    borders: NO_BORDERS,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: columns.map((column, index) => cell(column.label, index, true)) }),
      ...rows.map((row) => new TableRow({ cantSplit: true, children: row.map((value, index) => cell(value, index, false)) })),
    ],
  });
}

function factsTable(items: { label: string; value: string; note?: string }[], width: number): Table {
  const across = 3;
  const size = Math.floor(width / across);
  const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
  const small = (text: string) => new Paragraph({ children: [new TextRun({ text, size: 17, color: MUTED })] });
  const rows = Array.from({ length: Math.ceil(items.length / across) }, (_, row) => Array.from({ length: across }, (_, column) => items[row * across + column]));
  return new Table({
    layout: TableLayoutType.FIXED,
    width: { size: width, type: WidthType.DXA },
    columnWidths: Array(across).fill(size),
    borders: NO_BORDERS,
    rows: rows.map(
      (row) =>
        new TableRow({
          cantSplit: true,
          children: row.map(
            (item) =>
              new TableCell({
                width: { size, type: WidthType.DXA },
                margins: { top: 80, bottom: 80, left: 120, right: 120 },
                borders: item ? { top: border, bottom: border, left: border, right: border } : { top: NONE, bottom: NONE, left: NONE, right: NONE },
                children: item ? [small(item.label), new Paragraph({ children: [new TextRun({ text: item.value, size: 27, bold: true })] }), ...(item.note ? [small(item.note)] : [])] : [new Paragraph({ children: [] })],
              }),
          ),
        }),
    ),
  });
}
