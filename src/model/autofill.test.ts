import { describe, expect, it } from "vitest";
import { fillIn, isFirstPerson, proposeNames, proposeRest, whenOf, withNames, type NameChoice, type NamePick } from "./autofill";
import { addEntry, bible, entryById, setOverview, updateEntry } from "./bible";
import { bookText } from "./bibleMentions";
import { addBeat, createEmptyProject, updateBeat } from "./project";
import { setScene } from "./scenes";
import type { Project } from "./types";

const RIVER = `The next morning Mara Holt walked down to the ferry in Low Water. Mara wondered whether the boat would come. She remembered the last flood.

“You’re late,” said Julian. Mara’s brother Julian looked at the river. Julian shook his head.

“I know,” Mara said. She felt the cold in Low Water, and Mara Holt pulled her coat closed.

---

Two days later Julian stood alone in Ash Street. Julian thought about the letter. He wondered who had sent it. Julian felt sick.

Mrs. Vale opened the door in Ash Street. “Come in,” said Mrs. Vale. Mr. Vale nodded. “Sit down,” said Mr. Vale. Julian sat in Ash Street and waited.`;

function book(text = RIVER): { project: Project; texts: Record<string, string>; chapter: string } {
  const { project } = createEmptyProject("The River Road");
  const chapter = project.chapters[0].id;
  return { project, chapter, texts: { [chapter]: text } };
}
const keep = (pick: NamePick): NameChoice => ({ kind: pick.found.kind });
const run = (project: Project, texts: Record<string, string>, choice = keep) => {
  const picks = proposeNames(project, bookText(project, texts));
  return { picks, rest: proposeRest(withNames(project, picks, choice), texts) };
};

describe("filling in from the manuscript", () => {
  it("finds who and where, with the ways each is named together", () => {
    const { project, texts } = book();
    const names = run(project, texts).picks.map(({ found }) => [found.kind, found.name, found.aliases]);
    expect(names).toContainEqual(["character", "Mara Holt", ["Mara"]]);
    expect(names).toContainEqual(["character", "Julian", []]);
    expect(names).toContainEqual(["place", "Low Water", []]);
    expect(names).toContainEqual(["place", "Ash Street", []]);
  });

  it("keeps Mr. and Mrs. apart, and doesn't take contractions or days for names", () => {
    const { project, texts } = book(`${RIVER}\n\n“I’m sure,” said Mara. “I’ll go on Monday.” But I’m told I’ll miss it Monday. So I’m late, and I’ll run.`);
    const names = run(project, texts).picks.map(({ found }) => found.name);
    expect(names).toEqual(expect.arrayContaining(["Mr. Vale", "Mrs. Vale"]));
    expect(names.some((name) => /^I|Monday|But/.test(name))).toBe(false);
  });

  it("gives each scene a beat with who, where, when and through whose eyes", () => {
    const { project, texts } = book();
    const { rest } = run(project, texts);
    const done = fillIn(rest, new Set());
    const id = (name: string) => bible(done).entries.find((entry) => entry.name === name)!.id;
    const [one, two] = done.chapters[0].beats;
    expect(done.chapters[0].beats).toHaveLength(2);
    expect(one.text).toBe("“The next morning Mara Holt walked down to the ferry in Low Water.”");
    expect(one.scene).toMatchObject({ pov: id("Mara Holt"), place: id("Low Water"), when: "The next morning", status: "draft" });
    expect(one.scene!.cast).toEqual(expect.arrayContaining([id("Mara Holt"), id("Julian")]));
    expect(two.scene).toMatchObject({ pov: id("Julian"), place: id("Ash Street"), when: "Two days later" });
  });

  it("reads a tie the prose states", () => {
    const { project, texts } = book();
    const relations = bible(fillIn(run(project, texts).rest, new Set())).relations!;
    expect(relations).toContainEqual(expect.objectContaining({ kind: "family", note: "Julian is Mara Holt’s brother" }));
  });

  it("never changes what the writer filled in, and offers nothing twice", () => {
    const { project: empty, texts, chapter } = book();
    const mara = addEntry(empty, "character", "Mara Holt");
    let project = updateEntry(mara.project, mara.id, { summary: "Came home.", tier: "minor" });
    project = setOverview(addBeat(project, chapter), "pov", "Mine");
    const beat = project.chapters[0].beats[0].id;
    project = setScene(updateBeat(project, chapter, beat, "She waits"), chapter, beat, { when: "Dawn", status: "done" });
    const done = fillIn(run(project, texts).rest, new Set());
    expect(entryById(done, mara.id)).toMatchObject({ summary: "Came home.", tier: "minor", aliases: ["Mara"] });
    expect(bible(done).entries.filter((entry) => /Mara/.test(entry.name))).toHaveLength(1);
    expect(done.chapters[0].beats[0]).toMatchObject({ text: "She waits", scene: { when: "Dawn", status: "done", pov: mara.id } });
    expect(bible(done).overview.pov).toBe("Mine");
    const again = run(done, texts);
    expect(again.picks).toEqual([]);
    expect(again.rest.relations).toEqual([]);
    expect(again.rest.scenes.filter((pick) => pick.text)).toEqual([]);
  });

  it("leaves out what was unticked, and a later scene keeps its place", () => {
    const { project, texts, chapter } = book();
    const { rest } = run(project, texts, (pick) => (pick.found.name === "Julian" ? null : keep(pick)));
    const done = fillIn(rest, new Set([`${chapter}:0`]));
    expect(bible(done).entries.some((entry) => entry.name === "Julian")).toBe(false);
    expect(done.chapters[0].beats.map((beat) => !!beat.scene)).toEqual([false, true]);
  });

  it("puts a second name for someone under the first", () => {
    const { project, texts } = book();
    const picks = proposeNames(project, bookText(project, texts));
    const mara = picks.find((pick) => pick.found.name === "Mara Holt")!;
    const next = withNames(project, picks, (pick) => (pick.found.name === "Julian" ? { sameAs: mara.id } : keep(pick)));
    expect(entryById(next, mara.id)!.aliases).toEqual(["Mara", "Julian"]);
  });

  it("asks who the “I” is, and sees their scenes through them", () => {
    const { project, texts } = book(`I walked to the ferry and I waited for my boat. “Hello,” said Mara.\n\nMara smiled at me. I thought Mara looked tired. Mara sat by me. “Nick,” Mara said, “sit.” I sat by Nick Vale, my double. Nick laughed. Nick Vale left.`);
    const picks = proposeNames(project, bookText(project, texts));
    const named = withNames(project, picks, keep);
    expect(proposeRest(named, texts).needsNarrator).toBe(true);
    const nick = picks.find((pick) => pick.found.name === "Nick Vale")!;
    const told = proposeRest(named, texts, nick.id);
    expect(told.needsNarrator).toBe(false);
    expect(told.scenes[0].details.pov).toBe(nick.id);
    expect(told.relations.some((pick) => pick.from === nick.id || pick.to === nick.id)).toBe(true);
    expect(isFirstPerson([{ text: "“I know my way and I want my coat,” said Mara." }])).toBe(false);
  });

  it("reads datelines and leaves a scene with no time blank", () => {
    expect(whenOf([{ text: "June 14, 1893" }, { text: "Rain." }])).toBe("June 14, 1893");
    expect(whenOf([{ text: "Mara ran." }])).toBeUndefined();
  });
});
