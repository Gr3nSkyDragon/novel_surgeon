import type { BookChapter } from "./book";
import { escapeHtml, inlinesToHtml } from "./markdown";

export type TrimSize = "trade" | "digest";

const TRIM: Record<TrimSize, string> = {
  trade: "6in 9in",
  digest: "5.5in 8.5in",
};

export function buildPrintHtml(title: string, chapters: BookChapter[], trim: TrimSize): string {
  const size = TRIM[trim];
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
@page { size: ${size}; margin: 0.85in 0.8in 0.9in 0.85in;
  @top-center { content: string(running); font-size: 9pt; font-variant: small-caps; letter-spacing: 0.04em; }
}
@page:first { @top-center { content: none; } }
html { font-family: Palatino, "Palatino Linotype", Georgia, serif; color: #221c14; }
body { margin: 0; }
h1.book { break-after: page; text-align: center; margin-top: 35vh; font-size: 2rem; font-weight: 600; string-set: running content(); }
article.chapter { break-before: page; }
h1 { string-set: running content(); text-align: center; font-weight: 600; font-size: 1.35rem; margin: 0 0 1.6rem; }
p { font-size: 1em; line-height: 1.45; text-indent: 1.15em; margin: 0; orphans: 2; widows: 2; }
p.chapter-open { text-indent: 0; }
p.chapter-open::first-letter {
  float: left;
  font-size: 3.2em;
  line-height: 0.8;
  padding-right: 0.08em;
  font-weight: 600;
}
p.scene { text-align: center; text-indent: 0; margin: 0.9em 0; }
blockquote { margin: 0.7em 1.2em; }
blockquote p { text-indent: 0; font-style: italic; }
</style>
</head>
<body>
<h1 class="book">${escapeHtml(title)}</h1>
${articles}
</body>
</html>`;
}
