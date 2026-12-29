import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apothecaryPage } from "../../scripts/apothecary-page";
import { DRAWERS, WEB_PAGE } from "./apothecary";

describe("the Apothecary", () => {
  const sources = DRAWERS.flatMap((drawer) => drawer.shelves.flatMap((shelf) => shelf.sources));

  it("has something in every drawer and on every shelf", () => {
    for (const drawer of DRAWERS) {
      expect(drawer.shelves.length, drawer.name).toBeGreaterThan(0);
      for (const shelf of drawer.shelves) expect(shelf.sources.length, drawer.name).toBeGreaterThan(0);
    }
  });

  it("links each source once in its drawer, over https", () => {
    for (const drawer of DRAWERS) {
      const urls = drawer.shelves.flatMap((shelf) => shelf.sources.map((source) => source.url));
      expect(new Set(urls).size, drawer.name).toBe(urls.length);
    }
    for (const { url } of sources) expect(new URL(url).protocol, url).toBe("https:");
  });

  it("carries no tracking or referral data", () => {
    // Only what a page needs to open: which YouTube video or playlist, and where in it to start.
    const needed = ["v", "list", "t"];
    for (const { url, isbn } of sources) {
      const { hostname, hash, pathname, searchParams } = new URL(url);
      expect([...searchParams.keys()].filter((key) => hostname !== "www.youtube.com" || !needed.includes(key)), url).toEqual([]);
      // A book with a bookseller link on the website is found there by its ISBN, and nothing else.
      expect(hash, url).toBe(isbn ? `#${isbn}` : "");
      if (hostname === "www.amazon.com") expect(pathname, url).toMatch(/^\/dp\/\w{10}$/);
    }
  });
});

describe("the website's Apothecary", () => {
  const page = readFileSync(fileURLToPath(new URL("../../website/apothecary.html", import.meta.url)), "utf8");
  const books = DRAWERS.flatMap((drawer) => drawer.shelves.flatMap((shelf) => shelf.sources)).filter((source) => source.isbn);

  it("has the same drawers and links as the app", () => {
    // If this fails after a change to the list: npm run apothecary
    expect(page).toBe(apothecaryPage());
    for (const { url, isbn, title } of DRAWERS.flatMap((drawer) => drawer.shelves.flatMap((shelf) => shelf.sources))) if (!isbn) expect(page, title).toContain(`href="${url.replace(/&/g, "&amp;")}"`);
  });

  it("has each book's place once", () => {
    const ids = [...page.matchAll(/ id="(\d+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is where the app's books go", () => {
    expect(books.length).toBeGreaterThan(0);
    for (const book of books) expect(book.url, book.title).toBe(`${WEB_PAGE}#${book.isbn}`);
  });

  it("is said to have affiliate links in every drawer that leads there", () => {
    for (const drawer of DRAWERS) if (drawer.shelves.some((shelf) => shelf.sources.some((source) => source.isbn))) expect(drawer.note, drawer.name).toContain("affiliate links");
  });

  it("has an entry and a Bookshop.org link for each of those books", () => {
    for (const book of books) {
      expect(page, book.title).toContain(`id="${book.isbn}"`);
      expect(page, book.title).toMatch(new RegExp(`href="https://bookshop\\.org/a/[^/"]+/${book.isbn}"`));
    }
  });

  it("uses one affiliate ID, and marks every bookseller link as an affiliate one", () => {
    const links = [...page.matchAll(/<a [^>]*href="(https:\/\/bookshop\.org\/[^"]*)"[^>]*>(.*?)<\/a>/g)];
    expect(links.length).toBe(books.length);
    expect(new Set(links.map(([, href]) => href.split("/")[4])).size).toBe(1);
    for (const [, href, text] of links) {
      expect(href).toMatch(/^https:\/\/bookshop\.org\/a\/[^/]+\/\d{13}$/);
      expect(text, href).toContain("(Affiliate)");
    }
  });

  it("says that the links earn a commission before the first one in each drawer", () => {
    const sold = page.split("<section ").filter((drawer) => drawer.includes("https://bookshop.org/"));
    expect(sold.length).toBeGreaterThan(0);
    for (const drawer of sold) {
      const disclosure = drawer.indexOf("I get a commission");
      expect(disclosure).toBeGreaterThan(-1);
      expect(disclosure).toBeLessThan(drawer.indexOf("https://bookshop.org/"));
    }
  });
});
