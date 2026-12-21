import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { titledArt, wrapTitle } from "./headings";
import { artSvg, type Art } from "./ornaments";
import { resolvePage, type PageStyle } from "./pageStyle";
import { createSample } from "./sample";

const { project, texts } = createSample();
const book = bookFromProject(project, texts);
const head: Art = { use: "head", w: 400, h: 100, path: "M0 0h400v100z", color: "#221c14", em: 20 };
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (char) => char.charCodeAt(0));

async function exported(style: Partial<PageStyle>) {
  const page = resolvePage({ headpiece: "mine", ...style });
  const drawn: string[] = [];
  const draw = (art: Art) => {
    drawn.push(artSvg(art));
    return Promise.resolve(PNG);
  };
  const print = buildPrintHtml(project.title, book, "trade", { page, art: { head }, artUrl: (svg) => (svg.includes("feGaussianBlur") ? "blob:blurred" : "blob:art") });
  const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { page, art: { head }, draw }));
  const docx = await JSZip.loadAsync(await buildDocx(project.title, book, { design: { page, accent: "#c4842d", art: { head }, draw } }));
  return {
    print,
    body: print.slice(print.indexOf("<body>")),
    chapter: await epub.file("OEBPS/chapter-001.xhtml")!.async("string"),
    css: await epub.file("OEBPS/style.css")!.async("string"),
    opf: await epub.file("OEBPS/content.opf")!.async("string"),
    nav: await epub.file("OEBPS/nav.xhtml")!.async("string"),
    word: await docx.file("word/document.xml")!.async("string"),
    drawn,
  };
}

describe("chapter titles", () => {
  const title = book[0].title;

  it("line up the way they are set to in every export", async () => {
    const { print, css, word } = await exported({ headAlign: "right" });
    expect(print).toContain("article.chapter h1 { string-set: running content(); text-align: right;");
    expect(css).toContain("h1.chapter-title { text-align: right; }");
    expect(word.match(/<w:pStyle w:val="Heading1"\/>.*?<\/w:pPr>/)![0]).toContain('<w:jc w:val="right"/>');
  });

  it("go above or below the headpiece", async () => {
    const below = await exported({});
    const above = await exported({ headPlace: "above" });
    for (const key of ["body", "chapter"] as const) {
      expect(below[key].indexOf('class="headpiece"'), key).toBeLessThan(below[key].lastIndexOf(`>${title}</h1>`));
      const at = above[key].indexOf(`over-headpiece">${title}</h1>`);
      expect(at, key).toBeGreaterThan(0);
      expect(above[key].indexOf('class="headpiece"'), key).toBeGreaterThan(at);
    }
    expect(below.word.indexOf("<w:drawing>")).toBeLessThan(below.word.indexOf(`>${title}<`));
    expect(above.word.indexOf("<w:drawing>")).toBeGreaterThan(above.word.indexOf(`>${title}<`));
  });

  it("sit on the headpiece, still as words wherever the format allows", async () => {
    const { print, body, chapter, opf, nav, word, drawn } = await exported({ headPlace: "on", headBack: "blur" });
    expect(body).toContain(`<h1><span>${title}</span></h1></div>`);
    expect(print).toContain('url("blob:blurred")');
    // E-book: the title is part of the picture, with its words for screen readers and the contents.
    expect(chapter).toContain(`src="images/heading-001.png" alt="${title}"`);
    expect(opf).toContain('href="images/heading-001.png"');
    expect(opf).not.toContain("headpiece.png");
    expect(nav).toContain(title);
    // Word: the picture is behind a real heading.
    expect(word).toContain('behindDoc="1"');
    expect(word).toContain(`>${title}<`);
    expect(drawn.filter((svg) => svg.includes("<text")).length).toBe(book.length);
    expect(drawn.length).toBe(book.length * 2);
  });

  it("leave art made for a title untouched when nothing goes behind it", async () => {
    const { print, drawn } = await exported({ headPlace: "on", headBack: "none" });
    expect(print).not.toContain("blob:blurred");
    expect(print).not.toMatch(/titled-headpiece h1 span \{[^}]*background/);
    for (const svg of drawn) expect(svg).not.toMatch(/mask|filter/);
    const solid = await exported({ headPlace: "on", headBack: "solid" });
    for (const svg of solid.drawn) expect(svg).toMatch(/mask(?!.*filter)/);
  });

  it("wrap only when they are wider than the page", () => {
    expect(wrapTitle("The Long Way Home", 9, (text) => text.length)).toEqual(["The Long", "Way Home"]);
    const { width, height, lines } = titledArt(head, "Chapter Twenty-One: In Which the River Finally Rises Over Everything", resolvePage({ headPlace: "on" }), "serif", "#000", true);
    expect(lines.length).toBeGreaterThan(1);
    expect(width).toBeGreaterThanOrEqual(head.em);
    expect(height).toBeGreaterThanOrEqual(5);
  });

  it("keep a title that fits the page on one line, however narrow the art", () => {
    const narrow = { ...head, em: 8 };
    const { lines, width } = titledArt(narrow, "Chapter Twelve: The Storm", resolvePage({ headPlace: "on" }), "serif", "#000", true);
    expect(lines).toEqual(["Chapter Twelve: The Storm"]);
    expect(width).toBeGreaterThan(narrow.em);
  });
});
