import { describe, expect, it } from "vitest";
import {
  addEntry,
  addFields,
  addTheme,
  BUILT_IN_TEMPLATES,
  bible,
  entriesOf,
  entryById,
  fieldsFromText,
  glossary,
  hiddenFields,
  moveExtra,
  parseTemplates,
  placeEntry,
  removeEntry,
  removeExtra,
  removeTheme,
  setBookSheet,
  setExtra,
  setKindInGlossary,
  setOverview,
  setValue,
  sheetOf,
  templateFromText,
  toggleThemeChapter,
  updateEntry,
  updateTheme,
  visibleFields,
} from "./bible";
import { addLine, plotting, updateLine } from "./plotting";
import { createEmptyProject, manuscriptOrder, parseProject, removeChapter } from "./project";
import type { Project } from "./types";

function book(): Project {
  return createEmptyProject("Bible").project;
}

function withCharacter(name = "Mara") {
  return addEntry(book(), "character", name);
}

describe("overview and themes", () => {
  it("keeps what each overview field says, and forgets one emptied", () => {
    let project = setOverview(book(), "logline", "A woman goes home to a river that wants her back.");
    project = setOverview(project, "comps", "The Shipping News");
    expect(bible(project).overview).toEqual({ logline: "A woman goes home to a river that wants her back.", comps: "The Shipping News" });
    expect(bible(setOverview(project, "comps", "")).overview).toEqual({ logline: "A woman goes home to a river that wants her back." });
  });

  it("adds themes, ties them to chapters, and takes them out", () => {
    const start = book();
    const [chapter] = manuscriptOrder(start);
    const { project: added, id } = addTheme(start);
    let project = updateTheme(added, id, { statement: "Grief can't be outrun.", shows: "The river keeps everything." });
    project = toggleThemeChapter(project, id, chapter);
    expect(bible(project).themes[0]).toMatchObject({ statement: "Grief can't be outrun.", chapterIds: [chapter] });
    expect(bible(toggleThemeChapter(project, id, chapter)).themes[0].chapterIds).toEqual([]);
    expect(bible(removeTheme(project, id)).themes).toEqual([]);
  });

  it("describes plotlines, which the Overview lists as subplots", () => {
    const { project, id } = addLine(book(), "The flood");
    expect(plotting(updateLine(project, id, { note: "Who opened the sluice?" })).lines[0].note).toBe("Who opened the sluice?");
  });
});

describe("entries", () => {
  it("starts a character as a side character on the book's sheet", () => {
    const { project, id } = withCharacter();
    const entry = entryById(project, id)!;
    expect(entry).toMatchObject({ kind: "character", name: "Mara", tier: "side", aliases: [], extra: [] });
    expect(sheetOf(project, entry)).toBe("short");
  });

  it("gives a place its own fields, and no sheet, role or tier", () => {
    const { project, id } = addEntry(book(), "place", "The weir");
    const entry = entryById(project, id)!;
    expect(entry.tier).toBeUndefined();
    expect(visibleFields(project, entry).map((field) => field.label)).toEqual(["Where It Is", "What It's Like", "History"]);
  });

  it("drops the character's role and sheet when it becomes another kind, keeping its words", () => {
    const { project: start, id } = withCharacter("The Ferryman");
    let project = updateEntry(start, id, { role: "Mentor", sheet: "full", summary: "Keeps the crossing." });
    project = updateEntry(project, id, { kind: "group" });
    const entry = entryById(project, id)!;
    expect(entry).toMatchObject({ kind: "group", summary: "Keeps the crossing." });
    expect(entry.role).toBeUndefined();
    expect(entry.sheet).toBeUndefined();
    expect(entry.tier).toBeUndefined();
  });

  it("clears a field given as undefined", () => {
    const { project: start, id } = withCharacter();
    const project = updateEntry(updateEntry(start, id, { role: "Protagonist" }), id, { role: undefined });
    expect("role" in entryById(project, id)!).toBe(false);
  });

  it("keeps a short-sheet field's words when switching to the full sheet and back", () => {
    const { project: start, id } = withCharacter();
    let project = setValue(start, id, "want", "To sell the house");
    project = setValue(project, id, "fears", "Deep water");
    const short = entryById(project, id)!;
    expect(visibleFields(project, short).map((field) => field.key)).toEqual(["want", "need", "flaw", "arc"]);
    expect(hiddenFields(project, short)).toEqual(["fears"]);
    project = updateEntry(project, id, { sheet: "full" });
    const full = entryById(project, id)!;
    expect(visibleFields(project, full).find((field) => field.key === "want")?.value).toBe("To sell the house");
    expect(visibleFields(project, full).find((field) => field.key === "fears")?.value).toBe("Deep water");
    expect(hiddenFields(project, full)).toEqual([]);
  });

  it("follows the book's sheet unless the character has its own", () => {
    const { project: start, id } = withCharacter();
    const project = setBookSheet(start, "full");
    expect(sheetOf(project, entryById(project, id)!)).toBe("full");
    const own = updateEntry(project, id, { sheet: "short" });
    expect(sheetOf(own, entryById(own, id)!)).toBe("short");
    expect(bible(setBookSheet(project, "short")).sheet).toBeUndefined();
  });

  it("adds fields from a template once, leaving out names the sheet already has", () => {
    const { project: start, id } = withCharacter();
    const template = BUILT_IN_TEMPLATES.find((item) => item.id === "want-need")!;
    const project = addFields(start, id, template.fields);
    const labels = entryById(project, id)!.extra.map((field) => field.label);
    expect(labels).toEqual(["Why They Can't Have Both", "What They'll Give Up"]);
    expect(addFields(project, id, template.fields)).toBe(project);
  });

  it("fills, moves and removes an added field", () => {
    const { project: start, id } = withCharacter();
    let project = addFields(start, id, ["Scent", "Favorite song"]);
    const [scent, song] = entryById(project, id)!.extra;
    project = setExtra(project, id, scent.id, { value: "River mud and lilac" });
    project = moveExtra(project, id, song.id, -1);
    expect(entryById(project, id)!.extra.map((field) => [field.label, field.value])).toEqual([
      ["Favorite song", ""],
      ["Scent", "River mud and lilac"],
    ]);
    expect(moveExtra(project, id, song.id, -1)).toEqual(project);
    expect(entryById(removeExtra(project, id, scent.id), id)!.extra.map((field) => field.label)).toEqual(["Favorite song"]);
  });

  it("lists characters by tier, then by name", () => {
    let project = book();
    for (const [name, tier] of [["Zed", "main"], ["Ada", "minor"], ["Mara", "main"], ["Julian", "side"]] as const) {
      const added = addEntry(project, "character", name);
      project = updateEntry(added.project, added.id, { tier });
    }
    expect(entriesOf(project, "character").map((entry) => entry.name)).toEqual(["Mara", "Zed", "Julian", "Ada"]);
  });

  it("removes an entry", () => {
    const { project, id } = withCharacter();
    expect(bible(removeEntry(project, id)).entries).toEqual([]);
  });
});

describe("glossary", () => {
  it("runs A to Z across kinds, numbers in order, unnamed entries left out", () => {
    let project = book();
    for (const [kind, name] of [["term", "weir"], ["character", "Mara"], ["place", "Bridge 10"], ["place", "Bridge 9"], ["thing", ""]] as const) project = addEntry(project, kind, name).project;
    expect(glossary(project).map((entry) => entry.name)).toEqual(["Bridge 9", "Bridge 10", "Mara", "weir"]);
  });

  it("puts a whole kind in the printed glossary, or takes it out", () => {
    let project = addEntry(book(), "term", "Sluice").project;
    project = addEntry(project, "character", "Mara").project;
    project = setKindInGlossary(project, "term", true);
    expect(glossary(project, true).map((entry) => entry.name)).toEqual(["Sluice"]);
    expect(glossary(setKindInGlossary(project, "all", false), true)).toEqual([]);
  });
});

describe("templates from a file", () => {
  it("takes the headings as fields, without the file's title", () => {
    const text = "# Character sheet\n\n## Name\nwhatever\n## Wound:\n\n### **Ghost**\n";
    expect(fieldsFromText(text)).toEqual(["Name", "Wound", "Ghost"]);
  });

  it("keeps a lone top heading as a field", () => {
    expect(fieldsFromText("# Wound\n")).toEqual(["Wound"]);
  });

  it("takes each line when there are no headings, without bullets, numbers or repeats", () => {
    const text = "- Want:\r\n2. Need\n\n* want\n  • Lie they believe  \n";
    expect(fieldsFromText(text)).toEqual(["Want", "Need", "Lie they believe"]);
  });

  it("names a template after its title heading, or else its file", () => {
    expect(templateFromText("# Villain sheet\n## Wound\n## Lie\n", "x.md")).toEqual({ name: "Villain sheet", fields: ["Wound", "Lie"] });
    expect(templateFromText("Wound\nLie\n", "my_villain-sheet.txt")).toEqual({ name: "my villain sheet", fields: ["Wound", "Lie"] });
  });

  it("stops at sixty fields", () => {
    expect(fieldsFromText(Array.from({ length: 80 }, (_, index) => `Field ${index}`).join("\n"))).toHaveLength(60);
  });

  it("reads saved templates back, dropping broken ones", () => {
    expect(parseTemplates([{ id: "t", name: " Mine ", fields: ["A", " ", 3, "B"] }, { id: "x", name: "Empty", fields: [] }, null, "nope"])).toEqual([{ id: "t", name: "Mine", fields: ["A", "B"] }]);
    expect(parseTemplates("nope")).toEqual([]);
  });
});

describe("saving", () => {
  it("comes back the same from project.json", () => {
    const start = book();
    const [chapter] = manuscriptOrder(start);
    let project = setOverview(start, "premise", "What if the river remembered?");
    const theme = addTheme(project);
    project = toggleThemeChapter(updateTheme(theme.project, theme.id, { statement: "Home moves." }), theme.id, chapter);
    const added = addEntry(project, "character", "Mara");
    project = updateEntry(added.project, added.id, { aliases: ["Mar"], summary: "Comes home.", role: "Protagonist", tier: "main", sheet: "full", inGlossary: true, say: "MAH-ruh", matchCase: true, exclude: ["Mara Bay"] });
    project = addFields(setValue(project, added.id, "want", "To leave again"), added.id, ["Scent"]);
    project = setBookSheet(project, "full");
    expect(parseProject(JSON.stringify(project)).bible).toEqual(project.bible);
  });

  it("forgets themes' chapters that are gone, and leaves a book without a bible as it was", () => {
    const start = book();
    const [chapter] = manuscriptOrder(start);
    const theme = addTheme(start);
    const project = removeChapter(toggleThemeChapter(theme.project, theme.id, chapter), chapter);
    expect(parseProject(JSON.stringify(project)).bible?.themes[0].chapterIds).toEqual([]);
    expect(parseProject(JSON.stringify(book())).bible).toBeUndefined();
  });

  it("mends what it can and drops what it can't", () => {
    const raw = { ...book(), bible: { entries: [{ id: "a", kind: "dragon", name: "Smoke", tier: "boss", values: { x: 3, want: "Gold" }, extra: [{ id: "f" }] }, { name: "no id" }], themes: "none" } };
    const entries = parseProject(JSON.stringify(raw)).bible!.entries;
    expect(entries).toEqual([{ id: "a", kind: "term", name: "Smoke", aliases: [], summary: "", page: "", values: { want: "Gold" }, extra: [] }]);
  });
});

describe("the order of the lists", () => {
  const names = (project: Project) => entriesOf(project, "character").map((entry) => `${entry.tier} ${entry.name}`);

  it("goes by name until something is dragged, then keeps the writer's order, also when saved", () => {
    let project = book();
    for (const name of ["Ada", "Ben", "Cal"]) project = addEntry(project, "character", name).project;
    expect(names(project)).toEqual(["side Ada", "side Ben", "side Cal"]);
    const cal = entriesOf(project, "character")[2];
    project = placeEntry(project, cal.id, 0, "side");
    expect(names(project)).toEqual(["side Cal", "side Ada", "side Ben"]);
    expect(names(parseProject(JSON.stringify(project)))).toEqual(["side Cal", "side Ada", "side Ben"]);
    expect(names(addEntry(project, "character", "Abe").project).at(-1)).toBe("side Abe");
  });

  it("moves a character to another tier, and starts one where the writer asks", () => {
    const first = addEntry(book(), "character", "Ada", "main");
    const second = addEntry(first.project, "character", "Ben");
    expect(names(second.project)).toEqual(["main Ada", "side Ben"]);
    expect(names(placeEntry(second.project, second.id, 0, "main"))).toEqual(["main Ben", "main Ada"]);
  });
});
