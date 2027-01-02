import { describe, expect, it } from "vitest";
import { addEntry, bible, entryById, parseBible, placeEntry, setValue, sheetSections, updateEntry } from "./bible";
import { addType, entryTypes, inFolders, relabeled, removeType, renameFolder, STARTER_TYPES, typeFile, typeFromText, updateType } from "./entryTypes";
import { createEmptyProject } from "./project";
import { bringEntry, compareFields, fillGaps, sharedEntries, writeField } from "./series";
import { templateFromText } from "./bible";

const ship = STARTER_TYPES[1];

function withShip() {
  const typed = addType(createEmptyProject("Types").project, ship);
  const added = addEntry(typed.project, "thing", "The Petrel");
  const project = updateEntry(added.project, added.id, { type: typed.id });
  return { project, type: typed.id, id: added.id, captain: entryTypes(project)[0].fields[1].id };
}

describe("the writer's own types", () => {
  it("gives an entry the type's fields, and survives being saved", () => {
    const { project, id, captain } = withShip();
    expect(sheetSections(project, entryById(project, id)!)[0].fields.map((field) => field.label)).toEqual(ship.fields);
    const filled = setValue(project, id, captain, "Mara");
    expect(parseBible(JSON.parse(JSON.stringify(filled.bible)), [])).toEqual(filled.bible);
  });

  it("keeps the words of a field that is taken off, and of a type that is removed", () => {
    const { project, id, type, captain } = withShip();
    const filled = setValue(project, id, captain, "Mara");
    const fewer = updateType(filled, type, { fields: entryTypes(filled)[0].fields.filter((field) => field.id !== captain) });
    expect(entryById(fewer, id)!.extra).toMatchObject([{ label: "Captain", value: "Mara" }]);
    const none = removeType(filled, type);
    expect(entryById(none, id)).toMatchObject({ kind: "thing", values: {}, extra: [{ label: "Captain", value: "Mara" }] });
    expect(entryById(none, id)!.type).toBeUndefined();
    expect(bible(none).types).toBeUndefined();
  });

  it("drops the type when the entry is made another kind", () => {
    const { project, id } = withShip();
    expect(entryById(updateEntry(project, id, { kind: "place" }), id)!.type).toBeUndefined();
  });

  it("is shared as a file and read back", () => {
    const { project } = withShip();
    const text = typeFile(entryTypes(project)[0]);
    expect(typeFromText(text, templateFromText(text, "Ship.md"))).toEqual(ship);
  });

  it("reads back a shared type with one field or none", () => {
    for (const fields of [["Class"], []]) {
      const text = typeFile({ id: "t", name: "Ship", plural: "Ships", kind: "thing", fields: fields.map((label) => ({ id: label, label })) });
      expect(typeFromText(text, templateFromText(text, "Ship.md"))).toEqual({ name: "Ship", plural: "Ships", kind: "thing", fields });
    }
  });

  it("keeps a field's id through a rename and a new order", () => {
    const fields = [{ id: "a", label: "One" }, { id: "b", label: "Two" }];
    expect(relabeled(fields, ["Two", "Uno"])).toEqual([{ id: "b", label: "Two" }, { id: "a", label: "Uno" }]);
  });

  it("goes along when an entry is brought into another book", () => {
    const { project, id, type } = withShip();
    const brought = bringEntry(createEmptyProject("Next").project, project, entryById(project, id)!, "tie");
    expect(entryTypes(brought.project)[0].id).toBe(type);
    expect(entryById(brought.project, brought.id)!.type).toBe(type);
  });
});

describe("types on a shelf", () => {
  it("compares a type's fields by name, and writes them where they belong", () => {
    const { project, id, captain } = withShip();
    const here = setValue(project, id, captain, "Mara");
    const other = addEntry(createEmptyProject("Two").project, "thing", "The Petrel");
    const shelf = [here, other.project].map((book, index) => ({ id: `b${index}`, title: "", project: book, texts: {} }));
    const [shared] = sharedEntries(shelf);
    expect(compareFields(shared).find((field) => field.label === "Captain")).toMatchObject({ values: ["Mara", ""], state: "gaps" });
    const filled = fillGaps(shared).get("b1")!(other.project);
    expect(entryById(filled, other.id)!.extra).toMatchObject([{ label: "Captain", value: "Mara" }]);
    expect(entryById(writeField(here, id, "extra:captain", "Orr"), id)!.values[captain]).toBe("Orr");
  });
});

describe("subgroups", () => {
  const housed = () => {
    let project = createEmptyProject("Folders").project;
    for (const [name, folder] of [["Ana", "House Vey"], ["Bo", "House Vey/Servants"], ["Cy", undefined]] as const) {
      const added = addEntry(project, "character", name);
      project = updateEntry(added.project, added.id, { folder });
    }
    return project;
  };

  it("nests entries", () => {
    const top = inFolders(bible(housed()).entries);
    expect(top.entries.map((entry) => entry.name)).toEqual(["Cy"]);
    expect(top.folders[0]).toMatchObject({ path: "House Vey", entries: [{ name: "Ana" }], folders: [{ path: "House Vey/Servants", entries: [{ name: "Bo" }] }] });
  });

  it("renames a subgroup with what is in it, and lets go of one with no name", () => {
    const all = () => true;
    const folders = (project: ReturnType<typeof housed>) => bible(project).entries.map((entry) => entry.folder);
    expect(folders(renameFolder(housed(), all, "House Vey", "House Orr"))).toEqual(["House Orr", "House Orr/Servants", undefined]);
    expect(folders(renameFolder(housed(), all, "House Vey", ""))).toEqual([undefined, "Servants", undefined]);
  });

  it("moves an entry into a subgroup and out again", () => {
    const project = housed();
    const cy = bible(project).entries[2].id;
    const moved = placeEntry(project, cy, 0, "side", "House Vey");
    expect(entryById(moved, cy)!.folder).toBe("House Vey");
    expect("folder" in entryById(placeEntry(moved, cy, 0, "side", ""), cy)!).toBe(false);
  });
});
