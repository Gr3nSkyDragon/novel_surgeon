import { describe, expect, it } from "vitest";
import { addEntry, bible, entryById, parseBible, removeEntry, setValue, updateEntry } from "./bible";
import { cutPassage } from "./passages";
import { addLine, setCell, setLabel } from "./plotting";
import { addBeat, createEmptyProject, renameChapter, setSynopsis, updateBeat } from "./project";
import { addRelation, clearMapPlaces, mapLayout, placeOnMap, relationsOf, updateRelation } from "./relations";
import { renameEverywhere, renameHits, suggestPairs } from "./rename";
import { chapterMarks, startPass, touch } from "./revisions";
import { setScene } from "./scenes";
import { addSetup } from "./setups";
import { addVersion } from "./versions";
import { applyEdits } from "./words";

function book() {
  const created = createEmptyProject("The River Road");
  let { project } = created;
  const chapter = project.chapters[0].id;
  const mara = addEntry(project, "character", "Mara Holt");
  const julian = addEntry(mara.project, "character", "Julian Holt");
  project = updateEntry(julian.project, mara.id, { aliases: ["Mara", "Little Mara"], say: "MAH-ra HOLT" });
  project = setValue(project, julian.id, "want", "To find Mara.");
  project = renameChapter(setSynopsis(project, chapter, "Mara Holt returns."), chapter, "Mara");
  project = addBeat(project, chapter);
  project = updateBeat(project, chapter, project.chapters[0].beats[0].id, "Mara’s letter");
  const line = addLine(project);
  project = setCell(line.project, chapter, line.id, "Mara lies");
  const texts = { [chapter]: "Mara Holt came home. *Mara* Holt’s brother, Julian Holt, called Mara’s name.\n\nMARA HOLT\n\nTamara laughed. The mara is a hare. Holt slept." };
  return { project, texts, chapter, mara: mara.id, julian: julian.id, line: line.id };
}

function rename(from: ReturnType<typeof book>, to: string, skipped: string[] = []) {
  const entry = entryById(from.project, from.mara)!;
  const pairs = suggestPairs(from.project, entry, to);
  const result = renameEverywhere(from.project, from.texts, entry, pairs, new Set(skipped));
  const texts = Object.fromEntries(Object.entries(from.texts).map(([id, prose]) => [id, applyEdits(prose, result.edits[id] ?? []).text]));
  return { project: result.project(from.project), texts, count: result.count, hits: renameHits(from.project, from.texts, entry, pairs) };
}

describe("renaming someone everywhere", () => {
  it("suggests the short forms, and leaves a shared last name to the writer", () => {
    const { project, mara } = book();
    expect(suggestPairs(project, entryById(project, mara)!, "Nora Vane")).toEqual([
      { from: "Mara Holt", to: "Nora Vane" },
      { from: "Mara", to: "Nora" },
      { from: "Little Mara", to: "Little Nora" },
    ]);
  });

  it("changes the manuscript, outline, plot grid and Story Bible together", () => {
    const from = book();
    const { project, texts, count, hits } = rename(from, "Nora Vane");
    expect(texts[from.chapter]).toBe("Nora Vane came home. *Nora Vane*’s brother, Julian Holt, called Nora’s name.\n\nNORA VANE\n\nTamara laughed. The mara is a hare. Holt slept.");
    expect(project.chapters[0]).toMatchObject({ title: "Nora", synopsis: "Nora Vane returns." });
    expect(project.chapters[0].beats[0].text).toBe("Nora’s letter");
    expect(Object.values(project.plotting!.cells)).toEqual(["Nora lies"]);
    expect(entryById(project, from.mara)).toMatchObject({ name: "Nora Vane", aliases: ["Nora", "Little Nora"] });
    expect(entryById(project, from.mara)).not.toHaveProperty("say");
    expect(entryById(project, from.julian)).toMatchObject({ name: "Julian Holt", values: { want: "To find Nora." } });
    expect(count).toBe(hits.length);
    expect(new Set(hits.map((hit) => hit.group))).toEqual(new Set(["manuscript", "outline", "plot", "bible"]));
  });

  it("leaves the places the writer unticked", () => {
    const from = book();
    const { hits } = rename(from, "Nora Holt");
    const skipped = hits.filter((hit) => hit.group === "manuscript" && hit.found === "Mara").concat(hits.filter((hit) => hit.group === "plot"));
    const { project, texts, count } = rename(from, "Nora Holt", skipped.map((hit) => hit.id));
    expect(texts[from.chapter]).toContain("called Mara’s name");
    expect(texts[from.chapter]).toContain("Nora Holt came home");
    expect(Object.values(project.plotting!.cells)).toEqual(["Mara lies"]);
    expect(count).toBe(hits.length - skipped.length);
  });

  it("never touches an ordinary word, nor a longer name that isn't theirs", () => {
    const { project: start } = createEmptyProject("Book");
    const chapter = start.chapters[0].id;
    const rose = addEntry(start, "character", "Rose");
    const { project } = addEntry(rose.project, "place", "Rose Street");
    const texts = { [chapter]: "Rose rose early on Rose Street." };
    const entry = entryById(project, rose.id)!;
    const { edits } = renameEverywhere(project, texts, entry, suggestPairs(project, entry, "Lily"), new Set());
    expect(applyEdits(texts[chapter], edits[chapter]).text).toBe("Lily rose early on Rose Street.");
  });
});

describe("renaming in what is kept to come back to", () => {
  function kept() {
    const from = book();
    let { project } = from;
    const [chapter, beat] = [project.chapters[0].id, project.chapters[0].beats[0].id];
    project = addSetup(project, beat, "Mara’s ring").project;
    project = addVersion(project, { chapterId: chapter }, "Mara stays", "*Mara* Holt stayed.").project;
    const cut = cutPassage("Rain.\n\nMara Holt ran, and **Mara** fell.", chapter, "Mara", { block: 1, at: 0 }, { block: 1, at: 99 })!;
    project = { ...project, passages: [cut.passage] };
    project = startPass(project, "Mara’s voice", 1);
    project = touch(project, { [chapter]: "MARA HOLT came home. Tamara too." }, from.texts);
    project = setScene(setLabel(project, chapter, "Mara’s memory"), chapter, beat, { label: "flashback" });
    return { ...from, project };
  }

  it("changes setups, versions, cut passages, revision passes and labels", () => {
    const from = kept();
    const { project, count, hits } = rename(from, "Nora Vane");
    expect(project.setups![0].text).toBe("Nora’s ring");
    expect(project.versions!.find((version) => !version.onPage)).toMatchObject({ name: "Nora stays", prose: "*Nora Vane* stayed." });
    expect(project.passages![0]).toMatchObject({ from: "Nora", text: "Nora Vane ran, and **Nora** fell." });
    expect(project.revision!.passes[0].name).toBe("Nora’s voice");
    expect(project.revision!.bases[from.chapter][0].text).toBe("NORA VANE came home. Tamara too.");
    expect(project.plotting!.labels).toEqual({ [from.chapter]: "Nora’s memory" });
    expect(project.chapters[0].beats[0].scene).toEqual({ label: "flashback" });
    expect(JSON.stringify(project)).not.toMatch(/\bMara\b/);
    expect(count).toBe(hits.length);
    expect(new Set(hits.map((hit) => hit.id)).size).toBe(hits.length);
  });

  it("leaves those the writer unticked, and does not mark a rename as the pass's work", () => {
    const from = kept();
    const same = { ...from, project: { ...from.project, revision: { ...from.project.revision!, bases: { [from.chapter]: [{ pass: from.project.revision!.passes[0].id, text: from.texts[from.chapter] }] } } } };
    const all = rename(same, "Nora Vane");
    expect(chapterMarks(all.project, all.texts, from.chapter)).toEqual([]);
    const skipped = all.hits.filter((hit) => hit.id.startsWith("prose:version:"));
    expect(skipped).toHaveLength(1);
    expect(rename(same, "Nora Vane", [skipped[0].id]).project.versions!.find((version) => !version.onPage)!.prose).toBe("*Mara* Holt stayed.");
  });
});

describe("relationships", () => {
  it("links two entries once for each kind, and reads them back", () => {
    const { project, mara, julian } = book();
    const family = addRelation(project, mara, julian, "family");
    expect(addRelation(family.project, julian, mara, "family")).toEqual(family);
    const enemy = addRelation(family.project, julian, mara, "enemy");
    let next = updateRelation(enemy.project, family.id, { note: "Siblings" });
    expect(relationsOf(next, mara)).toHaveLength(2);
    next = placeOnMap(next, mara, { x: 10.4, y: 20 });
    expect(parseBible(JSON.parse(JSON.stringify(next.bible)), [])).toEqual(next.bible);
    // Two links made the same are one.
    const merged = updateRelation(next, enemy.id, { kind: "family" });
    expect(relationsOf(merged)).toEqual([{ id: enemy.id, from: julian, to: mara, kind: "family", note: "Siblings" }]);
    const gone = removeEntry(next, mara);
    expect(bible(gone)).not.toHaveProperty("relations");
    expect(bible(gone)).not.toHaveProperty("spots");
  });

  it("gives everyone a place of their own, and keeps where they were dragged", () => {
    let { project } = createEmptyProject("Book");
    for (let at = 0; at < 30; at += 1) project = addEntry(project, "character", `Person ${at}`).project;
    const spots = [...mapLayout(project).values()];
    expect(new Set(spots.map((spot) => `${spot.x},${spot.y}`)).size).toBe(30);
    const id = bible(project).entries[3].id;
    const moved = placeOnMap(project, id, { x: 900, y: 900 });
    expect(mapLayout(moved).get(id)).toEqual({ x: 900, y: 900 });
    expect(bible(clearMapPlaces(moved))).not.toHaveProperty("spots");
  });
});
