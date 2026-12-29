import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apothecaryPage } from "../../scripts/apothecary-page";
import { DISCLOSURE, DRAWERS, hasAffiliates } from "./apothecary";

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

  it("carries no tracking data, and no referral but to the bookseller", () => {
    // Only what a page needs to open: which YouTube video or playlist, and where in it to start.
    const needed = ["v", "list", "t"];
    for (const { url, isbn } of sources) {
      const { hostname, hash, pathname, searchParams } = new URL(url);
      expect([...searchParams.keys()].filter((key) => hostname !== "www.youtube.com" || !needed.includes(key)), url).toEqual([]);
      expect(hash, url).toBe("");
      if (isbn) expect(url).toMatch(new RegExp(`^https://bookshop\\.org/a/\\d+/${isbn}$`));
      else expect(hostname, url).not.toBe("bookshop.org");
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
    for (const { url, title } of DRAWERS.flatMap((drawer) => drawer.shelves.flatMap((shelf) => shelf.sources))) expect(page, title).toContain(`href="${url.replace(/&/g, "&amp;")}"`);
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
    expect(sold.length).toBe(DRAWERS.filter(hasAffiliates).length);
    for (const drawer of sold) {
      const disclosure = drawer.indexOf(DISCLOSURE.replace("’", "&rsquo;"));
      expect(disclosure).toBeGreaterThan(-1);
      expect(disclosure).toBeLessThan(drawer.indexOf("https://bookshop.org/"));
    }
  });
});
