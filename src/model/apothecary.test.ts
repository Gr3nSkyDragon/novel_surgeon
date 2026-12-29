import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { BOOKS_PAGE, DRAWERS } from "./apothecary";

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
      // A book on the website's Books page is found there by its ISBN, and nothing else.
      expect(hash, url).toBe(isbn ? `#${isbn}` : "");
      if (hostname === "www.amazon.com") expect(pathname, url).toMatch(/^\/dp\/\w{10}$/);
    }
  });
});

describe("the website's Books page", () => {
  const page = readFileSync(fileURLToPath(new URL("../../website/books.html", import.meta.url)), "utf8");
  const books = DRAWERS.flatMap((drawer) => drawer.shelves.flatMap((shelf) => shelf.sources)).filter((source) => source.isbn);

  it("is where the Apothecary's books go", () => {
    expect(books.length).toBeGreaterThan(0);
    for (const book of books) expect(book.url, book.title).toBe(`${BOOKS_PAGE}#${book.isbn}`);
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
    const links = [...page.matchAll(/<a [^>]*href="(https:\/\/bookshop\.org\/[^"]*)"[^>]*>([^<]*)<\/a>/g)];
    expect(links.length).toBe(new Set(books.map((book) => book.isbn)).size);
    expect(new Set(links.map(([, href]) => href.split("/")[4])).size).toBe(1);
    for (const [, href, text] of links) {
      expect(href).toMatch(/^https:\/\/bookshop\.org\/a\/[^/]+\/\d{13}$/);
      expect(text, href).toContain("(Affiliate)");
    }
  });

  it("says that the links earn a commission before the first one", () => {
    const disclosure = page.indexOf("I get a commission");
    expect(disclosure).toBeGreaterThan(-1);
    expect(disclosure).toBeLessThan(page.indexOf("https://bookshop.org/"));
  });
});
