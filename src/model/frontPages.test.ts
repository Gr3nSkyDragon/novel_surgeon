import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { addFrontPage, bookAuthor, contentsActs, copyrightText, frontPages, hasFrontPage, removeFrontPage, updateFrontPage } from "./frontPages";
import { parseProject } from "./project";
import { createSample } from "./sample";
import { PAPER_COLORS, contrast, pageInk } from "./types";

const { project, texts } = createSample();

function withPages() {
  let next = addFrontPage(addFrontPage(project, "copyright"), "dedication");
  next = updateFrontPage(next, "copyright", { author: "A. Writer & Co", year: "2026", isbn: "ISBN 978-0-00-000000-2", noAI: false });
  return updateFrontPage(next, "dedication", { text: "For Mara,\nwho waited.\n\nAnd for <you>." });
}

describe("front pages", () => {
  it("fills in the stock copyright page and leaves out what is blank", () => {
    const text = copyrightText(project.title, withPages().front!.copyright!);
    expect(text).toContain("Copyright © 2026 A. Writer & Co");
    expect(text).toContain("\n\nISBN 978-0-00-000000-2");
    expect(text).toContain("work of fiction");
    expect(text).not.toContain("Published by");
    expect(text).not.toContain("artificial intelligence");
  });

  it("keeps the writer's wording through remove, add, save and load", () => {
    const edited = updateFrontPage(withPages(), "copyright", { text: "My own words." });
    const removed = parseProject(JSON.stringify(removeFrontPage(edited, "copyright")));
    expect(hasFrontPage(removed, "copyright")).toBe(false);
    expect(frontPages(removed).map((page) => page.id)).toEqual(["dedication"]);
    expect(bookAuthor(removed)).toBe("");
    const back = addFrontPage(removed, "copyright");
    expect(frontPages(back)[0]).toEqual({ id: "copyright", title: "Copyright", paragraphs: ["My own words."] });
  });

  it("leaves an empty dedication out of the book", () => {
    expect(frontPages(addFrontPage(project, "dedication"))).toEqual([]);
  });

  it("lists the outline as contents sections, act by act", async () => {
    const withContents = addFrontPage(project, "contents");
    const acts = contentsActs(withContents);
    expect(acts.length).toBeGreaterThan(0);
    expect(acts[0].chapters.length).toBeGreaterThan(0);
    const page = frontPages(withContents).find((item) => item.id === "contents");
    expect(page?.heading).toBe("Contents");
    expect(page?.contents?.acts).toEqual(acts);
    expect(page?.paragraphs[0]).toBe("Contents");
    const print = buildPrintHtml(withContents.title, bookFromProject(withContents, texts), "trade", { front: frontPages(withContents) });
    expect(print).toContain('front-page contents');
    expect(print).toContain(acts[0].chapters[0].title);
    expect(print).toContain(`href="#ch-${acts[0].chapters[0].id}"`);
    expect(print).toContain("toc-pg");
    if (acts.length > 1) expect(print).toContain("contents-act");
    const epub = await JSZip.loadAsync(await buildEpub(withContents.title, bookFromProject(withContents, texts), { front: frontPages(withContents) }));
    const contents = await epub.file("OEBPS/contents.xhtml")!.async("string");
    expect(contents).toContain("<a href=");
    expect(contents).toContain(acts[0].chapters[0].title);
  });

  it("puts the pages before chapter one in every export", async () => {
    const full = withPages();
    const front = frontPages(full);
    const book = bookFromProject(full, texts);

    const print = buildPrintHtml(full.title, book, "trade", { front });
    const body = print.slice(print.indexOf("<body>"));
    expect(body.indexOf("front-page copyright")).toBeGreaterThan(body.indexOf('class="book"'));
    expect(body.indexOf("front-page dedication")).toBeGreaterThan(body.indexOf("front-page copyright"));
    expect(body.indexOf("chapter opens-right")).toBeGreaterThan(body.indexOf("front-page dedication"));
    expect(body).toContain("For Mara,<br/>who waited.");
    expect(body).toContain("&lt;you&gt;");

    const epub = await JSZip.loadAsync(await buildEpub(full.title, book, { front, author: bookAuthor(full) }));
    const opf = await epub.file("OEBPS/content.opf")!.async("string");
    expect(opf.replace(/\s+/g, "")).toContain('<itemrefidref="title"/><itemrefidref="copyright"/><itemrefidref="dedication"/><itemrefidref="ch1"/>');
    expect(opf).toContain("<dc:creator>A. Writer &amp; Co</dc:creator>");
    expect(await epub.file("OEBPS/dedication.xhtml")!.async("string")).toContain("who waited.");

    const word = await JSZip.loadAsync(await buildDocx(full.title, book, { front }));
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml.indexOf("All rights reserved")).toBeLessThan(xml.indexOf("who waited."));
    expect(xml.indexOf("who waited.")).toBeLessThan(xml.indexOf(">The River<"));
    expect(xml.match(/pageBreakBefore/g)?.length).toBe(2);
  });
});

describe("page colors", () => {
  it("keeps text readable on every paper, and on any custom one", () => {
    for (const [name, hex] of Object.entries(PAPER_COLORS)) {
      const { ink, muted } = pageInk(hex);
      expect(contrast(hex, ink), name).toBeGreaterThan(6);
      expect(contrast(hex, muted), name).toBeGreaterThan(3.7);
    }
    for (const hex of ["#808080", "#777777", "#999999", "#6b6b6b"]) expect(contrast(hex, pageInk(hex).ink), hex).toBeGreaterThan(3.2);
  });
});
