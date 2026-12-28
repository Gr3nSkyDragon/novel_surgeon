import { describe, expect, it } from "vitest";
import { addEntry, updateEntry } from "./bible";
import { parseProject } from "./project";
import { findNames, findWords, nameScore } from "./searchAll";

const base = parseProject(JSON.stringify({ version: 1, title: "Tides", chapters: [{ id: "a", title: "The Harbor", synopsis: "Mara lands" }, { id: "b", title: "Night" }], acts: [{ id: "x", title: "Act", chapterIds: ["a", "b"] }], scratch: [{ id: "n", text: "Is the lantern lit?", createdAt: 1 }] }));
const added = addEntry(base, "character", "Mara Venn");
const project = updateEntry(added.project, added.id, { aliases: ["The Captain"], page: "Carries a lantern." });
const texts = { a: "First.\n\nThe *lan*tern swung. Don’t look.", b: "Dark.\n\nA lantern.\n\nA lantern.\n\nA lantern.\n\nA lantern." };

describe("finding anything", () => {
  it("ranks names by how well they answer", () => {
    expect([nameScore("Mara Venn", "mara venn"), nameScore("Mara Venn", "ma"), nameScore("Mara Venn", "venn"), nameScore("Mara Venn", "ven mar"), nameScore("Tamara", "mara"), nameScore("Zoë", "zoe")]).toEqual([100, 90, 75, 65, 45, 100]);
    expect(nameScore("Mara", "x")).toBe(0);
    expect(findNames(project, "captain")).toMatchObject([{ title: "Mara Venn", what: "Character" }]);
    expect(findNames(project, "harb")).toMatchObject([{ place: { kind: "chapter", id: "a" } }]);
  });
  it("finds words everywhere, through marks and either kind of quotation mark", () => {
    const hits = findWords(project, texts, "lantern");
    expect(hits.map((hit) => [hit.what, hit.place.kind])).toEqual([["Chapter", "chapter"], ["Chapter", "chapter"], ["Chapter", "chapter"], ["Chapter", "chapter"], ["Character", "entry"], ["Note", "note"]]);
    expect(hits[0]).toMatchObject({ place: { block: 1, at: 4, length: 7 }, context: { before: "The ", found: "lantern", after: " swung. Don’t look." } });
    expect(findWords(project, texts, "don't")).toHaveLength(1);
    expect(findWords(project, texts, "lands")).toMatchObject([{ place: { kind: "outline", id: "a" } }]);
    expect(findWords(project, texts, "(")).toEqual([]);
  });
});
