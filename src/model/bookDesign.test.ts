import JSZip from "jszip";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addBookPage, backPages, hasBookPage, removeBookPage, updateBackPage, webLink } from "./backPages";
import { addEntry, bible, updateEntry } from "./bible";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { fontName } from "./fontName";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { ORNAMENTS, SCENE_FONT, SCENE_FONT_RANGE, SCENE_TEXT, artSvg, loadBookArt, ornamentWidth, type Art } from "./ornaments";
import { BUNDLED_FONTS, dropLetter, resolvePage } from "./pageStyle";
import { parseProject } from "./project";
import { createSample } from "./sample";

const { project, texts } = createSample();
const book = bookFromProject(project, texts);
const piece = (id: string) => Promise.resolve(readFileSync(`public/ornaments/pieces/${id}.svg`, "utf8"));
const page = resolvePage({ dropCap: "drop", dropFont: "initials-gothic", headpiece: "printers-workshop", tailpiece: "tailpieces-013", sceneBreak: "ornaments-888", ornColor: "custom", ornHex: "#336699" });
const dropFont = new Uint8Array(readFileSync("public/fonts/dropcaps/initials-gothic.ttf"));
/** A stand-in for the browser's canvas: the smallest valid PNG. */
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (char) => char.charCodeAt(0));
const draw = (_: Art) => Promise.resolve(PNG);
const art = () => loadBookArt(page, { ink: "#221c14", accent: "#c4842d" }, piece);

/** The characters a font has a drawing for, from its format 4 character map. */
function fontCharacters(data: Uint8Array): Set<number> {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const found = new Set<number>();
  for (let table = 0; table < view.getUint16(4); table++) {
    const at = 12 + table * 16;
    if (String.fromCharCode(...data.subarray(at, at + 4)) !== "cmap") continue;
    const cmap = view.getUint32(at + 8);
    for (let sub = 0; sub < view.getUint16(cmap + 2); sub++) {
      const start = cmap + view.getUint32(cmap + 4 + sub * 8 + 4);
      if (view.getUint16(start) !== 4) continue;
      const segments = view.getUint16(start + 6) / 2;
      for (let seg = 0; seg < segments; seg++) {
        const last = view.getUint16(start + 14 + seg * 2);
        const first = view.getUint16(start + 16 + segments * 2 + seg * 2);
        if (last !== 0xffff) for (let code = first; code <= last; code++) found.add(code);
      }
    }
  }
  return found;
}

describe("ornaments", () => {
  it("keeps every drawing within the page, at every size", () => {
    expect(ORNAMENTS.length).toBeGreaterThan(150);
    for (const item of ORNAMENTS) {
      for (const size of ["small", "medium", "large", "huge"] as const) {
        const width = ornamentWidth(item, size);
        // A pocket book's text is about 23 em wide and 42 tall; anything wider is held to the column.
        expect(width, item.id).toBeGreaterThan(0.5);
        expect(width, item.id).toBeLessThanOrEqual(30);
        expect((width * item.h) / item.w, `${item.id} ${size}`).toBeLessThanOrEqual(15.01);
      }
    }
  });

  it("has a clean, single-color drawing for each one, the size the list says", () => {
    for (const item of ORNAMENTS) {
      const svg = readFileSync(`public/ornaments/pieces/${item.id}.svg`, "utf8");
      expect(svg, item.id).toMatch(/^<svg xmlns="[^"]+" viewBox="0 0 \d+ \d+" width="\d+" height="\d+"><path d="[Mlcahvz0-9 .-]+"\/><\/svg>\n$/);
      expect(svg, item.id).toContain(`viewBox="0 0 ${item.w} ${item.h}"`);
    }
  });

  it("goes into print as outlines in the chosen color", async () => {
    const ready = await art();
    expect(artSvg(ready.head!)).toContain('fill="#336699"');
    const print = buildPrintHtml(project.title, book, "pocket", { page, art: ready, artUrl: (svg) => `blob:${svg.length}` });
    const body = print.slice(print.indexOf("<body>"));
    expect(body.match(/class="headpiece"/g)?.length).toBe(book.length);
    expect(body.match(/class="tailpiece"/g)?.length).toBe(book.length);
    expect(body).not.toContain("* * *");
    expect(print).toContain("max-width: 100%; height: auto;");
  });

  it("travels inside the e-book, with the drop cap's font", async () => {
    const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { page, art: await art(), dropFont, draw }));
    const opf = await epub.file("OEBPS/content.opf")!.async("string");
    for (const [, href] of opf.matchAll(/href="([^"]+)"/g)) expect(epub.file(`OEBPS/${href}`), href).not.toBeNull();
    for (const file of ["images/headpiece.png", "images/tailpiece.png", "images/scenepiece.png", "fonts/dropcap.ttf"]) expect(opf).toContain(`href="${file}"`);
    const chapter = await epub.file("OEBPS/chapter-001.xhtml")!.async("string");
    expect(chapter).toMatch(/<span class="dropcaps initial-[0-9a-f]+">/);
    expect(chapter).toContain('src="images/headpiece.png"');
    // A short last paragraph is kept in one box with the tailpiece.
    expect(chapter).toMatch(/<div class="ending"><p[^>]*>[\s\S]*?<\/p>\n<div class="tailpiece">/);
    expect(await epub.file("OEBPS/style.css")!.async("string")).toContain('src: url("fonts/dropcap.ttf")');
  });

  it("follows the page settings when drop caps are off", async () => {
    const plain = resolvePage({ dropCap: "off", sceneBreak: "asterism" });
    const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { page: plain, draw }));
    const chapters = await Promise.all(epub.file(/chapter-\d+\.xhtml/).map((file) => file.async("string")));
    expect(chapters.join()).not.toContain("dropcaps");
    expect(chapters.join()).toContain("⁂");
    expect(epub.file("OEBPS/fonts/dropcap.ttf")).toBeNull();
  });

  it("gives Word real drop caps, pictures and the font, and leaves the manuscript plain", async () => {
    const styled = await JSZip.loadAsync(await buildDocx(project.title, book, { design: { page, accent: "#c4842d", art: await art(), dropFont, draw } }));
    const xml = await styled.file("word/document.xml")!.async("string");
    expect(xml.match(/w:dropCap="drop"/g)?.length).toBe(book.length);
    expect(xml).toContain('w:ascii="Gothic Initials"');
    expect(xml.match(/<w:drawing>/g)!.length).toBeGreaterThanOrEqual(book.length * 2);
    expect(await styled.file("word/fontTable.xml")!.async("string")).toContain("embedRegular");
    const plain = await JSZip.loadAsync(await buildDocx(project.title, book));
    const plainXml = await plain.file("word/document.xml")!.async("string");
    expect(plainXml).not.toContain("w:dropCap");
    expect(plainXml).not.toContain("<w:drawing>");
    expect(plainXml).toContain("* * *");
  });

  it("carries the scene marks font for a typed mark, in the e-book and in Word", async () => {
    const sceneFont = new Uint8Array(readFileSync(`public/fonts/symbols/${SCENE_FONT.file}`));
    expect(fontName(sceneFont)).toBe(SCENE_FONT.family);
    const marked = resolvePage({ dropCap: "off", sceneBreak: "fleuron" });
    const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { page: marked, sceneFont, draw }));
    expect(await epub.file("OEBPS/content.opf")!.async("string")).toContain(`href="fonts/${SCENE_FONT.file}"`);
    expect(epub.file(`OEBPS/fonts/${SCENE_FONT.file}`)).not.toBeNull();
    expect(await epub.file("OEBPS/style.css")!.async("string")).toContain(`p.scene { font-family: "${SCENE_FONT.family}"`);
    const chapters = await Promise.all(epub.file(/chapter-\d+\.xhtml/).map((file) => file.async("string")));
    expect(chapters.join()).toContain("❦");
    const word = await JSZip.loadAsync(await buildDocx(project.title, book, { design: { page: marked, accent: "#c4842d", art: {}, sceneFont, draw } }));
    expect(await word.file("word/document.xml")!.async("string")).toContain(`w:ascii="${SCENE_FONT.family}"`);
    expect(await word.file("word/fontTable.xml")!.async("string")).toContain(SCENE_FONT.family);
    // Three plain stars need no font of their own.
    const stars = await JSZip.loadAsync(await buildEpub(project.title, book, { page: resolvePage({ sceneBreak: "stars" }), sceneFont, draw }));
    expect(stars.file(`OEBPS/fonts/${SCENE_FONT.file}`)).toBeNull();
  });

  it("has every typed scene mark in the scene marks font, and in the range the browser loads it for", () => {
    const font = fontCharacters(new Uint8Array(readFileSync(`public/fonts/symbols/${SCENE_FONT.file}`)));
    const range = new Set(
      SCENE_FONT_RANGE.split(", ").flatMap((part) => {
        const [from, to = from] = part.slice(2).split("-").map((hex) => parseInt(hex, 16));
        return Array.from({ length: to - from + 1 }, (_, at) => from + at);
      }),
    );
    for (const [id, { text }] of Object.entries(SCENE_TEXT)) {
      if (id === "stars") continue;
      for (const char of text.replace(/ /g, "")) {
        expect(font.has(char.codePointAt(0)!), `${id} ${char}`).toBe(true);
        expect(range.has(char.codePointAt(0)!), `${id} ${char}`).toBe(true);
      }
    }
  });

  it("knows the name and measurements of every bundled font", () => {
    for (const font of BUNDLED_FONTS) {
      const name = fontName(new Uint8Array(readFileSync(`public/fonts/dropcaps/${font.file}`)));
      expect(name, font.id).toBeTruthy();
      // Windows, and so Word, ignores a font whose name is longer.
      expect(name!.length, font.id).toBeLessThanOrEqual(31);
      const { size, ascent, descent, file } = dropLetter(resolvePage({ dropFont: font.id }), "A");
      expect(file, font.id).toBe(font.file);
      expect(size, font.id).toBeGreaterThan(0.5);
      expect(ascent + descent, font.id).toBeGreaterThan(0.8);
    }
  });
});

describe("back pages", () => {
  const withBack = () => {
    let next = addBookPage(addBookPage(addBookPage(project, "works"), "about"), "website");
    next = updateBackPage(next, "about", { text: "Mara <writes> by a river." });
    next = updateBackPage(next, "website", { url: "example.com/books/" });
    return updateBackPage(next, "works", { heading: "", text: "The First Book\nThe Second Book" });
  };

  it("prints them after the last chapter, in order, in every export", async () => {
    const back = backPages(withBack());
    expect(back.map((item) => item.id)).toEqual(["about", "website", "works"]);

    const print = buildPrintHtml(project.title, book, "trade", { back });
    const body = print.slice(print.indexOf("<body>"));
    expect(body.indexOf("back-page about opens-right")).toBeGreaterThan(body.lastIndexOf("</article>"));
    expect(body).toContain("Mara &lt;writes&gt; by a river.");
    expect(body).toContain('<a href="https://example.com/books/">example.com/books</a>');
    expect(body).toContain("The First Book<br/>The Second Book");

    const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { back }));
    const opf = (await epub.file("OEBPS/content.opf")!.async("string")).replace(/\s+/g, "");
    expect(opf).toContain(`<itemrefidref="ch${book.length}"/><itemrefidref="about"/><itemrefidref="website"/><itemrefidref="works"/></spine>`);
    expect(await epub.file("OEBPS/nav.xhtml")!.async("string")).toContain('<a href="works.xhtml">Other works</a>');

    const word = await JSZip.loadAsync(await buildDocx(project.title, book, { back }));
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml.indexOf("About the Author")).toBeGreaterThan(xml.indexOf(book[book.length - 1].title));
    expect(await word.file("word/_rels/document.xml.rels")!.async("string")).toContain("https://example.com/books/");
  });

  it("keeps wording through remove, save and load, and leaves out pages with nothing on them", () => {
    const removed = parseProject(JSON.stringify(removeBookPage(withBack(), "about")));
    expect(hasBookPage(removed, "about")).toBe(false);
    expect(backPages(addBookPage(removed, "about"))[0].paragraphs).toEqual(["Mara <writes> by a river."]);
    expect(backPages(addBookPage(project, "about"))).toEqual([]);
  });

  it("prints the Story Bible's chosen entries as a glossary, first of the back pages, in every export", async () => {
    let next = project;
    for (const [kind, name] of [["character", "Mara"], ["term", "sluice"], ["place", "Ælfwick"]] as const) next = addEntry(next, kind, name).project;
    const [mara, sluice, wick] = bible(next).entries;
    next = updateEntry(next, mara.id, { summary: "Comes home to <sell> the house.", inGlossary: true });
    next = updateEntry(next, sluice.id, { summary: "A gate that lets water through.", inGlossary: true });
    next = updateEntry(next, wick.id, { summary: "Not printed." });
    expect(backPages(next)).toEqual([]);
    next = addBookPage(addBookPage(next, "about"), "glossary");
    next = updateBackPage(next, "about", { text: "Mara writes." });
    expect(backPages(addBookPage(project, "glossary"))).toEqual([]);
    const back = backPages(next);
    expect(back.map((item) => item.id)).toEqual(["glossary", "about"]);
    expect(back[0].terms).toEqual([
      { term: "Mara", definition: "Comes home to <sell> the house." },
      { term: "sluice", definition: "A gate that lets water through." },
    ]);

    const print = buildPrintHtml(project.title, book, "trade", { back });
    expect(print).toContain('<p class="term"><b>Mara</b>\u2002Comes home to &lt;sell&gt; the house.</p>');
    const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { back }));
    expect(await epub.file("OEBPS/glossary.xhtml")!.async("string")).toContain("<b>sluice</b>");
    const word = await JSZip.loadAsync(await buildDocx(project.title, book, { back }));
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml.indexOf("sluice")).toBeGreaterThan(xml.indexOf("Glossary"));
    expect(xml.indexOf("sluice")).toBeLessThan(xml.indexOf("About the Author"));
    expect(buildMarkdown(next, texts)).toContain("## Glossary\n\n**Mara**: Comes home to <sell> the house.\n\n**sluice**: A gate that lets water through.\n\n## About the Author");
  });

  it("makes links only from web addresses", () => {
    expect(webLink("https://mara.example/")).toEqual({ label: "mara.example", href: "https://mara.example/" });
    for (const typed of ["", "my site", "javascript:alert(1)", "nowhere"]) expect(webLink(typed), typed).toBeUndefined();
  });
});
