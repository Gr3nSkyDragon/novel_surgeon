import { t } from "../i18n";
import { escapeHtml } from "./markdown";
import { chartSvg, type Chart } from "./reportCharts";

/**
 * A report about a book: its outline, or everything on the Insights page.
 * It is put together once, as plain blocks, and then set either as pages to
 * print (here) or as a Word file (exportReportDocx).
 */

/** Text with parts that stand out or link somewhere. */
export type Rich = string | RichPart[];
export type RichPart = string | { text: string; bold?: boolean; italic?: boolean; href?: string };

/** A table cell; the dot is a color tag. */
export type Cell = string | { text: string; dot?: string; bold?: boolean };

export type ReportBlock =
  /** Level 1 starts a new page, except for the first one and any told to flow on. */
  | { type: "heading"; level: 1 | 2 | 3; text: string; dot?: string; flow?: boolean }
  | { type: "text"; text: Rich; muted?: boolean }
  | { type: "list"; items: Rich[] }
  /** Headline figures: label, value, and a word of explanation. */
  | { type: "facts"; items: { label: string; value: string; note?: string }[] }
  | { type: "table"; columns: ReportColumn[]; rows: Cell[][] }
  | { type: "chart"; chart: Chart }
  /** Line notes: what kind, what about, and where. */
  | { type: "notes"; items: { kind: string; dot: string; message: string; quote: string; where: string }[] };

export type ReportColumn = { label: string; number?: boolean; /** Share of the width, next to the other columns. */ width?: number };

export type Report = { title: string; subtitle: string; blocks: ReportBlock[] };

export type Paper = "letter" | "a4";

export const PAPERS: { id: Paper; label: string; size: string }[] = [
  { id: "letter", label: t("Letter, 8.5 × 11 in"), size: "8.5in 11in" },
  { id: "a4", label: t("A4, 210 × 297 mm"), size: "210mm 297mm" },
];

/** Letter in the places that use it, A4 everywhere else. */
export function usualPaper(locale = typeof navigator === "undefined" ? "en-US" : navigator.language): Paper {
  return /-(US|CA|MX|PH|CL|CO|VE)\b/i.test(locale) || !locale.includes("-") ? "letter" : "a4";
}

/** "**this** stands out" as rich text. */
export function emphasis(text: string): RichPart[] {
  return text.split("**").map((part, index) => (index % 2 ? { text: part, bold: true } : part));
}

export function cellOf(cell: Cell): { text: string; dot?: string; bold?: boolean } {
  return typeof cell === "string" ? { text: cell } : cell;
}

export function partsOf(text: Rich): Exclude<RichPart, string>[] {
  return (typeof text === "string" ? [text] : text).map((part) => (typeof part === "string" ? { text: part } : part)).filter((part) => part.text);
}

const INK = "#1f1d1a";
const MUTED = "#66615a";
const LINE = "#d9d5cd";

export function reportHtml(report: Report, paper: Paper): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(`${report.title}: ${report.subtitle}`)}</title>
<style>
${reportCss(paper)}
</style>
</head>
<body>
<div class="book-print report-print">
<header class="report-title"><h1>${escapeHtml(report.title)}</h1><p>${escapeHtml(report.subtitle)}</p></header>
${report.blocks.map((block, index) => blockHtml(block, report.blocks.slice(0, index).some((item) => item.type === "heading" && item.level === 1))).join("\n")}
</div>
</body>
</html>`;
}

function blockHtml(block: ReportBlock, newPage: boolean): string {
  switch (block.type) {
    case "heading": {
      const tag = `h${block.level + 1}`;
      return `<${tag}${block.level === 1 && newPage && !block.flow ? ` class="new-page"` : ""}>${dot(block.dot)}${escapeHtml(block.text)}</${tag}>`;
    }
    case "text":
      return `<p${block.muted ? ` class="quiet"` : ""}>${rich(block.text)}</p>`;
    case "list":
      return `<ul>${block.items.map((item) => `<li>${rich(item)}</li>`).join("")}</ul>`;
    case "facts":
      return `<div class="report-facts">${block.items
        .map((item) => `<div><span>${escapeHtml(item.label)}</span><b>${escapeHtml(item.value)}</b>${item.note ? `<small>${escapeHtml(item.note)}</small>` : ""}</div>`)
        .join("")}</div>`;
    case "chart":
      return `<div class="report-chart">${chartSvg(block.chart)}</div>`;
    case "notes":
      return block.items
        .map((item) => `<p class="report-note">${dot(item.dot)}<b>${escapeHtml(item.kind)}</b> ${escapeHtml(item.message)}${item.quote ? ` <i>“${escapeHtml(item.quote)}”</i>` : ""} <span class="quiet">${escapeHtml(item.where)}</span></p>`)
        .join("\n");
    case "table": {
      const total = block.columns.reduce((sum, column) => sum + (column.width ?? 1), 0);
      // Every cell knows its width: a table that runs on to another page starts over there without its heading row.
      const align = (index: number) => `${block.columns[index]?.number ? ` class="figure"` : ""} style="width: ${(((block.columns[index]?.width ?? 1) / total) * 100).toFixed(1)}%"`;
      return `<table><thead><tr>${block.columns
        .map((column, index) => `<th${align(index)}>${escapeHtml(column.label)}</th>`)
        .join("")}</tr></thead><tbody>${block.rows
        .map(
          (row) =>
            `<tr>${row
              .map((value, index) => {
                const cell = cellOf(value);
                const text = escapeHtml(cell.text);
                return `<td${align(index)}>${dot(cell.dot)}${cell.bold ? `<b>${text}</b>` : text}</td>`;
              })
              .join("")}</tr>`,
        )
        .join("")}</tbody></table>`;
    }
  }
}

function dot(color: string | undefined): string {
  return color ? `<span class="report-dot" style="background: ${escapeHtml(color)}"></span>` : "";
}

function rich(text: Rich): string {
  return partsOf(text)
    .map((part) => {
      let html = escapeHtml(part.text).replace(/\n/g, "<br/>");
      if (part.bold) html = `<b>${html}</b>`;
      if (part.italic) html = `<i>${html}</i>`;
      return part.href ? `<a href="${escapeHtml(part.href)}">${html}</a>` : html;
    })
    .join("");
}

function reportCss(paper: Paper): string {
  const size = PAPERS.find((item) => item.id === paper)!.size;
  return `@page { size: ${size}; margin: 0.8in 0.8in 0.85in;
  @bottom-left { content: string(report); font: 8pt "Segoe UI", system-ui, sans-serif; color: ${MUTED}; }
  @bottom-right { content: counter(page); font: 8pt "Segoe UI", system-ui, sans-serif; color: ${MUTED}; }
}
@page:first { @bottom-left { content: none; } }
.report-print { font-family: "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif; font-size: 10pt; line-height: 1.45; color: ${INK}; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.report-print .report-title { border-bottom: 1.5pt solid ${INK}; padding-bottom: 8pt; margin-bottom: 14pt; }
.report-print .report-title h1 { string-set: report content(); font-family: Georgia, "Times New Roman", serif; font-size: 22pt; font-weight: 600; line-height: 1.2; margin: 0; color: ${INK}; }
.report-print .report-title p { margin: 3pt 0 0; color: ${MUTED}; }
.report-print h2, .report-print h3, .report-print h4 { font-family: inherit; color: ${INK}; break-after: avoid; line-height: 1.25; }
.report-print h2 { font-family: Georgia, "Times New Roman", serif; font-size: 16pt; font-weight: 600; margin: 18pt 0 6pt; }
.report-print h2.new-page { break-before: page; margin-top: 0; }
.report-print h3 { font-size: 11.5pt; font-weight: 600; margin: 14pt 0 3pt; }
.report-print h4 { font-size: 10pt; font-weight: 600; margin: 10pt 0 2pt; }
.report-print p { margin: 0 0 6pt; color: ${INK}; overflow-wrap: anywhere; }
.report-print p.quiet, .report-print .quiet { color: ${MUTED}; font-size: 8.8pt; }
.report-print ul { margin: 0 0 8pt; padding-left: 14pt; list-style: disc; }
.report-print li { margin: 0 0 3pt; overflow-wrap: anywhere; }
.report-print a { color: ${INK}; }
.report-print .report-facts { display: flex; flex-wrap: wrap; gap: 6pt; margin: 4pt 0 12pt; }
.report-print .report-facts > div { flex: 1 1 30%; min-width: 125pt; box-sizing: border-box; border: 0.75pt solid ${LINE}; border-radius: 5pt; padding: 6pt 8pt; break-inside: avoid; }
.report-print .report-facts span, .report-print .report-facts small { display: block; color: ${MUTED}; font-size: 8.3pt; }
.report-print .report-facts b { display: block; font-size: 13.5pt; font-weight: 600; line-height: 1.3; }
.report-print table { width: 100%; border-collapse: collapse; table-layout: fixed; margin: 4pt 0 12pt; font-size: 8.8pt; line-height: 1.35; }
.report-print th { text-align: left; font-weight: 600; color: ${MUTED}; border-bottom: 1pt solid ${INK}; padding: 3pt 5pt 3pt 0; vertical-align: bottom; }
.report-print td { border-bottom: 0.5pt solid ${LINE}; padding: 3pt 5pt 3pt 0; vertical-align: top; overflow-wrap: anywhere; }
.report-print tr { break-inside: avoid; }
.report-print .figure { text-align: right; font-variant-numeric: tabular-nums; padding-right: 9pt; }
.report-print .report-dot { display: inline-block; width: 7pt; height: 7pt; border-radius: 50%; margin-right: 4pt; }
.report-print .report-chart { margin: 4pt 0 12pt; break-inside: avoid; }
.report-print .report-chart svg { display: block; width: 100%; height: auto; }
.report-print p.report-note { font-size: 9pt; margin: 0; padding: 2.5pt 0; border-bottom: 0.5pt solid ${LINE}; break-inside: avoid; }`;
}
