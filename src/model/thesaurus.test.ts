import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { readThesaurus, synonymsOf } from "./thesaurus";

const book = readThesaurus(gunzipSync(readFileSync(new URL("../../public/thesaurus/words.bin", import.meta.url))).toString("utf8"));
const all = (word: string, before?: string) => synonymsOf(book, word, before)?.groups.flatMap((group) => [...group.same, ...group.near]) ?? [];

describe("the thesaurus", () => {
  it("offers words in the form asked about", () => {
    expect(all("walk")).toEqual(expect.arrayContaining(["stroll", "march"]));
    expect(all("walked")).toEqual(expect.arrayContaining(["strolled", "marched"]));
    expect(all("walking")).toEqual(expect.arrayContaining(["strolling", "marching"]));
    expect(all("houses")).toEqual(expect.arrayContaining(["cottages"]));
    expect(all("happier")).toEqual(expect.arrayContaining(["more joyful"]));
    expect(all("whispered")).toEqual(expect.arrayContaining(["talked"]));
    expect(all("ran")).toEqual(expect.arrayContaining(["sprinted"]));
  });

  it("tells what happened from what had", () => {
    expect(all("took", "She ")).toEqual(expect.arrayContaining(["chose"]));
    expect(all("taken", "She had ")).toEqual(expect.arrayContaining(["chosen"]));
    expect(all("looked", "She had quietly ")).toEqual(expect.arrayContaining(["risen"]));
    expect(all("looked", "She ")).toEqual(expect.arrayContaining(["rose"]));
  });

  it("keeps capitals, and never offers the word itself", () => {
    expect(all("Quiet")[0]).toMatch(/^[A-Z]/);
    for (const word of ["quiet", "said", "looked", "big"]) expect(all(word)).not.toContain(word);
    expect(synonymsOf(book, "quietly")!.groups[0].part).toBe("r");
  });

  it("has nothing for a name it has never heard", () => {
    expect(synonymsOf(book, "Zorblax")).toBeNull();
    expect(synonymsOf(book, "  ")).toBeNull();
  });
});
