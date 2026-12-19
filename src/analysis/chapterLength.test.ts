import { describe, expect, it } from "vitest";
import fictionWords from "./data/fiction-words.json";
import { lengthFlag, lengthNorm } from "./chapterLength";

describe("chapter lengths", () => {
  // One enormous chapter, two long ones, two short ones.
  const book = [2600, 2800, 900, 3000, 12000, 3100, 2500, 4500, 2900, 700, 4400];
  const norm = lengthNorm(book);

  it("flags every chapter that strays, not just the most extreme", () => {
    expect(norm?.typical).toBe(2900);
    expect(book.filter((words) => lengthFlag(words, norm)?.side === "long")).toEqual([12000, 4500, 4400]);
    expect(book.filter((words) => lengthFlag(words, norm)?.side === "short")).toEqual([900, 700]);
    expect(lengthFlag(12000, norm)?.far).toBe(true);
    expect(lengthFlag(4500, norm)?.far).toBe(false);
  });

  it("leaves new books and blank chapters alone", () => {
    expect(lengthNorm([500, 120, 900])).toBeNull();
    expect(lengthNorm([400, 900, 500, 350, 600, 2000])).toBeNull();
    expect(lengthFlag(0, norm)).toBeNull();
    expect(lengthFlag(30, norm)).toBeNull();
  });

  it("ignores stubs when working out the usual length", () => {
    expect(lengthNorm([...book, 0, 0, 10, 80, 120])?.typical).toBe(2900);
  });
});

describe("measured word data", () => {
  it("lists each word once, with one rate each", () => {
    const words = fictionWords.words.split(" ");
    expect(new Set(words).size).toBe(words.length);
    expect(fictionWords.rates.length).toBe(words.length);
  });
});
