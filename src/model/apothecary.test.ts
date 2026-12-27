import { describe, expect, it } from "vitest";
import { DRAWERS } from "./apothecary";

describe("the Apothecary", () => {
  const sources = DRAWERS.flatMap((drawer) => drawer.shelves.flatMap((shelf) => shelf.sources));

  it("has something in every drawer and on every shelf", () => {
    for (const drawer of DRAWERS) {
      expect(drawer.shelves.length, drawer.name).toBeGreaterThan(0);
      for (const shelf of drawer.shelves) expect(shelf.sources.length, drawer.name).toBeGreaterThan(0);
    }
  });

  it("links each source once, over https", () => {
    const urls = sources.map((source) => source.url);
    expect(new Set(urls).size).toBe(urls.length);
    for (const url of urls) expect(new URL(url).protocol, url).toBe("https:");
  });

  it("carries no tracking or referral data", () => {
    // Only what a page needs to open: which YouTube video or playlist, and where in it to start.
    const needed = ["v", "list", "t"];
    for (const { url } of sources) {
      const { hostname, hash, pathname, searchParams } = new URL(url);
      expect([...searchParams.keys()].filter((key) => hostname !== "www.youtube.com" || !needed.includes(key)), url).toEqual([]);
      expect(hash, url).toBe("");
      if (hostname === "www.amazon.com") expect(pathname, url).toMatch(/^\/dp\/\w{10}$/);
    }
  });
});
