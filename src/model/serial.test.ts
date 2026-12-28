import { describe, expect, it } from "vitest";
import { addChapter, createEmptyProject, manuscriptOrder } from "./project";
import { addDays, addSite, chapterForPosting, daysBetween, fillDates, parseSerial, postStyle, removeSite, serial, serialCalendar, serialPlan, setPost, setPostStyle, setSerial } from "./serial";

function book(count: number) {
  let { project } = createEmptyProject("Test");
  while (manuscriptOrder(project).length < count) project = addChapter(project, `Chapter ${manuscriptOrder(project).length + 1}`).project;
  return { project, ids: manuscriptOrder(project) };
}

describe("a chapter for posting", () => {
  it("keeps italics, breaks, quotes and poetry in plain tags, and nothing else", () => {
    const { html, text } = chapterForPosting({ title: "One & only" }, "She *ran* <fast>.\n\n---\n\n> A letter.\n\n| Rose\n\n| red\n\n|\n\n| Blue", { title: true, before: "Hello!", after: "Thanks.\nBye." });
    expect(html.split("\n")).toEqual([
      "<p>Hello!</p>",
      "<hr>",
      "<h2>One &amp; only</h2>",
      "<p>She <em>ran</em> &lt;fast&gt;.</p>",
      '<p style="text-align: center">* * *</p>',
      "<blockquote><p>A letter.</p></blockquote>",
      "<p>Rose<br>red</p>",
      "<p>Blue</p>",
      "<hr>",
      "<p>Thanks.</p>",
      "<p>Bye.</p>",
    ]);
    expect(text).toBe("Hello!\n\n* * *\n\nOne & only\n\nShe ran <fast>.\n\n* * *\n\nA letter.\n\nRose\nred\n\nBlue\n\n* * *\n\nThanks.\n\nBye.");
    expect(chapterForPosting({ title: "One" }, "Words.").html).toBe("<p>Words.</p>");
  });
});

describe("the posting plan", () => {
  it("puts chapters on the chosen weekdays, in order, past those already posted", () => {
    const { project, ids } = book(4);
    // 2026-03-09 is a Monday.
    const filled = fillDates(setPost(setSerial(project, { days: [1, 4] }), ids[0], { posted: "2026-03-05" }), "2026-03-10");
    expect(ids.map((id) => serial(filled).posts[id].date)).toEqual([undefined, "2026-03-12", "2026-03-16", "2026-03-19"]);
    expect(fillDates(setSerial(project, { days: [] }), "2026-03-10").serial!.posts).toEqual({});
  });

  it("counts the reserve, and only an unbroken run of it as ready", () => {
    const { project, ids } = book(5);
    let next = setPost(project, ids[0], { posted: "2026-03-05" });
    for (const at of [1, 2, 4]) next = setPost(next, ids[at], { finished: true });
    const plan = serialPlan(setPost(next, ids[1], { date: "2026-03-08" }), () => 10, "2026-03-09");
    expect([plan.posted, plan.reserve, plan.ready, plan.short?.chapter.id, plan.next?.chapter.id]).toEqual([1, 3, 2, ids[3], ids[1]]);
    expect(plan.rows.map((row) => row.late)).toEqual([false, true, false, false, false]);
  });

  it("takes a chapter as finished once its scenes are done, unless told otherwise", () => {
    const { project, ids } = book(1);
    const done = { ...project, chapters: project.chapters.map((chapter) => ({ ...chapter, beats: [{ id: "b", text: "x", scene: { status: "done" as const } }] })) } as typeof project;
    expect(serialPlan(done, () => 0, "2026-01-01").reserve).toBe(1);
    expect(serialPlan(setPost(done, ids[0], { finished: false }), () => 0, "2026-01-01").reserve).toBe(0);
  });

  it("counts days over a change of the clocks, and survives a damaged file", () => {
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(daysBetween("2026-10-20", "2026-11-05")).toBe(16);
    expect(parseSerial({ days: [9, 1, 1, "x"], format: "odd", posts: { a: { date: "soon", posted: "2026-01-02" }, gone: {} } }, new Set(["a"]))).toEqual({ days: [1], format: "rich", posts: { a: { posted: "2026-01-02" } } });
    expect(parseSerial(undefined, new Set())).toBeUndefined();
  });
});

describe("sites", () => {
  it("each keep a format and notes of their own", () => {
    let { project } = book(1);
    project = setPostStyle(project, { before: "Hello" });
    project = addSite(project, "Royal Road");
    expect(postStyle(serial(project))).toMatchObject({ before: "Hello", format: "rich" });
    project = setPostStyle(project, { before: "Rate it!", format: "html" });
    project = addSite(project, "royal road");
    expect(serial(project).sites).toHaveLength(1);
    const saved = parseSerial(JSON.parse(JSON.stringify(serial(project))), new Set())!;
    expect(postStyle(saved)).toMatchObject({ name: "Royal Road", before: "Rate it!", format: "html" });
    project = setSerial(project, { site: undefined });
    expect(postStyle(serial(project)).before).toBe("Hello");
    expect(serial(removeSite(project, saved.site!)).sites).toBeUndefined();
  });
});

describe("the calendar", () => {
  it("has an all-day event for each date to come, and lines no calendar refuses", () => {
    let { project, ids } = book(3);
    project = { ...project, title: "Rain, and; more", chapters: project.chapters.map((chapter) => (chapter.id === ids[1] ? { ...chapter, title: `Chapter 2: ${"né ".repeat(60)}` } : chapter)) };
    project = fillDates(setPost(project, ids[0], { date: "2026-02-26", posted: "2026-02-26" }), "2026-02-28");
    const { text, count } = serialCalendar(project, new Date("2026-02-27T10:00:00Z"));
    expect(count).toBe(2);
    expect(text).toContain("DTSTART;VALUE=DATE:20260302\r\nDTEND;VALUE=DATE:20260303\r\n");
    expect(text).toContain("X-WR-CALNAME:Rain\\, and\\; more");
    expect(text).toContain("DTSTAMP:20260227T100000Z");
    expect(text.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true);
    expect(text.replace(/\r\n /g, "")).toContain(`SUMMARY:Post Chapter 2: ${"né ".repeat(60).trim()}`);
  });
});
