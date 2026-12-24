import { describe, expect, it } from "vitest";
import { addEntry, updateEntry } from "./bible";
import { suggestableNames, suggestNames } from "./nameSuggest";
import { createEmptyProject } from "./project";
import { sentenceAt } from "./sentences";

describe("suggesting names", () => {
  const mara = addEntry(createEmptyProject("Test").project, "character", "Mara Holt");
  const zoe = addEntry(mara.project, "character", "Zoë");
  const project = updateEntry(addEntry(zoe.project, "place", "The Drowned Bell").project, mara.id, { aliases: ["Marabel"] });
  const names = suggestableNames(project);

  it("knows entries, other names, and first names", () => {
    expect(names).toEqual(["Zoë", "Mara", "Marabel", "Mara Holt", "The Drowned Bell"]);
  });

  it("finishes what is being typed, the last one used first", () => {
    expect(suggestNames(names, "Then Ma")).toEqual({ typed: 2, options: ["Mara", "Marabel", "Mara Holt"] });
    expect(suggestNames(names, "Then Ma", ["Mara Holt"])?.options[0]).toBe("Mara Holt");
    expect(suggestNames(names, "“Mara H")).toEqual({ typed: 6, options: ["Mara Holt"] });
    expect(suggestNames(names, "at The Dr")).toEqual({ typed: 6, options: ["The Drowned Bell"] });
    expect(suggestNames(names, "Zoe")).toEqual({ typed: 3, options: ["Zoë"] });
  });

  it("keeps quiet for whole names, other words, and one letter", () => {
    for (const text of ["Mara", "mara", "Then M", "the", "ma", "a drama", "Mara ", ""]) expect(suggestNames(names, text)).toBeNull();
    expect(suggestNames(names, "marab")?.options).toEqual(["Marabel"]);
  });
});

describe("the sentence being written", () => {
  const at = (text: string) => {
    const place = text.indexOf("|");
    const whole = text.replace("|", "");
    const { from, to } = sentenceAt(whole, place);
    return whole.slice(from, to);
  };
  it("is the one the cursor is in", () => {
    expect(at("One. Tw|o. Three.")).toBe("Two.");
    expect(at("One.| Two.")).toBe("One.");
    expect(at("One. |Two. Three.")).toBe("Two.");
    expect(at("One. Two|")).toBe("Two");
    expect(at("|")).toBe("");
    expect(at("One. |")).toBe("One.");
  });
  it("isn't cut by a title or a tag", () => {
    expect(at("She met Dr. Re|ed there. Then left.")).toBe("She met Dr. Reed there.");
    expect(at("“Go!” she s|aid. He went.")).toBe("“Go!” she said.");
  });
});
