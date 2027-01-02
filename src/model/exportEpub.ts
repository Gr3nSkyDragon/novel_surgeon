import JSZip from "jszip";
import { boxWords, tableHtml, sceneClass, isBoxLine, noteCounter, verseClass, type BookBlock, type BookChapter } from "./book";
import { pictureClass, readPicture, type Picture as TextPicture } from "./pictures";
import { INK } from "./exportPrint";
import type { FaceStyle, TextFile } from "./types";
import { logoInches, type BookPage } from "./frontPages";
import { mapAlt } from "./maps";
import { openingOf } from "./openings";
import { allArt, artOf, isAiArt } from "./boxArt";
import { boxName, escapeHtml, inlinesText, inlinesToHtml, isOwn } from "./markdown";
import { titledArt } from "./headings";
import { SCENE_FONT, artPng, needsSceneFont, sceneText, type Art, type BookArt, type OrnamentUse } from "./ornaments";
import { isRtl, languageCss, languageIndent, mirrorCss } from "./bookLanguage";
import { DEFAULT_ACCESSIBILITY, isSeriesNumber, type EbookInfo } from "./ebook";
import { DEFAULT_PAGE, dropLetter, dropSpace, fontById, initialOf, type PageStyle } from "./pageStyle";

/** Line height of the body text, in em. The drop cap is measured against it. */
const LEADING = 1.45;
/** Where the first line's baseline and capitals fall in an ordinary serif, in em. */
const BASELINE = 1.065;
const CAPITAL = 0.68;

const STYLE = `body { margin: 0; padding: 0; }
p { font-size: 1em; line-height: ${LEADING}; text-indent: 1.2em; margin: 0 0 0.2em; }
p.chapter-open, p.scene, blockquote p { text-indent: 0; }
h1 { font-size: 1.4em; font-weight: 600; text-align: center; margin: 2em 0 1.4em; line-height: 1.2; }
h1.under-headpiece { margin-top: 0.8em; }
h1.over-headpiece { margin: 1.2em 0 0.8em; page-break-after: avoid; break-after: avoid; }
h1.on-headpiece { margin: 0.9em 0 1em; text-align: center; page-break-after: avoid; break-after: avoid; }
h1.with-subtitle { margin-bottom: 0.4em; }
p.chapter-subtitle { text-align: center; text-indent: 0; font-size: 1.1em; margin: 0 0 1.6em; line-height: 1.3; page-break-after: avoid; break-after: avoid; }
div.epigraph { margin: 0 2em 2em; page-break-inside: avoid; break-inside: avoid; }
div.epigraph p { text-indent: 0; font-style: italic; text-align: left; margin: 0; }
div.epigraph p.epigraph-source { font-style: normal; text-align: right; margin: 0.4em 0 0; }
blockquote { margin: 0.6em 1.2em; }
p.verse { overflow: hidden; margin: 0 1.5em 0 2em; padding-left: 1em; text-indent: -1em; text-align: left; hyphens: manual; }
p.verse.center { margin: 0 1.5em; padding: 0; text-indent: 0; text-align: center; }
p.verse.right { margin: 0 1.5em; padding: 0; text-indent: 0; text-align: right; }
p.verse.start { margin-top: 0.8em; }
p.verse.end { margin-bottom: 0.8em; }
blockquote.text, blockquote.letter, blockquote.system { margin: 1em 1.2em; clear: both; }
blockquote.text p { margin: 0 20% 0.9em 0; padding: 0.35em 0.8em; border: 1px solid; text-align: left; page-break-inside: avoid; break-inside: avoid; }
blockquote.text p.right { margin: 0 0 0.9em 20%; }
blockquote.letter { margin: 1em 2em; }
blockquote.letter p { margin: 0 0 0.6em; text-align: left; }
blockquote.system { padding: 0.6em 0.9em; border: 1px solid; }
blockquote.system p { margin: 0 0 0.2em; text-align: left; }
table { width: 100%; margin: 1em 0; border-collapse: collapse; font-size: 0.95em; line-height: 1.35; clear: both; }
blockquote table { margin: 0.5em 0; }
th, td { padding: 0.3em 0.5em; border: 1px solid; text-align: left; vertical-align: top; text-indent: 0; }
th { font-weight: bold; }
tr { page-break-inside: avoid; break-inside: avoid; }
th.center, td.center { text-align: center; }
th.right, td.right { text-align: right; }
@media (max-width: 26em) {
  table.wide, table.wide tbody, table.wide tr, table.wide td { display: block; }
  table.wide thead { display: none; }
  table.wide tr { margin: 0 0 0.8em; border: 1px solid; }
  table.wide td, table.wide td.center, table.wide td.right { border: 0; text-align: left; }
  table.wide td[data-label]::before { content: attr(data-label) ": "; font-weight: bold; }
}
sup { font-size: 0.7em; line-height: 0; }
a.note-ref { text-decoration: none; }
section.footnotes { margin-top: 2em; padding-top: 0.8em; border-top: 1px solid; font-size: 0.85em; }
section.footnotes p { text-indent: 0; margin: 0 0 0.5em; }
p.scene { text-align: center; text-indent: 0; margin: 1em 0; }
div.headpiece { text-align: center; margin: 1.2em 0 0; page-break-after: avoid; break-after: avoid; }
div.tailpiece { text-align: center; margin: 1.8em 0 0; page-break-before: avoid; break-before: avoid; page-break-inside: avoid; break-inside: avoid; }
div.ending { page-break-inside: avoid; break-inside: avoid; }
.picture { display: block; text-align: center; text-indent: 0; page-break-inside: avoid; break-inside: avoid; }
.picture img { width: 100%; height: auto; }
.picture.center { margin: 1em auto; clear: both; }
.picture.left { float: left; clear: both; margin: 0.3em 1em 0.8em 0; }
.picture.right { float: right; clear: both; margin: 0.3em 0 0.8em 1em; }
.picture.left.apart { float: none; margin: 1em auto 1em 0; }
.picture.right.apart { float: none; margin: 1em 0 1em auto; }
p.scene { clear: both; }
p.scene.beside { clear: none; }
div.own { clear: both; page-break-before: always; break-before: page; page-break-after: always; break-after: page; }
div.own img { width: auto; max-width: 100%; max-height: 95vh; }
div.tailpiece, section.footnotes { clear: both; }
img.ornament { height: auto; max-width: 100%; }
div.copyright p { font-size: 0.85em; text-indent: 0; margin: 0 0 0.9em; }
div.copyright p.logo { margin: 1.4em 0 0; }
img.logo { height: auto; max-width: 45%; }
div.dedication { margin-top: 25%; }
div.dedication p { font-style: italic; text-align: center; text-indent: 0; margin: 0 0 1em; }
div.contents p { text-indent: 0; margin: 0 0 0.35em; }
div.contents p.contents-act { font-weight: 600; margin-top: 0.9em; }
div.contents a { color: inherit; text-decoration: none; }
div.back-page p { text-indent: 0; margin: 0 0 0.8em; }
div.website p, div.works p, div.back-page p.book-link { text-align: center; }
div.works p { font-style: italic; }
div.map { text-align: center; page-break-inside: avoid; break-inside: avoid; }
div.map + div.map { page-break-before: always; break-before: page; }
div.map h1 { margin: 0.4em 0 0.8em; }
div.map img { max-width: 100%; max-height: 88vh; height: auto; width: auto; }
div.almanac h2, div.lexicon h2 { font-size: 1.15em; margin: 1.6em 0 0.7em; text-align: left; page-break-after: avoid; break-after: avoid; }
div.glossary p.term, div.almanac p.term, div.lexicon p.term { margin: 0 0 0.6em 1.2em; text-indent: -1.2em; text-align: left; }
`;

export type EpubOptions = {
  /** Copyright page, dedication: placed between the title page and chapter one. */
  front?: BookPage[];
  /** About the author, website, other works: placed after the last chapter. */
  back?: BookPage[];
  author?: string;
  /** Its identifier, language, description and series. */
  info?: EbookInfo;
  /** The book's page style: its drop cap and scene breaks carry over. */
  page?: PageStyle;
  /** Accent color, for drop caps set to use it. */
  accent?: string;
  /** The ornaments the page style asks for, loaded beforehand. */
  art?: BookArt;
  /** The drop cap's font file, if its face is one of ours. */
  dropFont?: Uint8Array;
  /** The scene marks font, for a book whose scene break is one of the typed marks. */
  sceneFont?: Uint8Array;
  /** The text's typeface, if it isn't the computer's own. */
  textFont?: TextFile[];
  /** The ebook cover, a JPEG at Kindle's size. */
  cover?: Uint8Array;
  /** The pictures in the chapters, by their paths. One that isn't here is left out. */
  pictures?: Record<string, Uint8Array>;
  /** Draws an ornament as a PNG. Tests run without a browser and pass their own. */
  draw?: (art: Art) => Promise<Uint8Array>;
};

/** Drawings can't be trusted to an ebook, so each is a plain box of the nearest kind. */
const PLAIN = {
  round: "border-radius: 0.9em;",
  square: "border-radius: 0.15em;",
  rules: "border-width: 1px 0; border-radius: 0;",
  bar: "border-width: 0 0 0 4px; border-radius: 0;",
};
const artCss = (looks: Set<string>) =>
  allArt()
    .filter(({ id }) => looks.has(id))
    .map(({ id, plain, tag }) => `blockquote.${id} p { ${PLAIN[plain]} }\n${plain === "bar" ? `blockquote.${id} p.right { border-width: 0 4px 0 0; }\n` : ""}${tag ? `blockquote.${id} b.sender { display: block; }\n` : ""}`)
    .join("");
const SCENE_CSS = `@font-face { font-family: "${SCENE_FONT.family}"; src: url("fonts/${SCENE_FONT.file}"); }
p.scene { font-family: "${SCENE_FONT.family}", serif; }
`;

type Picture = { file: string; html: string };
type Page = (title: string, body: string) => string;
type Parts = { pictures: Partial<Record<OrnamentUse, Picture>>; scene: string; dropCap: boolean; /** Titles drawn onto their headpieces, by chapter. */ titles: Map<string, string>; above: boolean; /** Where each of the chapters' pictures is in the file. */ inText: Map<string, string> };

export async function buildEpub(title: string, chapters: BookChapter[], options: EpubOptions = {}): Promise<Uint8Array> {
  const { front = [], back = [], author = "", art = {}, dropFont, sceneFont, textFont = [], cover, draw = artPng } = options;
  const info = options.info ?? {};
  const xhtml = (name: string, body: string) => xhtmlPage(name, body, info.language || "en");
  const page = options.page ?? { ...DEFAULT_PAGE, dropCap: "drop" as const };
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file("META-INF/container.xml", containerXml());
  const oebps = zip.folder("OEBPS");
  if (!oebps) throw new Error("Could not build the EPUB.");

  const pictures: Parts["pictures"] = {};
  const images: string[] = [];
  const addPicture = async (piece: Art, name: string, alt = ""): Promise<Picture> => {
    const file = `images/${name}.png`;
    images.push(file);
    oebps.file(file, await draw(piece));
    // A share of the line, not a fixed size, so no screen is ever too narrow for it.
    const share = Math.min(100, Math.round((piece.em / 30) * 1000) / 10);
    return { file, html: `<img class="ornament" src="${file}" alt="${escapeHtml(alt)}" style="width: ${share}%"/>` };
  };
  // E-readers can't be relied on to lay text over a picture, so a title on its headpiece is drawn into it.
  const onArt = page.headPlace === "on" ? art.head : undefined;
  for (const piece of Object.values(art)) if (piece !== onArt) pictures[piece.use] = await addPicture(piece, `${piece.use}piece`);
  const titles = new Map<string, string>();
  const inText = new Map<string, string>();
  if (onArt) {
    for (const [index, chapter] of chapters.entries()) {
      const { art: drawn } = titledArt(onArt, chapter.title, page, fontById(page.font).stack, INK, true);
      titles.set(chapter.id, (await addPicture(drawn, `heading-${String(index + 1).padStart(3, "0")}`, chapter.title)).html);
    }
  }
  const parts: Parts = { pictures, scene: pictures.scene?.html ?? (escapeHtml(sceneText(page)) || "&#160;"), dropCap: page.dropCap !== "off", titles, above: page.headPlace === "above", inText };
  // On lines of their own, and inside paragraphs.
  const placed = chapters.flatMap((chapter) => chapter.blocks).flatMap((block) => (block.type === "picture" ? [block] : "inlines" in block ? block.inlines.flatMap(({ note }) => (note && readPicture(note)) || []) : []));
  for (const { src } of placed) {
    const bytes = inText.has(src) ? undefined : options.pictures?.[src];
    if (!bytes) continue;
    const file = `images/picture-${inText.size + 1}.${src.split(".").pop()}`;
    inText.set(src, file);
    images.push(file);
    oebps.file(file, bytes);
  }
  const letters = parts.dropCap ? [...new Set(chapters.map(openingLetter).filter(Boolean))] : [];
  const embedded = dropFont && letters.length > 0 ? dropFont : undefined;
  if (embedded) oebps.file("fonts/dropcap.ttf", embedded);
  // Most e-readers have no font with fleurons or florettes, so the mark brings its own.
  const marks = sceneFont && needsSceneFont(page) && chapters.some((chapter) => chapter.blocks.some((block) => block.type === "scene")) ? sceneFont : undefined;
  if (marks) oebps.file(`fonts/${SCENE_FONT.file}`, marks);
  const text = textFont.map(({ style, bytes }) => ({ style, kind: fontKind(bytes), bytes }));
  for (const { style, kind, bytes } of text) oebps.file(`fonts/text-${style}.${kind}`, bytes);
  // Named in the manifest and given no page of its own: Kindle shows it as the cover, and would show a page of it a second time.
  if (cover) oebps.file("images/cover.jpg", cover);

  const language = info.language || "en";
  const indent = languageIndent(language);
  const own = `${indent ? `p { text-indent: ${indent}; }\np.chapter-open, p.scene, blockquote p { text-indent: 0; }\n` : ""}${languageCss("body", language)}`;
  oebps.file("style.css", (isRtl(language) ? mirrorCss : String)(STYLE + artCss(new Set(chapters.flatMap(({ blocks }) => blocks.flatMap((block) => (isBoxLine(block) && block.look) || [])))) + (page.headAlign === "center" ? "" : `h1.chapter-title { text-align: ${page.headAlign}; }\np.chapter-subtitle { text-align: ${page.headAlign}; }\n`) + dropCapCss(page, letters, !!embedded, options.accent) + (marks ? SCENE_CSS : "") + textCss(text)) + own);
  oebps.file("title.xhtml", xhtml("title", `<h1>${escapeHtml(title)}</h1>`));
  oebps.file("nav.xhtml", navDocument(title, chapters, front, back, xhtml));
  for (const item of front) {
    const body = item.contents
      ? `<h1>${escapeHtml(item.contents.heading)}</h1>\n${item.contents.acts
          .map((act) => `${item.contents!.acts.length > 1 ? `<p class="contents-act">${escapeHtml(act.title)}</p>` : ""}${act.chapters
            .map((chapter) => {
              const index = chapters.findIndex((item) => item.id === chapter.id);
              const href = index >= 0 ? `${chapterFile(index)}.xhtml` : "";
              return href ? `<p><a href="${href}">${escapeHtml(chapter.title)}</a></p>` : `<p>${escapeHtml(chapter.title)}</p>`;
            })
            .join("\n")}`)
          .join("\n")}`
      : [...item.paragraphs.map((text) => `<p>${lines(text)}</p>`), logoHtml(item)].filter(Boolean).join("\n");
    if (mapPage(item)) continue;
    const kind = item.id === "copyright" ? "copyright-page" : item.id === "contents" ? "toc" : "dedication";
    oebps.file(`${item.id}.xhtml`, xhtml(item.title, `<div class="${item.id}" epub:type="${kind}">\n${body}\n</div>`));
  }
  /** Each map on a screen of its own. False for a page that has none. */
  function mapPage(item: BookPage): boolean {
    if (!item.maps) return false;
    const drawn = item.maps.flatMap((map, index) => {
      if (!map.bytes) return [];
      const file = `images/${item.id === "maps" ? "map" : item.id}-${index + 1}.jpg`;
      images.push(file);
      oebps!.file(file, map.bytes);
      return [`<div class="map">${map.name ? `<h1>${escapeHtml(map.name)}</h1>` : ""}<img src="${file}" alt="${escapeHtml(mapAlt(map))}"/></div>`];
    });
    oebps!.file(`${item.id}.xhtml`, xhtml(item.title, drawn.join("\n")));
    return true;
  }
  function logoHtml(item: BookPage): string {
    if (!item.logo?.bytes) return "";
    const file = "images/publisher-logo.png";
    if (!images.includes(file)) {
      images.push(file);
      oebps!.file(file, item.logo.bytes);
    }
    // An em is about a sixth of an inch at a reader's usual size.
    const width = Math.round(logoInches(item.logo).width * 6 * 10) / 10;
    return `<p class="logo"><img class="logo" src="${file}" alt="${escapeHtml(item.logo.name)}" style="width: ${width}em"/></p>`;
  }
  chapters.forEach((chapter, index) => {
    oebps.file(`${chapterFile(index)}.xhtml`, chapterDocument(chapter, parts, xhtml));
  });
  for (const item of back) {
    if (mapPage(item)) continue;
    const body = [
      item.heading && `<h1>${escapeHtml(item.heading)}</h1>`,
      ...item.paragraphs.map((text) => `<p>${lines(text)}</p>`),
      ...(item.terms ?? []).map((term) => termHtml(term)),
      ...(item.sections ?? []).flatMap((section) => [`<h2>${escapeHtml(section.title)}</h2>`, ...section.entries.map((entry) => termHtml(entry))]),
      item.link && `<p class="book-link"><a href="${escapeHtml(item.link.href)}">${escapeHtml(item.link.label)}</a></p>`,
    ].filter(Boolean);
    oebps.file(`${item.id}.xhtml`, xhtml(item.title, `<div class="back-page ${item.id}">\n${body.join("\n")}\n</div>`));
  }
  oebps.file("content.opf", opf(title, chapters, front, back, author, info, images, { drop: !!embedded, scene: !!marks, text }, !!cover));
  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 9 },
  });
}

/** The letter a chapter opens with, or "" if it opens with a quotation or has no text. */
function openingLetter(chapter: BookChapter): string {
  const block = chapter.blocks.find((item) => "opening" in item && item.opening);
  return block?.type === "paragraph" ? initialOf(block.inlines.map((inline) => inline.text).join("")) : "";
}

/** What kind of font file this is, which also names it. */
function fontKind(bytes: Uint8Array): "ttf" | "otf" | "woff" | "woff2" {
  const start = String.fromCharCode(...bytes.subarray(0, 4));
  return start === "OTTO" ? "otf" : start === "wOFF" ? "woff" : start === "wOF2" ? "woff2" : "ttf";
}

/** Set on the body alone, so that a reader can still choose another. */
const textCss = (files: { style: FaceStyle; kind: string }[]): string =>
  files.length
    ? `${files.map(({ style, kind }) => `@font-face { font-family: "Book Text"; src: url("fonts/text-${style}.${kind}"); font-weight: ${style.startsWith("bold") ? "bold" : "normal"}; font-style: ${style.endsWith("italic") ? "italic" : "normal"}; }`).join("\n")}\nbody { font-family: "Book Text", serif; }\n`
    : "";

function letterClass(letter: string): string {
  return `initial-${letter.codePointAt(0)!.toString(16)}`;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/**
 * E-readers have no initial-letter, so each opening letter gets a size and a
 * place worked out from its font: its top level with the capitals of the first
 * line, its foot on the baseline of the last line it spans.
 */
function dropCapCss(page: PageStyle, letters: string[], embedded: boolean, accent = INK): string {
  if (letters.length === 0) return "";
  const color = page.dropColor === "accent" ? accent : page.dropColor === "custom" ? page.dropHex : null;
  const rules = letters.map((letter) => {
    const { size, ascent, descent, hang, file } = dropLetter(page, letter);
    const below = (page.dropLines - 1) * LEADING;
    const em = round((below + CAPITAL) * size);
    const family = file && embedded ? `"Drop Cap", serif` : "serif";
    const space = round(dropSpace(page, letter) / em);
    const selector = `span.${letterClass(letter)}`;
    if (page.dropCap === "raised") return `${selector} { font-family: ${family}; font-size: ${em}em; line-height: 1; margin: 0 ${space}em 0 ${hang}em; }`;
    const target = below + BASELINE;
    const lean = (ascent - descent) * em;
    // Some readers refuse a line height under 1.2, so the box is that tall, and margins pull the text back around the letter.
    const top = (height: number) => target - height / 2 - lean / 2;
    const tall = 1.2 * em;
    // It must end just short of the last line, or the line after that is pushed aside too.
    const bottom = page.dropLines * LEADING - 0.1 - top(tall) - tall;
    return `${selector} { float: left; font-family: ${family}; font-size: ${em}em; line-height: 1.2; margin: ${round(top(tall) / em)}em ${space}em ${round(bottom / em)}em ${hang}em; }
@media amzn-kf8 { ${selector} { line-height: 1; margin: ${round(top(em) / em)}em ${space}em 0 ${hang}em; } }`;
  });
  return `${embedded ? `@font-face { font-family: "Drop Cap"; src: url("fonts/dropcap.ttf"); }\n` : ""}span.dropcaps { font-weight: ${page.dropBold ? "bold" : "normal"}; font-style: normal;${color ? ` color: ${color};` : ""} }
${rules.join("\n")}
${page.leadIn ? "p.chapter-open::first-line { font-variant: small-caps; }\n" : ""}`;
}

function chapterDocument(chapter: BookChapter, { pictures, scene, dropCap, titles, above, inText }: Parts, xhtml: Page): string {
  const letter = dropCap ? openingLetter(chapter) : "";
  const { notes, mark } = noteCounter((number) => `<sup><a class="note-ref" epub:type="noteref" id="ref-${number}" href="#note-${number}">${number}</a></sup>`, (picture) => {
    if (!picture.own) return pictureHtml(picture, "span");
    // One on a page of its own can't be inside a paragraph, so it follows the one it is in.
    after.push(pictureHtml(picture, "div"));
    return "";
  });
  const after: string[] = [];
  const pictureHtml = (picture: TextPicture, tag: "div" | "span"): string => {
    const file = inText.get(picture.src);
    // On a page of its own it is as large as it can be, whatever its size in print.
    return file ? `<${tag} class="${picture.own ? "picture own" : pictureClass(picture)}"${picture.own ? "" : ` style="width: ${picture.width}%"`}><img src="${file}" alt="${escapeHtml(picture.alt ?? "")}"/></${tag}>` : "";
  };
  const drawn = (block: BookBlock, at: number): string => {
    if (block.type === "scene") return `<p class="${sceneClass(chapter.blocks, at)}">${scene}</p>`;
    if (block.type === "picture") return pictureHtml(block, "div");
    if (block.type === "table") {
      const table = tableHtml(block, (inlines) => inlinesToHtml(inlines, false, mark));
      return `${block.box && block.start ? `<blockquote class="${block.box}">` : ""}${table}${block.box && block.end ? "</blockquote>" : ""}`;
    }
    // A quotation where the styles are dropped, so it is still set in, with its senders in bold.
    if (isBoxLine(block)) return `${block.start ? `<blockquote class="${boxName(block.look && (isOwn(block.look) || (isAiArt(block.look) && !artOf(block.look))) ? { type: block.type } : block)}">` : ""}<p${block.right ? ` class="right"` : ""}>${block.look === "caret" ? `<b>${block.right ? "&lt;" : "&gt;"}</b> ` : ""}${boxWords(inlinesToHtml(block.inlines, false, mark), block.sender)}</p>${block.end ? "</blockquote>" : ""}`;
    const html = inlinesToHtml(block.inlines, block.opening && letter ? `dropcaps ${letterClass(letter)}` : false, mark);
    if (block.type === "quote") return `<blockquote><p>${html}</p></blockquote>`;
    if (block.type === "verse") return `<p class="${verseClass(block)}">${html}</p>`;
    return `<p${block.opening ? ` class="chapter-open"` : ""}>${html}</p>`;
  };
  const parts = chapter.blocks.map((block, at) => [drawn(block, at), ...after.splice(0)].join("\n"));
  const head = pictures.head ? `<div class="headpiece">${pictures.head.html}</div>\n` : "";
  if (pictures.tail) {
    const tail = `<div class="tailpiece">${pictures.tail.html}</div>`;
    // Many readers only honor "keep this together", so a short last paragraph is boxed with the tailpiece. A long one would leave a hole in the page before it.
    const last = chapter.blocks.at(-1);
    const short = last && last.type !== "scene" && last.type !== "picture" && last.type !== "table" && !isBoxLine(last) && inlinesText(last.inlines).length <= 400;
    parts.push(short ? `<div class="ending">${parts.pop()}\n${tail}</div>` : tail);
  }
  if (notes.length) {
    // Readers that can will show each one in a small window over the page instead.
    const list = notes.map((note, at) => `<aside epub:type="footnote" id="note-${at + 1}"><p><a href="#ref-${at + 1}">${at + 1}</a>. ${inlinesToHtml(note)}</p></aside>`);
    parts.push(`<section class="footnotes" epub:type="footnotes">\n${list.join("\n")}\n</section>`);
  }
  const body = parts.join("\n");
  const { subtitle, quote, source } = openingOf(chapter);
  const under = subtitle ? `<p class="chapter-subtitle" epub:type="subtitle">${escapeHtml(subtitle)}</p>\n` : "";
  const epigraph = quote.length ? `<div class="epigraph" epub:type="epigraph"><p>${lines(quote.join("\n"))}</p>${source ? `<p class="epigraph-source">${escapeHtml(source)}</p>` : ""}</div>\n` : "";
  const closer = under ? " with-subtitle" : "";
  const title = (extra: string) => `<h1 class="chapter-title${extra}${closer}">${escapeHtml(chapter.title)}</h1>\n${under}`;
  const onArt = titles.get(chapter.id);
  const heading = onArt ? `<h1 class="on-headpiece${closer}">${onArt}</h1>\n${under}` : !head ? title("") : above ? title(" over-headpiece") + head : head + title(" under-headpiece");
  return xhtml(chapter.title, `${heading}${epigraph}${body}`);
}

/** A glossary or almanac entry: the name in bold, then its definition, then any details on lines of their own. */
function termHtml({ term, say, part, definition, details = [] }: { term: string; say?: string; part?: string; definition: string; details?: { label: string; value: string }[] }): string {
  const head = [term && `<b>${escapeHtml(term)}</b>${say ? ` (${escapeHtml(say)})` : ""}`, part && `<i>${escapeHtml(part)}</i>`, definition && lines(definition)].filter(Boolean).join("\u2002");
  return `<p class="term">${[head, ...details.map(({ label, value }) => `<i>${escapeHtml(label)}:</i> ${lines(value)}`)].join("<br/>")}</p>`;
}

function lines(text: string): string {
  return escapeHtml(text).replace(/\n/g, "<br/>");
}

function chapterFile(index: number): string {
  return `chapter-${String(index + 1).padStart(3, "0")}`;
}

function xhtmlPage(title: string, body: string, language: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escapeHtml(language)}" lang="${escapeHtml(language)}"${isRtl(language) ? ` dir="rtl"` : ""}>
<head>
  <title>${escapeHtml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css"/>
</head>
<body>
${body}
</body>
</html>
`;
}

function navDocument(title: string, chapters: BookChapter[], front: BookPage[], back: BookPage[], xhtml: Page): string {
  const item = (file: string, name: string) => `<li><a href="${file}.xhtml">${escapeHtml(name)}</a></li>`;
  const items = [
    item("title", title),
    ...front.map((page) => item(page.id, page.title)),
    ...chapters.flatMap((chapter, index) => (chapter.omit ? [] : [item(chapterFile(index), chapter.title)])),
    ...back.map((page) => item(page.id, page.title)),
  ];
  return xhtml("Contents", `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>\n${items.join("\n")}\n</ol></nav>`);
}

function opf(title: string, chapters: BookChapter[], front: BookPage[], back: BookPage[], author: string, info: EbookInfo, images: string[], fonts: { drop: boolean; scene: boolean; text: { style: string; kind: string }[] }, cover: boolean): string {
  const text = (id: string, file: string) => `<item id="${id}" href="${file}.xhtml" media-type="application/xhtml+xml"/>`;
  const manifest = [
    `<item id="style" href="style.css" media-type="text/css"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    text("title", "title"),
    ...front.map((item) => text(item.id, item.id)),
    ...chapters.map((_, index) => text(`ch${index + 1}`, chapterFile(index))),
    ...back.map((item) => text(item.id, item.id)),
    ...(cover ? [`<item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>`] : []),
    ...images.map((file, index) => `<item id="art${index + 1}" href="${file}" media-type="image/${file.endsWith(".jpg") ? "jpeg" : file.split(".").pop()}"/>`),
    ...(fonts.drop ? [`<item id="dropcap-font" href="fonts/dropcap.ttf" media-type="font/ttf"/>`] : []),
    ...(fonts.scene ? [`<item id="scene-font" href="fonts/${SCENE_FONT.file}" media-type="font/ttf"/>`] : []),
    ...fonts.text.map(({ style, kind }) => `<item id="text-${style}" href="fonts/text-${style}.${kind}" media-type="font/${kind}"/>`),
  ].join("\n    ");
  const spine = ["title", ...front.map((item) => item.id), ...chapters.map((_, index) => `ch${index + 1}`), ...back.map((item) => item.id)]
    .map((id) => `<itemref idref="${id}"/>`)
    .join("\n    ");
  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">urn:uuid:${info.id ?? crypto.randomUUID()}</dc:identifier>
    <dc:title>${escapeHtml(title)}</dc:title>
${author ? `    <dc:creator>${escapeHtml(author)}</dc:creator>\n` : ""}    <dc:language>${escapeHtml(info.language || "en")}</dc:language>
${details(info, images.length > 0 || cover)}
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>${cover ? `\n    <meta name="cover" content="cover-image"/>` : ""}
  </metadata>
  <manifest>
    ${manifest}
  </manifest>
  <spine${isRtl(info.language || "en") ? ` page-progression-direction="rtl"` : ""}>
    ${spine}
  </spine>
</package>
`;
}

/** The blurb, the series, and what a reader using assistive technology can expect. */
function details({ description, series, number = "", accessibility }: EbookInfo, pictures: boolean): string {
  const place = isSeriesNumber(number) ? number.trim() : "";
  const access = (property: string, value: string) => `<meta property="schema:${property}">${escapeHtml(value)}</meta>`;
  return [
    ...(description?.trim() ? [`<dc:description>${escapeHtml(description.trim())}</dc:description>`] : []),
    ...(series?.trim()
      ? [
          `<meta property="belongs-to-collection" id="series">${escapeHtml(series.trim())}</meta>`,
          `<meta refines="#series" property="collection-type">series</meta>`,
          ...(place ? [`<meta refines="#series" property="group-position">${place}</meta>`] : []),
          // Calibre, and the readers that follow it, look here instead.
          `<meta name="calibre:series" content="${escapeHtml(series.trim())}"/>`,
          ...(place ? [`<meta name="calibre:series_index" content="${place}"/>`] : []),
        ]
      : []),
    access("accessMode", "textual"),
    ...(pictures ? [access("accessMode", "visual")] : []),
    access("accessModeSufficient", "textual"),
    ...["displayTransformability", "readingOrder", "structuralNavigation", "tableOfContents"].map((feature) => access("accessibilityFeature", feature)),
    access("accessibilityHazard", "none"),
    access("accessibilitySummary", accessibility?.trim() || DEFAULT_ACCESSIBILITY),
  ]
    .map((line) => `    ${line}`)
    .join("\n");
}

function containerXml(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>
`;
}
