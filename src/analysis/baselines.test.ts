import { describe, expect, it } from "vitest";
import { initialOf } from "../model/pageStyle";
import { spotlightPattern } from "../state/studio";
import { GENRES, novelSpread, quartiles } from "./baselines";
import { CRUTCH_WORDS, FICTION_FLOOR, fictionRate } from "./lexicon";

describe("measured baselines", () => {
  it("gives every crutch word a measured rate", () => {
    for (const [word, meta] of Object.entries(CRUTCH_WORDS)) expect(meta.norm, word).toBeGreaterThan(0);
    // Sanity: "just" is common in fiction, "smirked" rare.
    expect(CRUTCH_WORDS.just.norm).toBeGreaterThan(CRUTCH_WORDS.smirked.norm * 50);
  });

  it("looks up fiction word rates, with a floor for unlisted words", () => {
    const the = fictionRate("the");
    expect(the.listed).toBe(true);
    expect(the.perMillion).toBeGreaterThan(30000);
    const rare = fictionRate("zzyzxqua");
    expect(rare).toEqual({ perMillion: FICTION_FLOOR, listed: false });
  });

  it("has novel ranges and genres to compare with", () => {
    const sentence = novelSpread("avgSentence");
    expect(sentence).not.toBeNull();
    expect(sentence!.p25).toBeLessThanOrEqual(sentence!.median);
    expect(sentence!.median).toBeLessThanOrEqual(sentence!.p75);
    expect(GENRES.length).toBeGreaterThan(0);
  });

  it("finds outliers with box-plot fences", () => {
    const result = quartiles([2000, 2100, 2200, 2300, 2400, 2500, 9000])!;
    expect(result.median).toBe(2300);
    expect(9000).toBeGreaterThan(result.high);
    expect(2000).toBeGreaterThan(result.low);
  });
});

describe("drop cap letters", () => {
  it("skips opening punctuation", () => {
    expect(initialOf("“Before dawn,” she said")).toBe("B");
    expect(initialOf("  the river")).toBe("T");
    expect(initialOf("...")).toBe("");
  });
});

describe("find patterns", () => {
  const base = { origin: "find" as const, label: "", terms: [], caseSensitive: false, wholeWord: false, startChapterId: null, serial: 1 };

  it("matches literally, ignoring case by default", () => {
    const pattern = spotlightPattern({ ...base, query: "a.b" })!;
    expect("A.B and axb".match(pattern)).toEqual(["A.B"]);
  });

  it("honours match case and whole word", () => {
    expect("River river rivers".match(spotlightPattern({ ...base, query: "river", caseSensitive: true })!)).toEqual(["river", "river"]);
    expect("river rivers".match(spotlightPattern({ ...base, query: "river", wholeWord: true })!)).toEqual(["river"]);
  });

  it("treats straight and curly apostrophes alike", () => {
    expect("don’t".match(spotlightPattern({ ...base, query: "don't" })!)).toEqual(["don’t"]);
  });

  it("returns nothing for an empty search", () => {
    expect(spotlightPattern({ ...base, query: "   " })).toBeNull();
  });
});
