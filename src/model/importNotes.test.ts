import { describe, expect, it } from "vitest";
import { bible, removeEntry } from "./bible";
import { linkedWith } from "./bibleMentions";
import { importNotes, readFields, readNotes, researchFrom, withPictures, type FolderUse } from "./importNotes";
import { parseProject } from "./project";

const files = (notes: Record<string, string>) => new Map(Object.entries(notes).map(([path, text]) => [path, async () => new TextEncoder().encode(text).buffer as ArrayBuffer]));
const vault = {
  "Vault/.obsidian/app.json": "{}",
  "Vault/Manuscript/Part One/2 The Letter.md": "Mara read [[Old Harbor|it]] again. ==Twice.== ^a1",
  "Vault/Manuscript/Part One/10 The Ferry.md": "# The Ferry\n\nThe ferry left. %%Check the tides%%\n\n***\n\nNight.",
  "Vault/Manuscript/Part One/1 Arrival.md": "---\nsynopsis: Mara lands.\n---\n[[Mara Venn|The Captain]] came ashore.",
  "Vault/Characters/Mara Venn.md": "---\naliases: [Mara, \"Captain Venn\"]\nage: 41\neye colour: grey\nrole: Protagonist\n---\n![[mara.png]]\n# Mara Venn\n\nBorn by the sea. Trusts [[Lisbeth|her sister]].\n\n## Appearance\n\nTall.\n\n## Habits\n\nWhistles.\n\n#character",
  "Vault/Characters/Lisbeth.md": "Keeps the light. See [the letter](../Manuscript/Part%20One/2%20The%20Letter.md).",
  "Vault/Places/Old Harbor.md": "Fog.",
  "Vault/Research/Tides.md": "High at noon.",
  "Vault/Research/chart.pdf": "%PDF",
  "Vault/Attachments/mara.png": "png",
};
const load = async (notes = vault) => {
  const read = await readNotes(files(notes));
  return { read, uses: new Map<string, FolderUse>(read.folders.map((folder) => [folder.path, folder.use])) };
};

describe("a folder of Markdown notes", () => {
  it("reads the properties at the top of a note", () => {
    expect(readFields("---\ntitle: \"A: B\"\ntags:\n  - one\n  - two\nfrom: '[[Old Harbor|Harbor]]'\nlist: [x, 'y']\n---\nText")).toEqual({ fields: { title: ["A: B"], tags: ["one", "two"], from: ["Harbor"], list: ["x", "y"] }, body: "Text" });
    expect(readFields("---\n\nJust a break")).toEqual({ fields: {}, body: "---\n\nJust a break" });
  });

  it("guesses where each folder goes", async () => {
    const { read, uses } = await load();
    expect(read.name).toBe("Vault");
    expect(Object.fromEntries(uses)).toEqual({ Attachments: "research", Characters: "character", Manuscript: "chapters", "Manuscript/Part One": "chapters", Places: "place", Research: "research" });
  });

  it("becomes a book, with its links kept", async () => {
    const { read, uses } = await load();
    const { project, texts, pictures, report } = await importNotes(read, uses, null);
    expect(parseProject(JSON.stringify(project)).bible).toEqual(project.bible);
    expect(project.acts.map((act) => [act.title, act.chapterIds.map((id) => project.chapters.find((chapter) => chapter.id === id)!.title)])).toEqual([["Part One", ["1 Arrival", "2 The Letter", "10 The Ferry"]]]);
    const [arrival, letter, ferry] = project.chapters;
    expect(arrival.synopsis).toBe("Mara lands.");
    expect([texts[arrival.id], texts[letter.id], texts[ferry.id]]).toEqual(["The Captain came ashore.", "Mara read it again. Twice.", "The ferry left.\n\n---\n\nNight."]);
    expect(project.scratch).toMatchObject([{ text: "Check the tides", pin: { chapterId: ferry.id } }]);
    const entries = bible(project).entries;
    const [lisbeth, mara, harbor] = ["Lisbeth", "Mara Venn", "Old Harbor"].map((name) => entries.find((entry) => entry.name === name)!);
    expect(mara).toMatchObject({ kind: "character", role: "Protagonist", aliases: ["Mara", "Captain Venn", "The Captain"], values: { age: "41", appearance: "Tall." }, extra: [{ label: "Eye colour", value: "grey" }], page: "Born by the sea. Trusts her sister.\n\nHabits\n\nWhistles." });
    expect(mara.links).toEqual([lisbeth.id, arrival.id].sort((a, b) => mara.links!.indexOf(a) - mara.links!.indexOf(b)));
    expect(linkedWith(project, lisbeth)).toMatchObject({ entries: [{ entry: { name: "Mara Venn" }, tied: true }], chapterIds: [letter.id] });
    expect(harbor.links).toEqual([letter.id]);
    expect(bible(removeEntry(project, lisbeth.id)).entries.find((entry) => entry.id === mara.id)!.links).toEqual([arrival.id]);
    expect(pictures).toMatchObject([{ note: mara.id, name: "Attachments/mara.png" }]);
    const path = `assets/${"a".repeat(24)}.png`;
    expect(bible(withPictures(project, [{ note: mara.id, path }])).entries.find((entry) => entry.id === mara.id)!.picture).toBe(path);
    expect(researchFrom(read, uses).map((item) => item.name)).toEqual(["Research/Tides.md", "Attachments/mara.png", "Research/chart.pdf"]);
    expect(report).toMatchObject({ chapters: 3, entries: 3, notes: 1, links: 4 });
  });

  it("adds to the open book without doubling what is there", async () => {
    const { read, uses } = await load();
    const once = await importNotes(read, uses, null);
    for (const folder of ["Manuscript", "Manuscript/Part One"]) uses.set(folder, "skip");
    const twice = await importNotes(read, uses, once);
    expect(bible(twice.project).entries).toHaveLength(3);
    expect(bible(twice.project).entries.map((entry) => entry.page)).toEqual(bible(once.project).entries.map((entry) => entry.page));
    expect(twice.project.chapters).toHaveLength(3);
  });

  it("reads a folder named for a chapter as its scenes", async () => {
    const { read, uses } = await load({ "V/Draft/Chapter 1/b.md": "Second.", "V/Draft/Chapter 1/a.md": "First.", "V/Draft/Chapter 2/a.md": "Third." } as unknown as typeof vault);
    const { project, texts } = await importNotes(read, uses, null);
    expect(project.acts.map((act) => act.chapterIds.length)).toEqual([2]);
    expect(project.chapters.map((chapter) => [chapter.title, texts[chapter.id]])).toEqual([["Chapter 1", "First.\n\n---\n\nSecond."], ["Chapter 2", "Third."]]);
  });
});
