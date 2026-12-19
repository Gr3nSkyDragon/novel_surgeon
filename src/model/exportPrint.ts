import type { BookChapter } from "./book";
import { escapeHtml, inlinesToHtml } from "./markdown";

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

export function buildPrintHtml(title: string, chapters: BookChapter[], trim: TrimSize): string {
  const size = trimSize(trim);
  const articles = chapters
    .map((chapter) => {
      const blocks = chapter.blocks
        .map((block) => {
          if (block.type === "scene") return `<p class="scene">* * *</p>`;
          const html = inlinesToHtml(block.inlines, false);
          if (block.type === "quote") return `<blockquote><p>${html}</p></blockquote>`;
          const classes = block.opening ? ` class="chapter-open"` : "";
          return `<p${classes}>${html}</p>`;
        })
        .join("\n");
      return `<article class="chapter"><h1>${escapeHtml(chapter.title)}</h1>\n${blocks}</article>`;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(title)}</title>
<style>
${printCss(size)}
</style>
</head>
<body>
<div class="book-print">
<h1 class="book">${escapeHtml(title)}</h1>
${articles}
</div>
</body>
</html>`;
}

export function printCss(size: string): string {
  return `@page { size: ${size}; margin: 0.85in 0.8in 0.9in 0.85in;
  @top-center { content: string(running); font-size: 9pt; font-variant: small-caps; letter-spacing: 0.04em; color: #221c14; }
}
@page:first { @top-center { content: none; } }
.book-print { font-family: Palatino, "Palatino Linotype", Georgia, serif; color: #221c14; background: #fff; }
.book-print h1.book, h1.book { break-after: page; text-align: center; margin-top: 35vh; font-size: 2rem; font-weight: 600; string-set: running content(); }
.book-print article.chapter, article.chapter { break-before: page; }
.book-print h1, article.chapter h1 { string-set: running content(); text-align: center; font-weight: 600; font-size: 1.35rem; margin: 0 0 1.6rem; color: #221c14; }
.book-print p { font-size: 1em; line-height: 1.45; text-indent: 1.15em; margin: 0; orphans: 2; widows: 2; color: #221c14; }
.book-print p.chapter-open { text-indent: 0; }
.book-print p.chapter-open::first-letter {
  float: left;
  font-size: 3.2em;
  line-height: 0.8;
  padding-right: 0.08em;
  font-weight: 600;
}
.book-print p.scene { text-align: center; text-indent: 0; margin: 0.9em 0; }
.book-print blockquote { margin: 0.7em 1.2em; }
.book-print blockquote p { text-indent: 0; font-style: italic; }`;
}
