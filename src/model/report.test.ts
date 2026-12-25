import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { aggregate, profileChapter } from "../analysis/stats";
import type { Finding } from "../analysis/types";
import { boardScale, picturePdf } from "./boardPicture";
import { buildReportDocx } from "./exportReportDocx";
import { emptyHistory, recordEdit } from "./history";
import { insightsReport } from "./insightsReport";
import { outlineReport } from "./outlineReport";
import { addBeat, manuscriptOrder, setSynopsis, updateBeat } from "./project";
import { reportHtml, usualPaper, type Report } from "./report";
import { axis, chartSvg, type Chart } from "./reportCharts";
import { createSample } from "./sample";
import { addScratchNote, dictateIntoNote, notesFor, parseScratch } from "./scratch";

const { project, texts } = createSample();
const order = manuscriptOrder(project);
const input = order.map((id) => {
  const chapter = project.chapters.find((item) => item.id === id)!;
  return { id, title: chapter.title, prose: texts[id], tagId: chapter.colorTagId };
});
const stats = aggregate(input, input.map((chapter) => profileChapter(chapter.prose)));
const finding = (id: number, chapterId: string): Finding => ({ id: String(id), group: "style", label: "filter", message: `Note <${id}>`, excerpt: "she saw", line: id, column: 1, chapterId, chapterTitle: "" });
const now = new Date(2026, 11, 19, 9);

function writtenHistory() {
  const history = emptyHistory(now.getTime() - 3 * 86400000);
  recordEdit(history, "", "one two three", now.getTime() - 86400000, { value: 0 });
  history.log.push({ t: now.getTime() - 86400000, words: 3, text: "a", hash: "b" }, { t: now.getTime(), words: 9, text: "c", hash: "d" });
  return history;
}

const insights = () => insightsReport({ project, stats, findings: order.map((id, index) => finding(index + 1, id)), history: writtenHistory(), chain: -1, now });
const PNG = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (char) => char.charCodeAt(0));
const draw = (_: Chart) => Promise.resolve(PNG);

/** Every table row must have a cell for every column, or Word refuses the file. */
function checkTables(report: Report) {
  for (const block of report.blocks) {
    if (block.type === "table") for (const row of block.rows) expect(row.length, JSON.stringify(row)).toBe(block.columns.length);
  }
}

describe("reports", () => {
  it("puts the whole outline in one document, in order", async () => {
    let planned = addBeat(setSynopsis(project, order[0], "Mara <returns>.\n\nShe stays."), order[0]);
    const beat = planned.chapters.find((chapter) => chapter.id === order[0])!.beats.at(-1)!;
    planned = updateBeat(planned, order[0], beat.id, "The letter & the key");
    const report = outlineReport(planned, texts, now);
    const html = reportHtml(report, "letter");
    const at = order.map((id, index) => html.indexOf(`${index + 1}. ${project.chapters.find((chapter) => chapter.id === id)!.title}`));
    expect(at.every((value) => value > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html).toContain("<p>Mara &lt;returns&gt;.</p>");
    expect(html).toContain("<li>The letter &amp; the key</li>");
    expect(html).not.toContain(texts[order[0]].slice(0, 40));
    const word = await JSZip.loadAsync(await buildReportDocx(report, "a4", draw));
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml).toContain("The letter &amp; the key");
    expect(xml).toContain('w:w="11906"');
  });

  it("puts every part of Insights in one document", async () => {
    const report = insights();
    checkTables(report);
    const html = reportHtml(report, "letter");
    for (const part of ["Overview", "Word choice", "Style", "Rhythm and dialogue", "Structure and tags", "Line notes", "Writing history", "About these numbers"]) expect(html, part).toMatch(new RegExp(`<h2[^>]*>${part}</h2>`));
    for (const chapter of stats.chapters) expect(html).toContain(chapter.title);
    expect(html.match(/class="report-note"/g)?.length).toBe(order.length);
    expect(html).toContain("Note &lt;1&gt;");
    expect(html).not.toMatch(/undefined|NaN|Infinity|\[object/);
    expect(html).toContain("the chain between them is unbroken");
    const word = await JSZip.loadAsync(await buildReportDocx(report, "letter", draw));
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml.match(/<w:drawing>/g)!.length).toBe(report.blocks.filter((block) => block.type === "chart").length);
    expect(xml).not.toMatch(/undefined|NaN|Infinity/);
  });

  it("still makes a report for a book with nothing in it", async () => {
    const empty = aggregate([{ id: order[0], title: "One", prose: "", tagId: null }], [profileChapter("")]);
    const report = insightsReport({ project, stats: empty, findings: [], findingsNote: "Could not read it.", history: null, now });
    checkTables(report);
    const html = reportHtml(report, "letter");
    expect(html).not.toMatch(/undefined|NaN|Infinity/);
    expect(html).toContain("Could not read it.");
    await expect(buildReportDocx(report, "letter", draw)).resolves.toBeInstanceOf(Uint8Array);
  });

  it("draws charts that stay inside their frame", () => {
    expect(axis(7)).toEqual({ top: 7.5, ticks: [0, 2.5, 5, 7.5] });
    expect(axis(0).top).toBeGreaterThan(0);
    for (const count of [1, 7, 60, 200]) {
      const svg = chartSvg({ kind: "columns", title: "T", items: Array.from({ length: count }, (_, index) => ({ label: String(index + 1), value: index * 37 })) });
      for (const [, x] of svg.matchAll(/ x="(-?[\d.]+)"/g)) {
        expect(Number(x)).toBeGreaterThanOrEqual(0);
        expect(Number(x)).toBeLessThanOrEqual(660);
      }
      expect(svg).not.toMatch(/NaN|Infinity/);
    }
    expect(chartSvg({ kind: "bars", title: "T", items: [{ label: "<b>", value: 0 }] })).toContain("&lt;b&gt;");
  });

  it("picks the paper the writer's country uses", () => {
    expect(usualPaper("en-US")).toBe("letter");
    expect(usualPaper("en-GB")).toBe("a4");
  });
});

describe("board pictures", () => {
  it("wraps a picture in a PDF whose table of contents is right", () => {
    const pdf = picturePdf(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 300, 150, 100, 50, "Ideas é");
    const text = new TextDecoder("latin1").decode(pdf);
    expect(text).toContain("/MediaBox [0 0 75.00 37.50]");
    const table = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(table, table + 4)).toBe("xref");
    [...text.slice(table).matchAll(/(\d{10}) 00000 n/g)].forEach(([, start], index) => expect(text.slice(Number(start))).toMatch(new RegExp(`^${index + 1} 0 obj`)));
  });

  it("stays within what a browser can draw, however big the board", () => {
    for (const [width, height] of [[300, 200], [9000, 300], [12000, 9000], [60000, 40000]]) {
      const scale = boardScale(width, height);
      expect(scale).toBeLessThanOrEqual(3);
      expect(width * scale).toBeLessThanOrEqual(12001);
      expect(width * scale * height * scale).toBeLessThanOrEqual(60_000_001);
    }
  });
});

describe("notes for each page", () => {
  it("keeps every page's notes apart, through saving and loading", () => {
    const outline = addScratchNote(addScratchNote(project, "In the text").project, "About the shape", { page: "outline" });
    const spoken = dictateIntoNote(outline.project, null, "A face", { page: "brainstorm" });
    const saved = parseScratch(JSON.parse(JSON.stringify(spoken.project.scratch)));
    const texts = (view: Parameters<typeof notesFor>[1]) => notesFor(saved, view).map((note) => note.text);
    expect(texts("manuscript")).toEqual(["In the text"]);
    expect(texts("outline")).toEqual(["About the shape"]);
    // From when the Mood Board was a page of its own.
    expect(texts("brainstorm")).toEqual(["A face"]);
    expect(texts("analysis")).toEqual([]);
  });
});
