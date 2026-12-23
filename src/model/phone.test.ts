import { describe, expect, it } from "vitest";
import { bringHome, homecomingText, marksOf, sameBook, type Copy } from "./phone";
import { addChapter, createEmptyProject, manuscriptOrder, parseProject, removeChapter } from "./project";

/** A desktop book of three chapters, and the same one as the phone opens it. */
function pair(): { desk: Copy; phone: Copy; ids: string[] } {
  let { project } = createEmptyProject("The Crossing");
  project = addChapter(addChapter(project).project).project;
  const ids = manuscriptOrder(project);
  const desk = { project, texts: Object.fromEntries(ids.map((id, at) => [id, `Words ${at}.`])) };
  return { desk, ids, phone: { project: { ...project, phone: { base: marksOf(desk) } }, texts: { ...desk.texts } } };
}
const write = (copy: Copy, id: string, text: string): Copy => ({ ...copy, texts: { ...copy.texts, [id]: text } });
const titles = (copy: Copy) => manuscriptOrder(copy.project).map((id) => copy.project.chapters.find((chapter) => chapter.id === id)!.title);
/** Everything goes through a saved file on the way. */
const saved = ({ project, texts }: Copy): Copy => ({ project: parseProject(JSON.stringify(project)), texts });

describe("work coming home from the phone", () => {
  it("brings in what only the phone changed and leaves what only the desktop changed", () => {
    const { desk, phone, ids } = pair();
    const home = bringHome(write(desk, ids[0], "Desk words."), saved(write(phone, ids[1], "Phone words.")));
    expect(home.texts).toEqual({ [ids[0]]: "Desk words.", [ids[1]]: "Phone words.", [ids[2]]: "Words 2." });
    expect(home.report).toMatchObject({ updated: ["Chapter Two"], added: [], both: [] });
  });

  it("keeps both versions of a chapter changed in both places", () => {
    const { desk, phone, ids } = pair();
    const home = bringHome(write(desk, ids[1], "Desk words."), write(phone, ids[1], "Phone words."));
    expect(home.texts[ids[1]]).toBe("Desk words.");
    expect(home.texts[`${ids[1]}-phone`]).toBe("Phone words.");
    expect(titles(home)).toEqual(["Chapter One", "Chapter Two", "Chapter Three"]);
    expect(home.project.cut).toEqual([`${ids[1]}-phone`]);
    expect(homecomingText(home.report)).toContain("both places");
  });

  it("changes nothing when the same file is brought in again, even after more desktop work", () => {
    const { desk, phone, ids } = pair();
    const file = write(write(phone, ids[1], "Phone words."), ids[2], "Phone too.");
    let home: Copy = saved(bringHome(write(desk, ids[2], "Desk words."), file));
    home = write(home, ids[1], "Phone words, polished.");
    const again = bringHome(home, file);
    expect(again.texts).toEqual(home.texts);
    expect(homecomingText(again.report)).toBe("Nothing new from the phone.");
  });

  it("takes later phone work too, into the same second copy where there is one", () => {
    const { desk, phone, ids } = pair();
    let home: Copy = bringHome(write(desk, ids[2], "Desk words."), write(write(phone, ids[1], "One."), ids[2], "One."));
    home = bringHome(home, write(write(phone, ids[1], "Two."), ids[2], "Two."));
    expect(home.texts).toMatchObject({ [ids[1]]: "Two.", [ids[2]]: "Desk words.", [`${ids[2]}-phone`]: "Two." });
    expect(manuscriptOrder(home.project)).toHaveLength(3);
    // The second copy is worked on here, so the next version gets its own.
    home = bringHome(write(home, `${ids[2]}-phone`, "Mine now."), write(phone, ids[2], "Three."));
    expect(Object.values(home.texts)).toEqual(expect.arrayContaining(["Desk words.", "Mine now.", "Three."]));
  });

  it("puts new chapters where the phone had them, once", () => {
    const { desk, phone, ids } = pair();
    const act = phone.project.acts[0];
    const file: Copy = {
      project: { ...phone.project, chapters: [...phone.project.chapters, { ...phone.project.chapters[0], id: "ch-new", title: "The Ferry" }], acts: [{ ...act, chapterIds: [ids[0], "ch-new", ids[1], ids[2]] }] },
      texts: { ...phone.texts, "ch-new": "New words." },
    };
    const home = bringHome(desk, file);
    expect(manuscriptOrder(home.project)).toEqual([ids[0], "ch-new", ids[1], ids[2]]);
    expect(new Set(home.project.chapters.map((chapter) => chapter.filename)).size).toBe(4);
    expect(bringHome(home, file).report.added).toEqual([]);
  });

  it("never deletes, and only brings back a deleted chapter with new words in it", () => {
    const { desk, phone, ids } = pair();
    const without = (copy: Copy, id: string): Copy => ({ ...copy, project: removeChapter(copy.project, id) });
    const kept = bringHome(desk, without(phone, ids[0]));
    expect(kept.texts[ids[0]]).toBe("Words 0.");
    expect(kept.report.kept).toEqual(["Chapter One"]);
    expect(manuscriptOrder(bringHome(without(desk, ids[0]), phone).project)).not.toContain(ids[0]);
    expect(bringHome(without(desk, ids[0]), write(phone, ids[0], "Still going.")).texts[ids[0]]).toBe("Still going.");
  });

  it("takes a title changed on the phone, unless it was changed here", () => {
    const { desk, phone, ids } = pair();
    const name = (copy: Copy, title: string): Copy => ({ ...copy, project: { ...copy.project, chapters: copy.project.chapters.map((chapter) => (chapter.id === ids[0] ? { ...chapter, title } : chapter)) } });
    expect(titles(bringHome(desk, name(phone, "The Bell")))[0]).toBe("The Bell");
    expect(titles(bringHome(name(desk, "The Storm"), name(phone, "The Bell")))[0]).toBe("The Storm");
  });

  it("does not take a difference in spacing for a change", () => {
    const { desk, phone, ids } = pair();
    const spaced = write(desk, ids[0], "One.\n\n\nTwo\nlines.");
    const file = write({ ...phone, project: { ...phone.project, phone: { base: marksOf(spaced) } } }, ids[0], "One.\n\nTwo lines.");
    expect(bringHome(spaced, file).texts[ids[0]]).toBe("One.\n\n\nTwo\nlines.");
  });

  it("knows a different book", () => {
    expect(sameBook(pair().desk.project, pair().phone.project)).toBe(false);
  });
});
