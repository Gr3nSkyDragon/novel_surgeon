import { describe, expect, it } from "vitest";
import { addEntry, addFields, addTheme, bible, removeEntry, setOverview, setValue, updateEntry, updateTheme } from "./bible";
import { bringHome, marksOf, readPages, takePages, writePages } from "./phone";
import { createEmptyProject, parseProject } from "./project";
import type { Project } from "./types";

function start() {
  let { project } = createEmptyProject("The Crossing");
  const mara = addEntry(project, "character", "Mara");
  project = setValue(mara.project, mara.id, "flaw", "Proud.");
  project = setOverview(project, "logline", "A ferry, a letter.");
  const base = marksOf({ project, texts: {} });
  /** The phone's page as a file, through the reader the desktop uses. */
  const send = (desk: Project, phone: Project) => {
    const pages = readPages(writePages({ book: { title: "The Crossing", chapters: project.chapters.map((chapter) => chapter.id) }, base, bible: bible(phone) }))!;
    const taken = takePages(desk, pages, pages.base);
    return { ...taken, project: parseProject(JSON.stringify(taken.project)) };
  };
  return { project, id: mara.id, base, send };
}
const entry = (project: Project, id: string) => bible(project).entries.find((item) => item.id === id)!;

describe("the Story Bible coming home from the phone", () => {
  it("changes nothing when nothing was written", () => {
    const { project, send } = start();
    const { project: after, news } = send(project, project);
    expect(news).toEqual([]);
    expect(after.bible).toEqual(project.bible);
  });

  it("joins different fields of one character changed in both places", () => {
    const { project, id, send } = start();
    const desk = setValue(project, id, "need", "Forgiveness.");
    const phone = updateEntry(setValue(project, id, "flaw", "Proud, and afraid of water."), id, { summary: "The ferryman's daughter." });
    const { project: after, news } = send(desk, phone);
    expect(entry(after, id)).toMatchObject({ summary: "The ferryman's daughter.", values: { need: "Forgiveness.", flaw: "Proud, and afraid of water." } });
    expect(news).toEqual(["1 Story Bible entry updated"]);
  });

  it("keeps both versions of a field changed in both places, once", () => {
    const { project, id, send } = start();
    const desk = updateEntry(setValue(project, id, "flaw", "Desk."), id, { name: "Mara Vance" });
    const phone = updateEntry(setValue(project, id, "flaw", "Phone."), id, { name: "Marah" });
    const first = send(desk, phone);
    expect(entry(first.project, id)).toMatchObject({ name: "Mara Vance", page: "From the phone, name: Marah", values: { flaw: "Desk.\n\nFrom the phone: Phone." } });
    expect(send(first.project, phone)).toMatchObject({ news: [], project: { bible: first.project.bible } });
    // Later words from the phone take the place of its earlier ones.
    expect(entry(send(first.project, setValue(phone, id, "flaw", "Phone, again.")).project, id).values.flaw).toBe("Desk.\n\nFrom the phone: Phone, again.");
  });

  it("adds new entries, fields, and themes, and updates them on the next send", () => {
    const { project, id, send } = start();
    const added = addEntry(addFields(project, id, ["Song"]), "place", "The Ferry");
    const theme = addTheme(added.project);
    const phone = updateTheme(theme.project, theme.id, { statement: "Grief can't be outrun." });
    const first = send(project, phone);
    expect(entry(first.project, added.id)).toMatchObject({ kind: "place", name: "The Ferry" });
    expect(entry(first.project, id).extra).toMatchObject([{ label: "Song" }]);
    expect(first.project.bible!.themes).toMatchObject([{ statement: "Grief can't be outrun." }]);
    const second = send(first.project, updateEntry(phone, added.id, { name: "The Old Ferry" }));
    expect(entry(second.project, added.id).name).toBe("The Old Ferry");
    expect(second.project.bible!.entries).toHaveLength(2);
  });

  it("deletes what was deleted there, unless it was worked on here, and does not bring back what was deleted here", () => {
    const { project, id, send } = start();
    const { project: after, news } = send(project, removeEntry(project, id));
    expect([bible(after).entries, news]).toEqual([[], ["1 Story Bible entry deleted"]]);
    const worked = send(setValue(project, id, "flaw", "New."), removeEntry(project, id));
    expect(entry(worked.project, id).values.flaw).toBe("New.");
    expect(worked.news).toEqual([]);
    expect(bible(send(removeEntry(project, id), project).project).entries).toEqual([]);
  });

  it("takes a Bible begun on the phone without covering what is here", () => {
    const { project, id } = start();
    const page = readPages(writePages({ bible: { overview: { logline: "Mine.", tone: "Wry." }, themes: [], entries: [] } }))!;
    const { project: after } = takePages(project, page, page.base);
    expect(after.bible!.overview).toEqual({ logline: "A ferry, a letter.\n\nFrom the phone: Mine.", tone: "Wry." });
    expect(entry(after, id)).toEqual(entry(project, id));
  });

  it("comes with the whole book, unless an older phone app opened it", () => {
    const { project, id, base } = start();
    const phone = setValue(project, id, "flaw", "Phone.");
    const home = (marks: typeof base) => entry(bringHome({ project, texts: {} }, { project: { ...phone, phone: { base: marks } }, texts: {} }).project, id).values.flaw;
    expect(home(base)).toBe("Phone.");
    expect(home(Object.fromEntries(Object.entries(base).filter(([key]) => !key.startsWith("bible"))))).toBe("Proud.");
  });
});
