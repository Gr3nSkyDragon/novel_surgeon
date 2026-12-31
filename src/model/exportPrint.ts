import { MARGINS } from "./fastPages";
import { type Picture } from "./pictures";
import { boxArtCss, heldBox, ownBoxCss } from "./boxArt";
import { boxClass, boxWords, isBoxLine, noteCounter, verseClass, type BookChapter } from "./book";
import { logoInches, type BookPage } from "./frontPages";
import { fitMap, mapAlt } from "./maps";
import { openingOf } from "./openings";
import { escapeHtml, inlinesToHtml } from "./markdown";
import { HEADING_SIZE, blurredArt, titleRoom } from "./headings";
import { DEFAULT_ORNAMENTS, SCENE_FONT, artSvg, sceneText, type Art, type BookArt, type OrnamentUse } from "./ornaments";
import { chapterAnchor, isPrologueTitle, type PagePlan } from "./pageNumbers";
import { DEFAULT_PAGE, OPEN_INITIALS, OPEN_INITIAL_SHARE, fontById, initialOf, type PageStyle } from "./pageStyle";

const INCH_SIZES = [
  { id: "pocket", label: "5 × 8 in", size: "5in 8in" },
  { id: "short-digest", label: "5.25 × 8 in", size: "5.25in 8in" },
  { id: "digest", label: "5.5 × 8.5 in", size: "5.5in 8.5in" },
  { id: "trade", label: "6 × 9 in", size: "6in 9in" },
  { id: "small-letter", label: "7 × 10 in", size: "7in 10in" },
  { id: "crown", label: "7.5 × 9.25 in", size: "7.5in 9.25in" },
  { id: "large", label: "8 × 10 in", size: "8in 10in" },
  { id: "square", label: "8.5 × 8.5 in", size: "8.5in 8.5in" },
  { id: "letter", label: "8.5 × 11 in", size: "8.5in 11in" },
] as const;

/** European sizes. Kept in inches like the rest, since everything is measured in them; where KDP lists a size, these are its figures. */
const METRIC_SIZES = [
  { id: "a-format", label: "A-format · 110 × 178 mm", size: "4.33in 7.01in" },
  { id: "b-format", label: "B-format · 129 × 198 mm", size: "5.06in 7.81in" },
  { id: "c-format", label: "C-format · 135 × 216 mm", size: "5.31in 8.5in" },
  { id: "a5", label: "A5 · 148 × 210 mm", size: "5.83in 8.27in" },
  { id: "royal", label: "Royal · 156 × 234 mm", size: "6.14in 9.21in" },
  { id: "pinched-crown", label: "170 × 244 mm", size: "6.69in 9.61in" },
  { id: "b5", label: "B5 · 176 × 250 mm", size: "6.93in 9.84in" },
  { id: "crown-quarto", label: "189 × 246 mm", size: "7.44in 9.69in" },
  { id: "metric-square", label: "210 × 210 mm", size: "8.25in 8.25in" },
  { id: "a4", label: "A4 · 210 × 297 mm", size: "8.27in 11.69in" },
] as const;

export const TRIM_SIZES = [...INCH_SIZES, ...METRIC_SIZES];
export const TRIM_GROUPS = [
  { label: "Inches", sizes: INCH_SIZES },
  { label: "European", sizes: METRIC_SIZES },
];

export type TrimSize = (typeof TRIM_SIZES)[number]["id"];

/** Sizes KDP prints but doesn't list: the writer has to type them in there as a custom size. */
const UNLISTED: TrimSize[] = ["a-format", "c-format", "a5", "b5"];

/** What to type into KDP's custom size for this trim, or null when KDP lists it. */
export function kdpCustomSize(trim: TrimSize): string | null {
  return UNLISTED.includes(trim) ? `${trimSize(trim).replace(/in/g, "").replace(" ", " × ")} in` : null;
}

/** The pages a Regular PDF can have. */
export const SHEET_SIZES = [
  { id: "letter", label: "Letter · 8.5 × 11 in" },
  { id: "a4", label: "A4 · 210 × 297 mm" },
  { id: "a5", label: "A5 · 148 × 210 mm" },
  { id: "b5", label: "B5 · 176 × 250 mm" },
] as const;

export type SheetSize = (typeof SHEET_SIZES)[number]["id"];

export function trimSize(trim: TrimSize): string {
  return TRIM_SIZES.find((item) => item.id === trim)?.size ?? "6in 9in";
}

export type PrintLayout = "book" | "page";

/** What runs along the top of the paperback's pages. The first page of a chapter never has a header. */
export const PAGE_HEADERS = [
  { id: "chapter", label: "Chapter title" },
  { id: "both", label: "Book title left, chapter right" },
  { id: "none", label: "None" },
] as const;

export type PageHeaders = (typeof PAGE_HEADERS)[number]["id"];

export type PrintOptions = {
  /** The book's page style (font, indent, drop cap...). */
  page?: PageStyle;
  /** "book": indented, justified and hyphenated whatever the screen uses. "page": exactly the page settings. */
  layout?: PrintLayout;
  /** Page headers; the chapter's title when not set. */
  headers?: PageHeaders;
  /** Accent color, for drop caps set to use it. */
  accent?: string;
  /** Copyright page, dedication: printed between the title page and chapter one. */
  front?: BookPage[];
  /** About the author, website, other works: printed after the last chapter. */
  back?: BookPage[];
  /** The ornaments the page style asks for, loaded beforehand. */
  art?: BookArt;
  /** Turns a drawing into an address an image can show. One address serves every chapter. */
  artUrl?: (svg: string) => string;
  /** Addresses for the pictures in the chapters, by their paths. */
  pictures?: Record<string, string>;
  /** Where page 1 starts, and whether the prologue uses roman numerals. */
  pages?: PagePlan;
};

/** The dark brown-black that books are printed in. */
export const INK = "#221c14";
const BOX_PRINT = { line: ".book-print p", page: "#fff", print: INK, edge: 1.2 };

/** How wide a page's text is, in em of its eleven points. */
export const printedEms = (trim: TrimSize): number => ((Number.parseFloat(trimSize(trim)) - MARGINS.inner - MARGINS.outer) * 72) / 11;

/** A picture with the words around it. One too tall for the page at the width chosen is narrower. */
function pictureHtml({ alt = "", place, width, ratio }: Picture, size: string, url = "", tag: "figure" | "span" = "figure"): string {
  const [across, down] = size.split(/\s+/).map((part) => Number.parseFloat(part));
  const text = { width: across - MARGINS.inner - MARGINS.outer, height: down - MARGINS.top - MARGINS.bottom };
  const share = Math.round(Math.min(width, ((text.height - 0.3) * ratio * 100) / text.width) * 10) / 10;
  return `<${tag} class="picture ${place}" style="width: ${share}%"><img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}" style="aspect-ratio: ${ratio}"/></${tag}>`;
}

export function buildPrintHtml(title: string, chapters: BookChapter[], trim: TrimSize, options: PrintOptions = {}): string {
  const size = trimSize(trim);
  const front = options.front ?? [];
  const back = options.back ?? [];
  const art = options.art ?? {};
  const artUrl = options.artUrl ?? ((svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`);
  const image = (use: OrnamentUse) => {
    const piece = art[use];
    return piece ? `<img class="ornament" src="${escapeHtml(artUrl(artSvg(piece)))}" width="${piece.w}" height="${piece.h}" style="width: ${piece.em}em" alt=""/>` : "";
  };
  const [head, tail] = (["head", "tail"] as const).map((use) => (art[use] ? `<div class="${use}piece">${image(use)}</div>\n` : ""));
  const { headPlace } = options.page ?? DEFAULT_ORNAMENTS;
  const heading = (title: string, subtitle: string) => {
    // Marked by class, since Paged.js weakens rules about what comes next.
    const closer = subtitle ? " with-subtitle" : "";
    const under = subtitle ? `\n<p class="chapter-subtitle">${escapeHtml(subtitle)}</p>` : "";
    if (!head) return `<h1${subtitle ? ` class="with-subtitle"` : ""}>${escapeHtml(title)}</h1>${under}`;
    if (headPlace === "on") {
      // Each title's box is as wide as it needs to stay on one line, up to the width of the page's text.
      const page = options.page ?? DEFAULT_PAGE;
      const fit = titledFit(art.head!, title, size, page);
      const behind = blurred && page.headAlign !== "center" ? ` style="background-position: ${fit.x} center, 0 0"` : "";
      return `<div class="titled-headpiece${closer}" style="width: ${fit.room}em">${image("head")}<h1><span${behind}>${escapeHtml(title)}</span></h1></div>${under}`;
    }
    if (headPlace === "above") return `<h1 class="over-headpiece${closer}">${escapeHtml(title)}</h1>${under}\n${subtitle ? head.replace(`"headpiece"`, `"headpiece below-subtitle"`) : head}`;
    return `${head}<h1 class="under-headpiece${closer}">${escapeHtml(title)}</h1>${under}`;
  };
  const blurred = art.head && headPlace === "on" && options.page?.headBack === "blur" ? artUrl(artSvg(blurredArt(art.head))) : "";
  const scene = `<p class="scene">${image("scene") || (options.page ? sceneText(options.page) : "* * *") || "&nbsp;"}</p>`;
  const frontHtml = front
    .map((page) =>
      page.maps
        ? mapSections(page.maps, size)
        : page.contents
        ? `<section class="front-page contents"><h1>${escapeHtml(page.contents.heading)}</h1>${page.contents.acts
            .map(
              (act) =>
                `${page.contents!.acts.length > 1 ? `<p class="contents-act">${escapeHtml(act.title)}</p>` : ""}${act.chapters
                  .map((chapter) => {
                    const href = `#${chapterAnchor(chapter.id)}`;
                    return `<p class="contents-chapter"><a href="${href}"><span class="toc-t">${escapeHtml(chapter.title)}</span><span class="toc-pg" data-for="${chapterAnchor(chapter.id)}"></span></a></p>`;
                  })
                  .join("")}`,
            )
            .join("\n")}</section>\n`
        : `<section class="front-page ${page.id}"${logoRoom(page)}>${page.paragraphs.map((text) => `<p>${lines(text)}</p>`).join("\n")}${logoImage(page)}</section>\n`,
    )
    .join("");
  const articles = chapters
    .map((chapter, index) => {
      const { notes, mark } = noteCounter((number) => `<sup class="note-ref">${number}</sup>`, (picture) => pictureHtml(picture, size, options.pictures?.[picture.src], "span"));
      const blocks = chapter.blocks
        .map((block, at) => {
          if (block.type === "scene") return scene;
          if (block.type === "picture") return pictureHtml(block, size, options.pictures?.[block.src]);
          const html = inlinesToHtml(block.inlines, false, mark);
          if (block.type === "quote") return `<blockquote><p>${html}</p></blockquote>`;
          if (isBoxLine(block)) return `<p class="${boxClass(block)}">${boxWords(html, block.sender)}</p>`;
          if (block.type === "verse") return `<p class="${verseClass(block)}">${html}</p>`;
          // Marked by class, not by a "p.scene + p" rule: Paged.js rewrites sibling rules into weaker ones that lose.
          if (!block.opening) return chapter.blocks[at - 1]?.type === "scene" ? `<p class="after-scene">${html}</p>` : `<p>${html}</p>`;
          const letter = initialOf(block.inlines.map((inline) => ("text" in inline ? inline.text : "")).join(""));
          return `<p class="chapter-open"${letter ? ` data-initial="${escapeHtml(letter)}"` : ""}>${html}</p>`;
        })
        .join("\n");
      // Only prologues numbered in roman numerals take the prologue's own page style.
      const prologue = options.pages ? options.pages.romanIds.includes(chapter.id) : isPrologueTitle(chapter.title);
      const { subtitle, quote, source } = openingOf(chapter);
      const epigraph = quote.length ? `\n<div class="epigraph"><p>${lines(quote.join("\n"))}</p>${source ? `<p class="epigraph-source">${escapeHtml(source)}</p>` : ""}</div>` : "";
      const pageOne = options.pages?.pageOneId ? chapter.id === options.pages.pageOneId : index === 0;
      const classes = ["chapter", front.length && index === 0 ? "opens-right" : "", prologue ? "prologue" : "", pageOne ? "page-one" : ""].filter(Boolean).join(" ");
      // After front pages, chapter one opens on a right-hand page.
      return `<article class="${classes}" id="${chapterAnchor(chapter.id)}" data-chapter="${escapeHtml(chapter.id)}">${heading(chapter.title, subtitle)}${epigraph}\n${blocks}${tail && `\n${tail}`}${notes.map((note, at) => `\n<p class="footnote${at ? "" : " first"}"><span class="note-number">${at + 1}</span> ${inlinesToHtml(note)}</p>`).join("")}</article>`;
    })
    .join("\n");
  const backHtml = back
    .map((page, index) => {
      const heading = page.heading ? `<h2>${escapeHtml(page.heading)}</h2>\n` : "";
      const link = page.link ? `<p class="book-link"><a href="${escapeHtml(page.link.href)}">${escapeHtml(page.link.label)}</a></p>` : "";
      const terms = (page.terms ?? []).map(({ term, say, definition }) => `<p class="term"><b>${escapeHtml(term)}</b>${say ? ` (${escapeHtml(say)})` : ""}${definition ? `\u2002${escapeHtml(definition)}` : ""}</p>`).join("\n");
      return `\n<section class="back-page ${page.id}${index === 0 ? " opens-right" : ""}">${heading}${page.paragraphs.map((text) => `<p>${lines(text)}</p>`).join("\n")}${terms}${(page.sections ?? []).map(sectionHtml).join("\n")}${link}</section>`;
    })
    .join("");
  // The writer's own message designs, those this book uses.
  const looks = new Set(chapters.flatMap(({ blocks }) => blocks.flatMap((block) => (isBoxLine(block) && block.look) || [])));
  const drawn = ownBoxCss(BOX_PRINT, [...looks].flatMap((look) => heldBox(look) ?? []));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(title)}</title>
<style>
${printCss(size, options)}${drawn && `\n${drawn}`}${art.head && headPlace === "on" ? `\n${titledCss(art.head, size, options.page ?? DEFAULT_PAGE, blurred)}` : ""}
</style>
</head>
<body>
<div class="book-print" data-headers="${options.headers ?? "chapter"}">
<h1 class="book">${escapeHtml(title)}</h1>
${frontHtml}${articles}${backHtml}
</div>
</body>
</html>`;
}

/** The text column of a printed page, in em: the page less its margins (see @page below). */
function textColumn(size: string): number {
  return ((Number.parseFloat(size) - 1.45) * 72) / 11;
}

const headingEm = (value: number) => `${Math.round((value / HEADING_SIZE) * 1000) / 1000}em`;

/**
 * Where one title goes on its headpiece: how wide its box is, in em, and where
 * the blurred copy of the art lines up behind the words when they are not centered.
 */
function titledFit(head: Art, title: string, size: string, page: PageStyle): { room: number; x: string } {
  const column = textColumn(size);
  const wide = Math.min(head.em, column);
  const room = Math.round(titleRoom({ ...head, em: wide }, title, fontById(page.font).stack, column) * 1000) / 1000;
  const inset = 0.6 + (room - wide) / 2;
  const x = page.headAlign === "left" ? headingEm(-inset) : page.headAlign === "right" ? `calc(100% + ${headingEm(inset)})` : "center";
  return { room, x };
}

/** A title on top of its headpiece: both in one box, centered on each other, with the art cleared or blurred behind the words. */
function titledCss(head: Art, size: string, { headBack }: PageStyle, blurred: string): string {
  const wide = Math.min(head.em, textColumn(size));
  // Centered here; a title lined up left or right gets its own place for the blur, beside it.
  const back = headBack === "none" ? "" : ` background: ${blurred ? `url("${blurred}") center center / ${headingEm(wide)} auto no-repeat, ` : ""}#fff;`;
  return `.book-print .titled-headpiece { display: grid; align-items: center; max-width: 100%; margin: 0.5in auto 0.45in; break-inside: avoid; break-after: avoid; }
.book-print .titled-headpiece > * { grid-area: 1 / 1; min-width: 0; }
.book-print .titled-headpiece h1 { position: relative; margin: 0; padding: 0 ${headingEm(0.6)}; line-height: 1.25; }
.book-print .titled-headpiece h1 span { display: inline-block; padding: ${headingEm(0.35)} ${headingEm(0.7)}; border-radius: ${headingEm(0.35)};${back} }`;
}

function lines(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br/>");
}

/** A part of the almanac: its name, then its entries, each with any details on lines of their own. */
function sectionHtml({ title, entries }: NonNullable<BookPage["sections"]>[number]): string {
  const entry = ({ term, say, definition, details }: (typeof entries)[number]) =>
    `<p class="term">${[[term && `<b>${escapeHtml(term)}</b>${say ? ` (${escapeHtml(say)})` : ""}`, definition && lines(definition)].filter(Boolean).join("\u2002"), ...(details ?? []).map(({ label, value }) => `<i>${escapeHtml(label)}:</i> ${lines(value)}`)].join("<br/>")}</p>`;
  return `<h3>${escapeHtml(title)}</h3>\n${entries.map(entry).join("\n")}`;
}

/** Each map on a page of its own, as large as the page's text allows. */
function mapSections(maps: NonNullable<BookPage["maps"]>, size: string): string {
  const [width, height] = size.split(" ").map((side) => Number.parseFloat(side));
  return maps
    .filter((map) => map.bytes)
    .map((map) => {
      const room = fitMap(map, width - 1.45, height - 1.7 - (map.name ? 0.5 : 0));
      const name = map.name ? `<h2>${escapeHtml(map.name)}</h2>` : "";
      return `<section class="front-page maps">${name}<figure><img src="data:image/jpeg;base64,${base64(map.bytes!)}" alt="${escapeHtml(mapAlt(map))}" style="width: ${room.width}in; height: ${room.height}in"/></figure></section>\n`;
    })
    .join("");
}

/** Print line spacing: screen spacing tightened toward book norms (about 1.3–1.5). */
export function printLeading(screen: number): number {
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
  @top-center { content: ${options.headers === "none" ? "none" : "string(running)"}; font-size: 8.5pt; font-variant: small-caps; letter-spacing: 0.05em; color: ${INK}; }
  @bottom-center { content: counter(page); font-size: 9pt; color: ${INK}; }
}
@page :left { margin-left: 0.6in; margin-right: 0.85in; }
@page :right { margin-left: 0.85in; margin-right: 0.6in; }
${options.headers === "both" ? "@page :left { @top-center { content: string(book); } }\n" : ""}@page:first { @top-center { content: none; } @bottom-center { content: none; } }
/* Chapter-opening pages carry no running head, as in printed books. */
@page chapter:first { @top-center { content: none; } }
@page front { @top-center { content: none; } @bottom-center { content: none; } }
@page back { @top-center { content: none; } }
@page :blank { @top-center { content: none; } @bottom-center { content: none; } }
.book-print { font-family: ${body}; font-size: 11pt; color: ${INK}; background: #fff; }
.book-print h1.book, h1.book { break-after: page; text-align: center; margin-top: 35vh; font-size: 22pt; font-weight: 600; string-set: running content(), book content(); }
.book-print article.chapter, article.chapter { break-before: page; page: chapter; }
.book-print article.chapter.opens-right, article.chapter.opens-right { break-before: right; }
.book-print .front-page, .front-page { break-before: page; page: front; }
.book-print .front-page.dedication, .front-page.dedication { break-before: right; padding-top: ${Math.round(pageHeight * 0.22 * 100) / 100}in; }
/* A logo under the text takes its room from the space above, so the page still holds everything. */
.book-print .front-page.copyright { padding-top: max(0in, calc(${copyrightDrop}in - var(--logo-room, 0in))); }
.book-print .front-page.copyright p.logo { margin: 1.1em 0 0; line-height: 0; }
.book-print .front-page.copyright img.logo { display: block; }
.book-print .back-page, .back-page { break-before: page; page: back; }
.book-print .back-page.opens-right, .back-page.opens-right { break-before: right; }
.book-print h1, article.chapter h1 { string-set: running content(); text-align: ${page.headAlign}; font-weight: 600; font-size: 16pt; margin: 1.1in 0 0.45in; color: ${INK}; }
.book-print p { font-size: 1em; line-height: ${printLeading(page.leading)}; margin: 0${indented ? "" : " 0 0.7em"}; text-indent: ${indented ? `${page.indent}em` : "0"}; text-align: ${justify ? "justify" : "left"}; hyphens: ${hyphens}; orphans: 2; widows: 2; color: ${INK}; }
.book-print p.chapter-open${indented && page.flushOpening ? ", .book-print p.after-scene" : ""} { text-indent: 0; }
${page.leadIn ? ".book-print p.chapter-open::first-line { font-variant-caps: small-caps; letter-spacing: 0.03em; }" : ""}
${dropCap}
.book-print .front-page p { text-indent: 0; hyphens: manual; }
.book-print .front-page.copyright p { font-size: 8.5pt; line-height: 1.45; text-align: left; margin: 0 0 0.8em; }
.book-print .front-page.dedication p { font-style: italic; text-align: center; line-height: 1.6; margin: 0 0 1em; }
.book-print .front-page.maps h2 { text-align: center; font-weight: 600; font-size: 13pt; line-height: 1.3; margin: 0 0 0.2in; color: ${INK}; }
.book-print .front-page.maps figure { margin: 0; break-inside: avoid; }
.book-print .front-page.maps img { display: block; margin: 0 auto; }
.book-print .front-page.contents { padding-top: 1.1in; }
.book-print .front-page.contents h1 { text-align: center; font-size: 16pt; font-weight: 600; margin: 0 0 1.1em; }
.book-print .front-page.contents p { text-align: left; margin: 0 0 0.35em; }
.book-print .front-page.contents p.contents-act { font-weight: 600; margin: 0.9em 0 0.35em; }
.book-print .front-page.contents a { display: flex; justify-content: space-between; gap: 1em; color: inherit; text-decoration: none; }
.book-print .front-page.contents .toc-pg { flex: none; min-width: 2.2em; text-align: right; font-variant-numeric: lining-nums tabular-nums; }
${options.pages?.romanPrologue ? `.book-print article.chapter.prologue { page: prologue; }
@page prologue { @top-center { content: none; } @bottom-center { content: counter(page, lower-roman); font-style: italic; font-size: 9pt; color: ${INK}; } }` : ""}
.book-print .back-page h2 { text-align: center; font-weight: 600; font-size: 15pt; line-height: 1.3; margin: 1in 0 0.4in; color: ${INK}; }
.book-print .back-page p { text-indent: 0; margin: 0 0 0.8em; hyphens: manual; }
.book-print .back-page.website p, .book-print .back-page.works p { text-align: center; line-height: 1.7; }
.book-print .back-page.works p { font-style: italic; }
.book-print .back-page p.term { margin: 0 0 0.55em 1.2em; text-indent: -1.2em; text-align: left; break-inside: avoid; }
.book-print .back-page h3 { font-weight: 600; font-size: 12pt; line-height: 1.3; margin: 1.3em 0 0.6em; break-after: avoid; color: ${INK}; }
.book-print .back-page.almanac p.term { break-inside: auto; }
.book-print .back-page p.book-link { text-align: center; }
.book-print .back-page a { color: ${INK}; text-decoration: none; }
.book-print p.scene { text-align: center; text-indent: 0; margin: 0.9em 0; font-family: "${SCENE_FONT.family}", ${body}; }
/* Ornaments are sized in em and never wider than the text, so none can reach into the margins or over the words. */
.book-print img.ornament { display: block; margin: 0 auto; max-width: 100%; height: auto; }
.book-print .headpiece { margin: 0.5in 0 0; break-after: avoid; }
.book-print h1.under-headpiece { margin-top: 0.3in; }
.book-print h1.over-headpiece { margin-top: 0.5in; margin-bottom: 0.3in; break-after: avoid; }
.book-print h1.over-headpiece + .headpiece { margin: 0 0 0.45in; }
.book-print .picture { display: block; margin: 0.8em auto; text-indent: 0; break-inside: avoid; }
.book-print .picture img { display: block; width: 100%; height: auto; }
.book-print .picture.left { float: left; clear: both; margin: 0.35em 1em 0.35em 0; }
.book-print .picture.right { float: right; clear: both; margin: 0.35em 0 0.35em 1em; }
.book-print .picture.center { clear: both; }
.book-print :is(.tailpiece, p.footnote.first, .box) { clear: both; }
.book-print .tailpiece { margin: 1.6em 0 0; break-inside: avoid; break-before: avoid; }
.book-print h1.with-subtitle { margin-bottom: 0.1in; }
.book-print .titled-headpiece.with-subtitle { margin-bottom: 0.15in; }
.book-print p.chapter-subtitle { text-align: ${page.headAlign}; text-indent: 0; font-size: 12pt; line-height: 1.3; margin: 0 0 0.4in; hyphens: manual; break-after: avoid; }
.book-print .headpiece.below-subtitle { margin: -0.15in 0 0.45in; }
.book-print .epigraph { margin: 0 0.45in 0.4in; break-inside: avoid; break-after: avoid; }
.book-print .epigraph p { text-indent: 0; text-align: left; font-style: italic; hyphens: manual; margin: 0; }
.book-print .epigraph p.epigraph-source { font-style: normal; text-align: right; margin-top: 0.35em; }
.book-print blockquote { margin: 0.7em 1.2em; }
.book-print blockquote p { text-indent: 0; font-style: italic; text-align: left; }
/* A chapter's footnotes, listed at its end. The number in the text must not push the lines apart. */
.book-print sup.note-ref { font-size: 0.68em; line-height: 0; vertical-align: baseline; position: relative; top: -0.45em; font-style: normal; font-weight: 400; }
.book-print p.footnote { font-size: 0.82em; line-height: 1.4; text-indent: 0; padding-left: 1.6em; margin: 0 0 0.35em; text-align: left; }
.book-print p.footnote.first { margin-top: 2.2em; padding-top: 0.8em; border-top: 0.5pt solid ${INK}; break-before: auto; }
.book-print p.footnote .note-number { display: inline-block; width: 1.6em; margin-left: -1.6em; }
.book-print p.verse { display: flow-root; margin: 0 1.5em 0 2em; padding-left: 1em; text-indent: -1em; text-align: left; hyphens: manual; }
.book-print p.verse.center { margin: 0 1.5em; padding: 0; text-indent: 0; text-align: center; }
.book-print p.verse.right { margin: 0 1.5em; padding: 0; text-indent: 0; text-align: right; }
.book-print p.verse.start { margin-top: 0.8em; }
.book-print p.verse.end { margin-bottom: 0.8em; }
.book-print p.box { text-indent: 0; text-align: left; }
/* The point under each bubble: a triangle in ink, and a white one over it that opens the bubble's edge. Borders, since a printer may leave backgrounds out. */
.book-print p.box-text::before, .book-print p.box-text::after { content: ""; position: absolute; top: 100%; left: 1.2em; width: 0; height: 0; border: 0 solid transparent; border-top: 0.5em solid ${INK}; border-right-width: 0.8em; }
.book-print p.box-text::after { margin: -0.7pt 0 0 0.5pt; border-top-color: #fff; border-top-width: calc(0.5em - 0.4pt); border-right-width: calc(0.8em - 1pt); }
.book-print p.box-text.right::before, .book-print p.box-text.right::after { left: auto; right: 1.2em; border-right-width: 0; border-left-width: 0.8em; }
.book-print p.box-text.right::after { margin: -0.7pt 0.5pt 0 0; border-left-width: calc(0.8em - 1pt); }
.book-print p.box-text { position: relative; width: fit-content; max-width: 78%; box-sizing: border-box; margin: 0 auto 0.75em 1.2em; padding: 0.25em 0.85em; border: 0.5pt solid ${INK}; border-radius: 1em; break-inside: avoid; }
.book-print p.box-text.square { border-radius: 0.15em; }
.book-print p.box-text.panel { width: auto; max-width: none; margin-right: 3em; padding: 0.45em 0.85em 0.5em; border-width: 0.75pt; border-radius: 0.15em; }
.book-print p.box-text.panel .sender { display: block; }
.book-print p.box-text.round { border-radius: 1em; }
.book-print p.box-text.plain::before, .book-print p.box-text.plain::after { content: none; }
.book-print p.box-text.caret { width: auto; max-width: none; margin-right: 3em; padding: 0.55em 1.5em 0.6em; border-width: 1.25pt; border-radius: 0; }
.book-print p.box-text.caret.round { border-radius: 0.7em; }
/* A gap in the border, and a caret that starts on the line and points in. White, as the paper is. */
.book-print p.box-text.caret:not(.plain)::before { content: ""; top: 0.35em; left: -1.75pt; width: 2.25pt; height: 1.6em; border: 0; background: #fff; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
.book-print p.box-text.caret:not(.plain)::after { content: ">"; top: 0.35em; left: -1.25pt; width: auto; height: auto; margin: 0; border: 0; font: 600 1.35em/1.2 Arial, sans-serif; }
.book-print p.box-text.caret.right:not(.plain)::before { left: auto; right: -1.75pt; }
.book-print p.box-text.caret.right:not(.plain)::after { content: "<"; left: auto; right: -1.25pt; }
.book-print p.box-text.right { margin-left: auto; margin-right: 1.2em; }
.book-print p.box-text.panel.right { margin-left: 3em; margin-right: 1.2em; }
.book-print p.box-text.caret.right { margin-left: 3em; }
${boxArtCss(BOX_PRINT)}
.book-print p.box-letter { margin: 0 2em 0.5em; }
.book-print p.box-letter.bordered { margin: 0 1.6em; padding: 0 1.2em 0.4em; border: double ${INK}; border-width: 0 2.5pt; }
.book-print p.box-letter.bordered.start { padding-top: 0.8em; border-top-width: 2.5pt; }
.book-print p.box-letter.bordered.end { padding-bottom: 0.8em; border-bottom-width: 2.5pt; }
.book-print p.box-system { margin: 0 1.2em; padding: 0 0.9em 0.15em; border: solid ${INK}; border-width: 0 0.75pt; }
.book-print p.box-system.start { padding-top: 0.55em; border-top-width: 0.75pt; }
.book-print p.box-system.end { padding-bottom: 0.6em; border-bottom-width: 0.75pt; }
.book-print p.box.start { margin-top: 0.9em; }
.book-print p.box.end { margin-bottom: 0.9em; }`;
}

/** The logo under the copyright text, at its printed size. */
function logoImage(page: BookPage): string {
  if (!page.logo?.bytes) return "";
  const { width, height } = logoInches(page.logo);
  return `<p class="logo"><img class="logo" src="data:image/png;base64,${base64(page.logo.bytes)}" alt="${escapeHtml(page.logo.name)}" style="width: ${width}in; height: ${height}in"/></p>`;
}

function logoRoom(page: BookPage): string {
  if (!page.logo?.bytes) return "";
  // The logo, and the line of space above it.
  return ` style="--logo-room: ${Math.round((logoInches(page.logo).height + 0.2) * 100) / 100}in"`;
}

function base64(bytes: Uint8Array): string {
  let text = "";
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}
