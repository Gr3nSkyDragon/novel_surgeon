import { describe, expect, it } from "vitest";
import { parseCalendar, pickedDate, replaceDate, setCalendar, writeDate, type StoryCalendar } from "./calendar";
import { storyChecks } from "./continuity";
import { addEvent, setWhen } from "./plotting";
import { addChapter, createEmptyProject, manuscriptOrder, parseProject } from "./project";
import { bindSeries, orderByDates, seriesChecks, type SeriesBook } from "./series";
import { addSetup, updateSetup } from "./setups";
import { compareMoments, readMoment } from "./storyTime";

const calendar: StoryCalendar = {
  months: [{ name: "Frost", days: 30 }, { name: "High Frost", days: 40 }, { name: "Thaw", days: 28 }],
  week: ["Moonday", "Tideday"],
  eras: [{ name: "Before the Fall", short: "BF", back: true }, { name: "Third Age", short: "TA" }],
};
const read = (text: string) => readMoment(text, calendar);

describe("a calendar of the story's own", () => {
  it("reads dates however they are put", () => {
    expect(read("12 High Frost 1024 TA, dawn")).toMatchObject({ date: 12, month: 2, year: 1024, era: 1, time: 5, dated: true });
    expect(read("the 3rd of Thaw, year 7 of the Third Age")).toMatchObject({ date: 3, month: 3, year: 7, era: 1 });
    expect(read("Frost 12, 1024")).toMatchObject({ date: 12, month: 1, year: 1024 });
    expect(read("Frost 12")).toMatchObject({ date: 12, month: 1 });
    expect(read("Thaw 40 TA")).toMatchObject({ month: 3, year: 40, era: 1, dated: false });
    expect(read("Moonday night")).toMatchObject({ dated: true, time: 22 });
    expect(read("Day 3, dawn")).toMatchObject({ day: 3, time: 5 });
    expect(read("that winter")).toBeNull();
    // Real dates still read as they always have.
    expect(read("12 March 1888")).toMatchObject({ date: 12, month: 3, year: 1888 });
    expect(read("12 March 1888")!.own).toBeUndefined();
  });

  it("puts dates in order, eras and all", () => {
    const before = (a: string, b: string) => compareMoments(read(a)!, read(b)!) < 0;
    expect(before("300 BF", "20 BF")).toBe(true);
    expect(before("20 BF", "1 TA")).toBe(true);
    expect(before("30 Frost 5 TA", "1 High Frost 5 TA")).toBe(true);
    // Its own dates and real ones can't be told apart in time.
    expect(compareMoments(read("4 Thaw 900 TA")!, read("4 March 1888")!)).toBe(0);
  });

  it("writes and picks dates, keeping the time of day", () => {
    expect(writeDate(calendar, { weekday: 1, date: 4, month: 3, year: 12, era: 1 })).toBe("Tideday, 4 Thaw 12 TA");
    expect(pickedDate(calendar, "Tideday, 4 Thaw 12 BF")).toEqual({ weekday: 1, date: 4, month: 3, year: 12, era: 0 });
    expect(replaceDate(calendar, "4 Thaw 12 TA, late evening", { date: 5, month: 1, year: 13, era: 1 })).toBe("5 Frost 13 TA, late evening");
  });

  it("gives a new name to the dates that use the old one", () => {
    const { project } = createEmptyProject("Test");
    const [id] = manuscriptOrder(project);
    const dated = addEvent(setWhen({ ...project, calendar }, id, "4 Frost 12 TA"), { title: "War", when: "2 Thaw 1 TA" }).project;
    const next = setCalendar(dated, calendar, [["Frost", "Thaw"], ["Thaw", "Frost"]]);
    expect(next.plotting!.when[id]).toBe("4 Thaw 12 TA");
    expect(next.plotting!.events[0].when).toBe("2 Frost 1 TA");
  });

  it("is kept with the book, and catches the Timeline out of order", () => {
    let { project } = createEmptyProject("Test");
    project = addChapter(project, "Two").project;
    const [one, two] = manuscriptOrder(project);
    project = setWhen(setWhen({ ...project, calendar }, one, "4 Thaw 12 TA"), two, "9 High Frost 12 TA");
    const back = parseProject(JSON.stringify(project));
    expect(back.calendar).toEqual(calendar);
    expect(storyChecks(back, {}).map((check) => check.kind)).toContain("order");
    expect(parseCalendar({ months: [{ name: " " }] })).toBeUndefined();
  });
});

describe("between the books of a series", () => {
  const book = (id: string, when: string): SeriesBook => {
    const { project } = createEmptyProject(id);
    const [chapter] = manuscriptOrder(project);
    return { id, title: id, texts: {}, project: { ...setWhen({ ...project, calendar }, chapter, when), chapters: project.chapters.map((item) => ({ ...item, beats: [{ id: `${id}-scene`, text: "" }] })) } };
  };

  it("lays the books into each other by their own dates", () => {
    const books = [book("a", "1 Frost 9 TA"), book("b", "1 Frost 40 BF")];
    expect(orderByDates(books)[0]).toMatch(/^b~/);
  });

  it("follows a payoff into another book", () => {
    const books = [book("a", "1 Frost 9 TA"), book("b", "1 Frost 10 TA")];
    const planted = addSetup(books[0].project, "a-scene", "The gun");
    const pay = (to: string, toBook: string) => [{ ...books[0], project: updateSetup(planted.project, planted.id, { to, toBook }) }, books[1]];
    const kinds = (list: SeriesBook[]) => seriesChecks(list, bindSeries(list)).map((check) => check.kind);
    expect(kinds(pay("b-scene", "b"))).toEqual([]);
    expect(kinds([...pay("b-scene", "b")].reverse())).toContain("early");
    expect(kinds(pay("cut", "b"))).toContain("gone");
    // Alone, the book takes the series' word for it.
    expect(storyChecks(pay("b-scene", "b")[0].project, {})).toEqual([]);
    expect(updateSetup(pay("b-scene", "b")[0].project, planted.id, { to: null }).setups![0]).toEqual({ id: planted.id, text: "The gun", from: "a-scene" });
  });
});
