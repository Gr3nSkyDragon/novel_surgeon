import { describe, expect, it } from "vitest";
import { addEntry, entryById, setValue, updateEntry } from "./bible";
import { addEvent, addLine, setStop, setWhen, storyOrder } from "./plotting";
import { addChapter, createEmptyProject, manuscriptOrder, parseProject, renameChapter } from "./project";
import { addRelation, relationsOf } from "./relations";
import {
  bindSeries,
  bringEntry,
  carryChanges,
  compareFields,
  fillGaps,
  fromSeriesId,
  joinEntries,
  moveInSeries,
  orderByDates,
  partEntry,
  readField,
  seriesChecks,
  seriesId,
  seriesOrder,
  setEverywhere,
  sharedEntries,
  writeField,
  type SeriesBook,
  type SeriesChange,
} from "./series";
import { parseShelves } from "./shelves";
import type { Project } from "./types";

function book(id: string, title: string, names: string[]): SeriesBook {
  let { project, texts } = createEmptyProject(title);
  project = renameChapter(project, project.chapters[0].id, names[0]);
  for (const name of names.slice(1)) project = addChapter(project, name, project.acts[0].id).project;
  for (const chapter of project.chapters) texts = { ...texts, [chapter.id]: `Words of ${chapter.title}.` };
  return { id, title, project, texts };
}
const entry = (home: SeriesBook, kind: "character" | "place", name: string): string => {
  const added = addEntry(home.project, kind, name);
  home.project = added.project;
  return added.id;
};
const apply = (books: SeriesBook[], change: SeriesChange) => books.map((item) => ({ ...item, project: change.get(item.id)?.(item.project) ?? item.project }));
const scene = (home: SeriesBook, chapter: number, details: object) => {
  const id = manuscriptOrder(home.project)[chapter];
  home.project = { ...home.project, chapters: home.project.chapters.map((item) => (item.id === id ? { ...item, beats: [...item.beats, { id: `beat_${home.id}_${chapter}_${item.beats.length}`, text: "", scene: details }] } : item)) };
};

describe("entries across a series", () => {
  it("puts the same person together by name or other name, once to a book, and never a person with a place", () => {
    const [a, b] = [book("a", "One", ["x"]), book("b~2", "Two", ["x"])];
    const mara = entry(a, "character", "Mara Holt");
    entry(a, "place", "Harrow");
    entry(b, "character", "Harrow");
    const twin = entry(b, "character", "mara");
    entry(b, "character", "Mara");
    b.project = updateEntry(b.project, twin, { aliases: ["Mara  Holt"] });
    const shared = sharedEntries([a, b]);
    expect(shared.map((item) => item.places.length)).toEqual([2, 1, 1, 1]);
    expect(shared[0].places.map((place) => place.entry.id)).toEqual([mara, twin]);
    expect(fromSeriesId(seriesId("b~2", twin))).toEqual({ bookId: "b~2", id: twin });
  });

  it("holds a tie through a rename and a save, and can be told apart or joined", () => {
    let books = [book("a", "One", ["x"]), book("b", "Two", ["x"]), book("c", "Three", ["x"])];
    for (const item of books) entry(item, "character", "Mara");
    books = apply(books, setEverywhere(sharedEntries(books)[0], { key: "summary", label: "In one line" }, "A diver"));
    books[1] = { ...books[1], project: parseProject(JSON.stringify(writeField(books[1].project, books[1].project.bible!.entries[0].id, "name", "Nora"))) };
    expect(sharedEntries(books)[0].places).toHaveLength(3);
    books = apply(books, partEntry(sharedEntries(books)[0], "c"));
    expect(sharedEntries(books).map((item) => item.places.length)).toEqual([2, 1]);
    const [pair, alone] = sharedEntries(books);
    books = apply(books, joinEntries(pair, alone)!);
    expect(sharedEntries(books)).toHaveLength(1);
    expect(joinEntries(sharedEntries(books)[0], sharedEntries(books)[0])).toBeNull();
  });

  it("compares field by field, fills gaps without writing over anything", () => {
    let books = [book("a", "One", ["x"]), book("b", "Two", ["x"])];
    const [first, second] = [entry(books[0], "place", "Harrow"), entry(books[1], "place", "Harrow")];
    books[0].project = writeField(setValue(updateEntry(books[0].project, first, { summary: "A port" }), first, "region", "North"), first, "extra:motto", "Salt first", "Motto");
    books[1].project = setValue(books[1].project, second, "region", "South");
    const states = () => Object.fromEntries(compareFields(sharedEntries(books)[0]).map((field) => [field.label, field.state]));
    expect(states()).toEqual({ Name: "same", "In one line": "gaps", "Where it is": "differs", Motto: "gaps" });
    books = apply(books, fillGaps(sharedEntries(books)[0]));
    expect(states()).toEqual({ Name: "same", "In one line": "same", "Where it is": "differs", Motto: "same" });
    expect(readField(entryById(books[1].project, second)!, "value:region")).toBe("South");
  });

  it("brings an entry into a book with its ties, and once only", () => {
    const [a, b] = [book("a", "One", ["x"]), book("b", "Two", ["x"])];
    const mara = entry(a, "character", "Mara");
    const jul = entry(a, "character", "Julian");
    a.project = addRelation(setValue(updateEntry(a.project, mara, { tier: "main", inGlossary: true }), mara, "want", "The bell"), mara, jul, "family").project;
    const there = entry(b, "character", "Julian");
    const brought = bringEntry(b.project, a.project, entryById(a.project, mara)!, "tie");
    expect(entryById(brought.project, brought.id)).toMatchObject({ name: "Mara", tier: "main", values: { want: "The bell" }, seriesId: "tie" });
    expect(entryById(brought.project, brought.id)!.inGlossary).toBeUndefined();
    expect(relationsOf(brought.project)).toMatchObject([{ from: brought.id, to: there, kind: "family" }]);
    expect(bringEntry(brought.project, a.project, entryById(a.project, mara)!, "tie").id).toBe(brought.id);
  });
});

describe("keeping books in step", () => {
  const pair = () => {
    const [a, b] = [book("a", "One", ["x"]), book("b", "Two", ["x"])];
    const ids = [a, b].map((item) => {
      const id = entry(item, "character", "Mara");
      item.project = updateEntry(item.project, id, { summary: "A diver" });
      return id;
    });
    return { a, b, ids };
  };

  it("carries a change where the other book said the same, or nothing", () => {
    const { a, b, ids } = pair();
    const after = setValue(updateEntry(a.project, ids[0], { name: "Nora", summary: "A smith" }), ids[0], "age", "30");
    const next = carryChanges(a.project, after, b.project);
    expect(entryById(next, ids[1])).toMatchObject({ name: "Nora", summary: "A smith", values: { age: "30" } });
    // And again from there: the two are still known as one.
    expect(entryById(carryChanges(after, updateEntry(after, ids[0], { summary: "Retired" }), next), ids[1])!.summary).toBe("Retired");
  });

  it("leaves words that differ on purpose, and books without the entry, alone", () => {
    const { a, b, ids } = pair();
    const own = updateEntry(b.project, ids[1], { summary: "A widow" });
    const after = updateEntry(a.project, ids[0], { summary: "A smith" });
    expect(carryChanges(a.project, after, own)).toEqual(own);
    const other = book("c", "Three", ["x"]).project;
    expect(carryChanges(a.project, after, other)).toBe(other);
    expect(carryChanges(a.project, a.project, own)).toBe(own);
  });

  it("carries relationships between people both books have", () => {
    const { a, b, ids } = pair();
    const [jul, twin] = [entry(a, "character", "Julian"), entry(b, "character", "Julian")];
    const linked = addRelation(a.project, ids[0], jul, "ally");
    const next = carryChanges(a.project, linked.project, b.project);
    expect(relationsOf(next)).toMatchObject([{ from: ids[1], to: twin, kind: "ally" }]);
  });
});

describe("one timeline", () => {
  const two = () => [book("a", "One", ["A1", "A2"]), book("b", "Two", ["B1", "B2"])];
  const names = (books: SeriesBook[], order: string[]) =>
    order.map((item) => {
      const { bookId, id } = fromSeriesId(item);
      const { project } = books.find((one) => one.id === bookId)!;
      return project.chapters.find((chapter) => chapter.id === id)?.title ?? project.plotting!.events.find((event) => event.id === id)!.title;
    });

  it("follows the shelf until the writer lays the stories into each other", () => {
    const books = two();
    const order = seriesOrder(books);
    expect(names(books, order)).toEqual(["A1", "A2", "B1", "B2"]);
    const moved = moveInSeries(books, order, order[2], 1);
    expect(names(books, moved.order)).toEqual(["A1", "B1", "A2", "B2"]);
    expect(moved.change.size).toBe(0);
    // New chapters and events find their place, and a book taken off leaves the rest as they were.
    books[0].project = addChapter(books[0].project, "A3", books[0].project.acts[0].id).project;
    books[1].project = addEvent(books[1].project, { title: "Before" }, manuscriptOrder(books[1].project)[0]).project;
    expect(names(books, seriesOrder(books, moved.order))).toEqual(["A1", "Before", "B1", "A2", "A3", "B2"]);
    expect(names([books[0]], seriesOrder([books[0]], moved.order))).toEqual(["A1", "A2", "A3"]);
    expect(names(books, seriesOrder(books, seriesOrder([books[0]])))).toEqual(["A1", "A2", "A3", "Before", "B1", "B2"]);
  });

  it("moves a chapter in its own book's Timeline when that is what changed", () => {
    const books = two();
    const order = seriesOrder(books);
    const { order: next, change } = moveInSeries(books, order, order[3], 0);
    expect([...change.keys()]).toEqual(["b"]);
    const after = apply(books, change);
    expect(names(after, storyOrder(after[1].project).map((id) => seriesId("b", id)))).toEqual(["B2", "B1"]);
    expect(names(after, seriesOrder(after, next))).toEqual(["B2", "A1", "A2", "B1"]);
  });

  it("lays the stories together by date, never changing the order inside a book", () => {
    const books = two();
    const date = (at: number, chapter: number, when: string) => (books[at].project = setWhen(books[at].project, manuscriptOrder(books[at].project)[chapter], when));
    date(0, 0, "1888");
    date(0, 1, "1890");
    date(1, 0, "March 1889");
    expect(names(books, orderByDates(books))).toEqual(["A1", "B1", "B2", "A2"]);
    date(1, 1, "1700");
    expect(names(books, orderByDates(books))).toEqual(["A1", "B1", "B2", "A2"]);
    const none = two();
    expect(orderByDates(none)).toEqual(seriesOrder(none));
  });
});

describe("continuity between books", () => {
  it("finds the dead walking, facts that disagree, and dates that clash, but only between the books", () => {
    const books = [book("a", "One", ["A1", "A2"]), book("b", "Two", ["B1", "B2"])];
    const [mara, twin] = books.map((item) => entry(item, "character", "Mara"));
    const [here, there] = books.map((item) => entry(item, "place", "Harrow"));
    scene(books[0], 1, { cast: [mara], leaves: [mara], when: "Day 40", place: here });
    scene(books[1], 0, { pov: twin, when: "Day 1", place: there });
    books[0].project = setValue(books[0].project, here, "history", "Founded 1700");
    books[1].project = setValue(books[1].project, there, "history", "Founded 1800");
    const checks = seriesChecks(books, bindSeries(books));
    expect(checks.map((check) => check.kind)).toEqual(["exit", "facts"]);
    expect(checks[0].text).toBe("**Mara** leaves the story in “A2 · One” but is in a scene after that.");
    expect(checks[1].text).toBe("**Harrow** isn’t described the same way in every book: history.");
    const dated = [book("a", "One", ["A1"]), book("b", "Two", ["B1", "B2"])];
    ["June 1890", "1880"].forEach((when, at) => (dated[at].project = setWhen(dated[at].project, manuscriptOrder(dated[at].project)[0], when)));
    expect(seriesChecks(dated, bindSeries(dated)).map((check) => check.text)).toEqual(["**“B1 · Two”** (“1880”) comes after “A1 · One” (“June 1890”) on the Timeline."]);
  });

  it("follows a plotline through the books, and says nothing of one that only one book has", () => {
    const books = ["a", "b", "c"].map((id) => book(id, id, ["1", "2", "3", "4"]));
    const line = (at: number, name: string, chapters: number[]) => {
      const added = addLine(books[at].project, name);
      books[at].project = chapters.reduce((project: Project, index) => setStop(project, manuscriptOrder(project)[index], added.id, true), added.project);
    };
    line(0, "The bell", [0]);
    line(1, "the bell", [0]);
    line(0, "The letter", [0]);
    const found = seriesChecks(books, bindSeries(books)).filter((check) => check.kind === "line");
    expect(found.map((check) => check.text)).toEqual(["The plotline **The bell** drops off after “1 · b” and doesn’t come back."]);
  });
});

it("keeps what makes a shelf a series", () => {
  const shelf = { id: "s", name: "Saga", bookIds: ["a"], synced: true, story: ["a~x", "a~y"], hidden: ["k"] };
  expect(parseShelves({ shelves: [{ ...shelf, story: ["a~x", 3, "a~y", "a~x"], extra: 1 }] })).toEqual([shelf]);
  expect(parseShelves([{ id: "t", name: "Loose", bookIds: [], synced: "yes", story: "no" }])).toEqual([{ id: "t", name: "Loose", bookIds: [] }]);
});
