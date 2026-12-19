import type { BookChapter } from "./book";
import type { BookPage } from "./frontPages";
import { escapeHtml, inlinesToHtml } from "./markdown";
import { DEFAULT_PAGE, OPEN_INITIALS, OPEN_INITIAL_SHARE, fontById, initialOf, type PageStyle } from "./pageStyle";

export const TRIM_SIZES = [
  { id: "pocket", label: "5 × 8 in", size: "5in 8in" },
  { id: "short-digest", label: "5.25 × 8 in", size: "5.25in 8in" },
  { id: "digest", label: "5.5 × 8.5 in", size: "5.5in 8.5in" },
  { id: "trade", label: "6 × 9 in", size: "6in 9in" },
  { id: "royal", label: "6.14 × 9.21 in", size: "6.14in 9.21in" },
  { id: "small-letter", label: "7 × 10 in", size: "7in 10in" },
  { id: "crown", label: "7.5 × 9.25 in", size: "7.5in 9.25in" },
  { id: "large", label: "8 × 10 in", size: "8in 10in" },
  { id: "square", label: "8.5 × 8.5 in", size: "8.5in 8.5in" },
  { id: "letter", label: "8.5 × 11 in", size: "8.5in 11in" },
] as const;

export type TrimSize = (typeof TRIM_SIZES)[number]["id"];

export function trimSize(trim: TrimSize): string {
  return TRIM_SIZES.find((item) => item.id === trim)?.size ?? "6in 9in";
}

export type PrintLayout = "book" | "page";

export type PrintOptions = {
  /** The book's page style (font, indent, drop cap...). */
  page?: PageStyle;
  /** "book": indented, justified and hyphenated whatever the screen uses. "page": exactly the page settings. */
  layout?: PrintLayout;
  /** Accent color, for drop caps set to use it. */
  accent?: string;
  /** Copyright page, dedication: printed between the title page and chapter one. */
  front?: BookPage[];
};

const INK = "#221c14";

export function buildPrintHtml(title: string, chapters: BookChapter[], trim: TrimSize, options: PrintOptions = {}): string {
  const size = trimSize(trim);
  const front = options.front ?? [];
  const frontHtml = front
    .map((page) => `<section class="front-page ${page.id}">${page.paragraphs.map((text) => `<p>${lines(text)}</p>`).join("\n")}</section>\n`)
    .join("");
  const articles = chapters
    .map((chapter, index) => {
      const blocks = chapter.blocks
        .map((block, at) => {
          if (block.type === "scene") return `<p class="scene">* * *</p>`;
          const html = inlinesToHtml(block.inlines, false);
          if (block.type === "quote") return `<blockquote><p>${html}</p></blockquote>`;
          // Marked by class, not by a "p.scene + p" rule: Paged.js rewrites sibling rules into weaker ones that lose.
          if (!block.opening) return chapter.blocks[at - 1]?.type === "scene" ? `<p class="after-scene">${html}</p>` : `<p>${html}</p>`;
          const letter = initialOf(block.inlines.map((inline) => ("text" in inline ? inline.text : "")).join(""));
          return `<p class="chapter-open"${letter ? ` data-initial="${escapeHtml(letter)}"` : ""}>${html}</p>`;
        })
        .join("\n");
      // After front pages, chapter one opens on a right-hand page.
      return `<article class="chapter${front.length && index === 0 ? " opens-right" : ""}"><h1>${escapeHtml(chapter.title)}</h1>\n${blocks}</article>`;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(title)}</title>
<style>
${printCss(size, options)}
</style>
</head>
<body>
<div class="book-print">
<h1 class="book">${escapeHtml(title)}</h1>
${frontHtml}${articles}
</div>
</body>
</html>`;
}

function lines(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br/>");
}

/** Print line spacing: screen spacing tightened toward book norms (about 1.3–1.5). */
function printLeading(screen: number): number {
  return Math.round(Math.min(1.9, Math.max(1.25, 1.4 + (screen - 1.62) * 0.9)) * 100) / 100;
}

export function printCss(size: string, options: PrintOptions = {}): string {
  const page = options.page ?? { ...DEFAULT_PAGE, dropCap: "drop" as const };
  const book = (options.layout ?? "book") === "book";
  const indented = book || page.paragraphs === "indent";
  const justify = book || page.align === "justify";
  const hyphens = justify || page.hyphenate ? "auto" : "manual";
  const body = fontById(page.font).stack;
  const dropFont = page.dropFont === "body" ? body : fontById(page.dropFont).stack;
  const dropColor = page.dropColor === "accent" ? options.accent ?? INK : page.dropColor === "custom" ? page.dropHex : INK;
  const gap = `${Math.round(page.dropGap * 11 * 100) / 100}pt`;
  const openLetters = OPEN_INITIALS.map((letter) => `.book-print p.chapter-open[data-initial="${letter}"]::first-letter`).join(",\n");
  const dropCap =
    page.dropCap === "off"
      ? ""
      : `.book-print p.chapter-open::first-letter {
  initial-letter: ${page.dropLines}${page.dropCap === "raised" ? " 1" : ""};
  font-family: ${dropFont};
  font-weight: ${page.dropBold ? 700 : 400};
  color: ${dropColor};
  margin-right: ${gap};
}
${page.dropOptical ? `${openLetters} { margin-right: calc(${gap} * ${OPEN_INITIAL_SHARE}); }` : ""}
/* A chapter-opening paragraph that breaks across pages: only the first part gets the letter. */
.book-print p.chapter-open[data-split-from]::first-letter { initial-letter: normal; font: inherit; color: inherit; margin: 0; }`;
  // Room above the copyright text, so it sits low on the page at any trim size.
  const pageHeight = Number.parseFloat(size.split(" ")[1]) || 9;
  const copyrightDrop = Math.max(0, Math.round((pageHeight - 6.4) * 100) / 100);
  return `@page { size: ${size}; margin: 0.75in 0.7in 0.85in 0.7in;
  @top-center { content: string(running); font-size: 8.5pt; font-variant: small-caps; letter-spacing: 0.05em; color: ${INK}; }
  @bottom-center { content: counter(page); font-size: 9pt; color: ${INK}; }
}
@page :left { margin-left: 0.6in; margin-right: 0.85in; }
@page :right { margin-left: 0.85in; margin-right: 0.6in; }
@page:first { @top-center { content: none; } @bottom-center { content: none; } }
/* Chapter-opening pages carry no running head, as in printed books. */
@page chapter:first { @top-center { content: none; } }
@page front { @top-center { content: none; } @bottom-center { content: none; } }
@page :blank { @top-center { content: none; } @bottom-center { content: none; } }
.book-print { font-family: ${body}; font-size: 11pt; color: ${INK}; background: #fff; }
.book-print h1.book, h1.book { break-after: page; text-align: center; margin-top: 35vh; font-size: 22pt; font-weight: 600; string-set: running content(); }
.book-print article.chapter, article.chapter { break-before: page; page: chapter; }
.book-print article.chapter.opens-right, article.chapter.opens-right { break-before: right; }
.book-print .front-page, .front-page { break-before: page; page: front; }
.book-print .front-page.dedication, .front-page.dedication { break-before: right; padding-top: ${Math.round(pageHeight * 0.22 * 100) / 100}in; }
.book-print .front-page.copyright { padding-top: ${copyrightDrop}in; }
.book-print h1, article.chapter h1 { string-set: running content(); text-align: center; font-weight: 600; font-size: 16pt; margin: 1.1in 0 0.45in; color: ${INK}; }
.book-print p { font-size: 1em; line-height: ${printLeading(page.leading)}; margin: 0${indented ? "" : " 0 0.7em"}; text-indent: ${indented ? `${page.indent}em` : "0"}; text-align: ${justify ? "justify" : "left"}; hyphens: ${hyphens}; orphans: 2; widows: 2; color: ${INK}; }
.book-print p.chapter-open${indented && page.flushOpening ? ", .book-print p.after-scene" : ""} { text-indent: 0; }
${page.leadIn ? ".book-print p.chapter-open::first-line { font-variant-caps: small-caps; letter-spacing: 0.03em; }" : ""}
${dropCap}
.book-print .front-page p { text-indent: 0; hyphens: manual; }
.book-print .front-page.copyright p { font-size: 8.5pt; line-height: 1.45; text-align: left; margin: 0 0 0.8em; }
.book-print .front-page.dedication p { font-style: italic; text-align: center; line-height: 1.6; margin: 0 0 1em; }
.book-print p.scene { text-align: center; text-indent: 0; margin: 0.9em 0; }
.book-print blockquote { margin: 0.7em 1.2em; }
.book-print blockquote p { text-indent: 0; font-style: italic; text-align: left; }`;
}
