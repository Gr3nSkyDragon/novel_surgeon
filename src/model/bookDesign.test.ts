import JSZip from "jszip";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addBookPage, backPages, hasBookPage, removeBookPage, updateBackPage, webLink } from "./backPages";
import { bookFromProject } from "./book";
import { buildDocx, fontName } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { ORNAMENTS, artSvg, loadBookArt, ornamentWidth, type Art } from "./ornaments";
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

  it("makes links only from web addresses", () => {
    expect(webLink("https://mara.example/")).toEqual({ label: "mara.example", href: "https://mara.example/" });
    for (const typed of ["", "my site", "javascript:alert(1)", "nowhere"]) expect(webLink(typed), typed).toBeUndefined();
  });
});
