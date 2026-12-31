import { describe, expect, it } from "vitest";
import { addRelation, relationsOf, removeRelation, updateRelation } from "./relations";
import { addEntry } from "./bible";
import { bringHome, marksOf, type Copy } from "./phone";
import { snapshotMarks, takeSnapshots } from "./phoneSnapshots";
import { addChapter, createEmptyProject, removeChapter } from "./project";
import { moveScene } from "./corkboard";
import { setScene } from "./scenes";
import { addSetup, removeSetup, updateSetup } from "./setups";
import type { Beat, Project } from "./types";
import { writeSnapshotFile } from "../storage/snapshots";

const beat = (id: string, scene?: Beat["scene"]): Beat => ({ id, text: id.toUpperCase(), ...(scene ? { scene } : {}) });

function book(): Copy {
  const start = createEmptyProject("River");
  const added = addChapter(start.project, "Two");
  const [one, two] = [start.project.chapters[0].id, added.id];
  let project: Project = { ...added.project, chapters: added.project.chapters.map((chapter) => ({ ...chapter, beats: chapter.id === one ? [beat("a"), beat("b", { status: "idea", cast: ["mara"] }), beat("c")] : [beat("d")] })) };
  project = { ...project, setups: [{ id: "s1", text: "The gun", from: "a" }] };
  return { project, texts: { [one]: "One.\n\n---\n\nTwo.\n\n---\n\nThree.", [two]: "Four." } };
}
/** The copy the phone gets. */
const out = (copy: Copy): Copy => ({ texts: { ...copy.texts }, project: { ...copy.project, phone: { base: marksOf(copy) } } });
const beats = (project: Project, at: number) => project.chapters[at].beats;
const ids = (project: Project) => project.chapters.map((chapter) => chapter.beats.map((item) => item.id).join(""));

describe("scenes from the phone", () => {
  it("changes nothing when nothing was done there", () => {
    const desk = book();
    const home = bringHome(desk, out(desk));
    expect(home.report.also).toEqual([]);
    expect(home.project.chapters).toEqual(desk.project.chapters);
    expect(home.project.setups).toEqual(desk.project.setups);
  });

  it("brings in a time label given or taken off there, and leaves it alone for a phone too old to know of them", () => {
    const desk = book();
    const [one] = desk.project.chapters.map((chapter) => chapter.id);
    const phone = out(desk);
    phone.project = setScene(phone.project, one, "b", { label: "flashback" });
    const home = bringHome(desk, phone);
    expect(beats(home.project, 0)[1].scene?.label).toBe("flashback");
    const off = out(home);
    off.project = setScene(off.project, one, "b", { label: undefined });
    expect(beats(bringHome(home, off).project, 0)[1].scene?.label).toBeUndefined();
    const old = out(desk);
    old.project.phone!.base!.scenes = { text: "1", title: "" };
    old.project = setScene(old.project, one, "b", { status: "done" });
    expect(beats(bringHome({ ...desk, project: setScene(desk.project, one, "b", { label: "dream" }) }, old).project, 0)[1].scene).toMatchObject({ label: "dream", status: "done" });
  });

  it("puts a note pinned there on the same words here", () => {
    const desk = book();
    const phone = out(desk);
    const [one] = desk.project.chapters.map((chapter) => chapter.id);
    phone.project = { ...phone.project, scratch: [{ id: "n", text: "Slow?", createdAt: 1, pin: { chapterId: one, block: 2, at: 0, length: 4, quote: "Two." } }] };
    const here = { ...desk, texts: { ...desk.texts, [one]: `New first.\n\n${desk.texts[one]}` } };
    expect(bringHome(here, phone).project.scratch?.[0].pin).toMatchObject({ chapterId: one, block: 3, quote: "Two." });
  });

  it("brings in each field changed there, beside those changed here", () => {
    const desk = book();
    const phone = out(desk);
    const [one] = desk.project.chapters.map((chapter) => chapter.id);
    phone.project = setScene(phone.project, one, "b", { status: "done", cast: ["mara", "tom"], when: "Dawn" });
    const here = { ...desk, project: setScene(desk.project, one, "b", { place: "harbor", cast: ["mara", "ann"], when: "Dusk" }) };
    const home = bringHome(here, phone);
    expect(beats(home.project, 0)[1].scene).toEqual({ status: "done", place: "harbor", cast: ["mara", "ann", "tom"], when: "Dusk (from the phone: Dawn)" });
    expect(home.report.also).toEqual(["1 scene changed in both places, so both versions are kept"]);
    // The same file again changes nothing.
    const again = bringHome(home, phone);
    expect(again.report.also).toEqual([]);
    expect(again.project.chapters).toEqual(home.project.chapters);
    // Said another way on the phone, it replaces what it said before.
    phone.project = setScene(phone.project, one, "b", { when: "Noon" });
    expect(beats(bringHome(home, phone).project, 0)[1].scene!.when).toBe("Dusk (from the phone: Noon)");
  });

  it("takes a status set back to one the phone sent before", () => {
    const desk = book();
    const [one] = desk.project.chapters.map((chapter) => chapter.id);
    const phone = out(desk);
    phone.project = setScene(phone.project, one, "b", { status: "draft" });
    let home: Copy = bringHome(desk, phone);
    home = { ...home, project: setScene(home.project, one, "b", { status: "done" }) };
    // Sent again without looking here, it is old news.
    expect(beats(bringHome(home, phone).project, 0)[1].scene!.status).toBe("done");
    const next = out(home);
    next.project = setScene(next.project, one, "b", { status: "draft" });
    expect(beats(bringHome(home, next).project, 0)[1].scene!.status).toBe("draft");
  });

  it("moves a scene with its words, also into another chapter, and keeps one added here", () => {
    const desk = book();
    const [one, two] = desk.project.chapters.map((chapter) => chapter.id);
    const phone = out(desk);
    const moved = moveScene(phone.project, phone.texts, { chapterId: one, index: 0 }, { chapterId: two, index: 1 })!;
    phone.project = moved.project;
    for (const [id, { text }] of Object.entries(moved.chapters)) phone.texts[id] = text;
    const here: Copy = { ...desk, project: { ...desk.project, chapters: desk.project.chapters.map((chapter) => (chapter.id === two ? { ...chapter, beats: [...chapter.beats, beat("e")] } : chapter)) } };
    const home = bringHome(here, phone);
    expect(ids(home.project)).toEqual(["bc", "dea"].map((item) => expect.stringMatching(new RegExp(`^[${item}]{${item.length}}$`))));
    expect(home.texts[two]).toBe("Four.\n\n---\n\nOne.");
    expect(ids(home.project)[0]).toBe("bc");
    // The setup still points at the scene that moved.
    expect(home.project.setups).toEqual(desk.project.setups);
  });

  it("keeps this order where both places rewrote the chapter", () => {
    const desk = book();
    const [one] = desk.project.chapters.map((chapter) => chapter.id);
    const phone = out(desk);
    const moved = moveScene(phone.project, phone.texts, { chapterId: one, index: 0 }, { chapterId: one, index: 3 })!;
    phone.project = moved.project;
    phone.texts[one] = moved.chapters[one].text;
    const home = bringHome({ ...desk, texts: { ...desk.texts, [one]: `${desk.texts[one]} More.` } }, phone);
    expect(ids(home.project)[0]).toBe("abc");
    expect(home.report.both).toHaveLength(1);
  });

  it("adds scenes, and leaves deleted ones deleted", () => {
    const desk = book();
    const [one, two] = desk.project.chapters.map((chapter) => chapter.id);
    const phone = out(desk);
    phone.project = { ...phone.project, chapters: phone.project.chapters.map((chapter) => (chapter.id === one ? { ...chapter, beats: [beat("a"), beat("x"), ...chapter.beats.slice(1)] } : chapter)) };
    const here = { ...desk, project: { ...desk.project, chapters: desk.project.chapters.map((chapter) => (chapter.id === one ? { ...chapter, beats: chapter.beats.filter((item) => item.id !== "c") } : chapter)) } };
    expect(ids(bringHome(here, phone).project)[0]).toBe("axb");
    // A chapter deleted here comes back when a scene of it was worked on there, with every scene.
    phone.project = setScene(phone.project, two, "d", { status: "done" });
    const back = bringHome({ ...desk, project: removeChapter(desk.project, two) }, phone);
    expect(back.project.chapters.find((chapter) => chapter.id === two)!.beats).toEqual([{ ...beat("d"), scene: { status: "done" } }]);
  });

  it("brings in marks, links between scenes and what sort a setup is, and leaves them for a phone too old to know of them", () => {
    const desk = book();
    const [one] = desk.project.chapters.map((chapter) => chapter.id);
    const details = { marks: ["irony" as const], irony: "He lied", link: "but" as const };
    const phone = out(desk);
    phone.project = setScene(updateSetup(phone.project, "s1", { kind: "question", to: "c", changes: "She knows" }), one, "b", details);
    const home = bringHome(desk, phone);
    expect(beats(home.project, 0)[1].scene).toMatchObject({ ...details, status: "idea" });
    expect(home.project.setups).toEqual([{ id: "s1", text: "The gun", from: "a", kind: "question", to: "c", changes: "She knows" }]);
    // An old phone drops what it doesn't know, and never had a record of it.
    const old = out(desk);
    old.project = setScene(old.project, one, "b", { status: "done" });
    const kept = bringHome({ ...desk, project: updateSetup(setScene(desk.project, one, "b", details), "s1", { kind: "twist" }) }, old).project;
    expect(beats(kept, 0)[1].scene).toMatchObject({ ...details, status: "done" });
    expect(kept.setups![0].kind).toBe("twist");
  });

  it("adds, links and removes setups", () => {
    const desk = book();
    const phone = out(desk);
    const made = addSetup(updateSetup(phone.project, "s1", { to: "d" }), "b", "The key");
    phone.project = made.project;
    const home = bringHome(desk, phone);
    expect(home.project.setups).toEqual([{ id: "s1", text: "The gun", from: "a", to: "d" }, { id: made.id, text: "The key", from: "b" }]);
    const next = out(home);
    next.project = removeSetup(next.project, "s1");
    expect(bringHome(home, next).project.setups!.map((setup) => setup.id)).toEqual([made.id]);
    // Changed here since, it stays.
    const changed = { ...home, project: updateSetup(home.project, "s1", { text: "The rifle" }) };
    expect(bringHome(changed, next).project.setups).toHaveLength(2);
  });

  it("goes on taking work from a book begun on the phone", () => {
    const phone = book();
    const [one] = phone.project.chapters.map((chapter) => chapter.id);
    const desk: Copy = { ...phone, project: { ...phone.project, phone: { brought: marksOf(phone) } } };
    const home = bringHome(desk, { ...phone, project: setScene(phone.project, one, "b", { status: undefined, place: "harbor" }) });
    expect(beats(home.project, 0)[1].scene).toEqual({ place: "harbor", cast: ["mara"] });
  });

  it("leaves scenes alone when an older phone app sent the book", () => {
    const desk = book();
    const phone = out(desk);
    phone.project = { ...phone.project, phone: { base: Object.fromEntries(Object.entries(phone.project.phone!.base!).filter(([id]) => !/^(scene|setup)/.test(id))) }, chapters: phone.project.chapters.map((chapter) => ({ ...chapter, beats: [] })) };
    expect(bringHome(desk, phone).project.chapters).toEqual(desk.project.chapters);
  });
});

describe("relationships from the phone", () => {
  function cast() {
    const start = createEmptyProject("River");
    const mara = addEntry(start.project, "character", "Mara");
    const tom = addEntry(mara.project, "character", "Tom");
    const link = addRelation(tom.project, mara.id, tom.id, "ally");
    return { desk: { project: link.project, texts: start.texts } as Copy, mara: mara.id, tom: tom.id, link: link.id };
  }

  it("adds, changes and removes them", () => {
    const { desk, mara, tom, link } = cast();
    const phone = out(desk);
    phone.project = addRelation(updateRelation(phone.project, link, { kind: "enemy", note: "Owes him" }), mara, tom, "family").project;
    const home = bringHome(desk, phone);
    expect(home.report.also).toEqual(["relationships updated"]);
    expect(relationsOf(home.project)).toEqual(relationsOf(phone.project));
    expect(bringHome(home, phone).report.also).toEqual([]);
    const next = out(home);
    next.project = removeRelation(next.project, link);
    expect(relationsOf(bringHome(home, next).project).map((item) => item.kind)).toEqual(["family"]);
  });

  it("keeps both notes, and this kind, when both places changed one", () => {
    const { desk, link } = cast();
    const phone = out(desk);
    phone.project = updateRelation(phone.project, link, { kind: "enemy", note: "Owes him" });
    const home = bringHome({ ...desk, project: updateRelation(desk.project, link, { kind: "romance", note: "Married" }) }, phone);
    expect(relationsOf(home.project)[0]).toMatchObject({ kind: "romance", note: "Married; from the phone: Owes him" });
  });
});

describe("snapshots from the phone", () => {
  const file = (name: string) => writeSnapshotFile({ name, at: 5, prose: "Words." });
  const path = (id: string) => `snapshots/ch_1/${id}.md`;

  it("adds new ones and new names once, and never brings back one deleted here", () => {
    const desk = { [path("a")]: file("First"), [path("b")]: file("Second") };
    const base = snapshotMarks(desk);
    const { [path("b")]: _, ...here } = desk;
    const brought = {};
    const sent = { ...desk, [path("a")]: file("First draft"), [path("c")]: file("New") };
    const { write, news } = takeSnapshots(here, sent, base, brought);
    expect(Object.keys(write)).toEqual([path("a"), path("c")]);
    expect(news).toEqual(["1 snapshot added", "1 snapshot renamed"]);
    expect(takeSnapshots({ ...here, ...write }, sent, base, brought).write).toEqual({});
    expect(takeSnapshots({}, sent, base, brought).write).toEqual({});
  });
});
