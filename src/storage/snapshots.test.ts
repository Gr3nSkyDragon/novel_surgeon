import { describe, expect, it } from "vitest";
import { createEmptyProject } from "../model/project";
import { packBook, unpackBook, writeBook } from "./bookFile";
import { memoryStore } from "./memory";
import { saveStudio } from "./projectIO";
import { deleteSnapshot, listSnapshots, readSnapshotFile, renameSnapshot, saveSnapshot, snapshotChapters, writeSnapshotFile } from "./snapshots";

describe("chapter snapshots", () => {
  it("keeps each one's words, newest first, and leaves other chapters' alone", async () => {
    const store = memoryStore();
    await saveSnapshot(store, "ch_1", "First draft", "One two three.", 1000);
    const second = await saveSnapshot(store, "ch_1", " Before the big cut ", "One *two*.\n\n---\n\nThree.", 2000);
    await saveSnapshot(store, "ch_2", "Other", "Elsewhere.", 3000);
    const found = await listSnapshots(store, "ch_1");
    expect(found.map(({ name, words }) => [name, words])).toEqual([["Before the big cut", 3], ["First draft", 3]]);
    expect(found[0]).toEqual(second);
    expect(found[0].prose).toBe("One *two*.\n\n---\n\nThree.");
  });

  it("renames and deletes one without touching the rest", async () => {
    const store = memoryStore();
    const one = await saveSnapshot(store, "ch_1", "One", "Words.", 1);
    const two = await saveSnapshot(store, "ch_1", "Two", "More words.", 2);
    await renameSnapshot(store, "ch_1", one, "Uno");
    await deleteSnapshot(store, "ch_1", two.id);
    expect(await listSnapshots(store, "ch_1")).toEqual([{ ...one, name: "Uno" }]);
  });

  it("reads back any name, and passes over files that aren't snapshots", () => {
    for (const name of ["", "a --> b", '{"x": "}"}', "Mara’s <draft>", "line\nbreak"]) {
      expect(readSnapshotFile("s", writeSnapshotFile({ name, at: 5, prose: "Hi." }))).toEqual({ id: "s", name, at: 5, words: 1, prose: "Hi." });
    }
    expect(readSnapshotFile("s", "Just some notes.")).toBeNull();
    expect(readSnapshotFile("s", "<!-- snapshot: {oops} -->\n\nHi.")).toBeNull();
  });

  it("goes along when the project is exported, and to the phone", async () => {
    const { project, texts } = createEmptyProject("The River Road");
    const id = project.chapters[0].id;
    const store = memoryStore();
    await saveStudio(store, project, texts);
    await saveSnapshot(store, id, "Kept", "As it was.", 9);
    const away = memoryStore();
    await writeBook(away, (await unpackBook(await packBook(store, project))).files);
    expect((await listSnapshots(away, id)).map((item) => item.prose)).toEqual(["As it was."]);
    const phone = await unpackBook(await packBook(store, project, { phone: true }));
    expect(phone.files.some((file) => file.path.startsWith("snapshots/"))).toBe(true);
  });
});

it("saves many chapters at once, but not empty or unchanged ones", async () => {
  const store = memoryStore();
  await saveSnapshot(store, "b", "Old", "Same.", 1);
  expect(await snapshotChapters(store, { a: "New words.", b: "Same.", c: " " }, ["a", "b", "c"], "Before “Line edit”")).toBe(1);
  expect((await listSnapshots(store, "a"))[0]).toMatchObject({ name: "Before “Line edit”", prose: "New words." });
  expect(await listSnapshots(store, "b")).toHaveLength(1);
});
