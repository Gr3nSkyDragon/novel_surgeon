import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { almanac, leaveOut, setAlmanac, setAlmanacPart } from "./almanac";
import { addBookPage, backPages, hasBookPage } from "./backPages";
import { addEntry, setValue, updateEntry } from "./bible";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { addEvent, setWhen } from "./plotting";
import { manuscriptOrder, parseProject } from "./project";
import { createSample } from "./sample";

const { project: sample, texts } = createSample();

function filled() {
  const bare = { ...sample, bible: undefined, plotting: undefined };
  const town = addEntry(bare, "place", "Harrow");
  let project = setValue(updateEntry(town.project, town.id, { summary: "A port of <salt>", page: "Twist: it sinks." }), town.id, "region", "On the coast");
  const mara = addEntry(project, "character", "Mara");
  project = setValue(updateEntry(mara.project, mara.id, { summary: "A diver" }), mara.id, "secrets", "She did it");
  const flood = addEvent(project, { title: "The great flood", when: "1840" });
  const chapter = manuscriptOrder(project)[0];
  project = addBookPage(setWhen(flood.project, chapter, "1888"), "almanac");
  return { project, town: town.id, mara: mara.id, flood: flood.id, chapter };
}

describe("the almanac", () => {
  it("is made of the timeline and the Story Bible, and never gives away a character's sheet or a page", () => {
    const { project, chapter } = filled();
    const sections = almanac(project);
    expect(sections.map((section) => section.title)).toEqual(["Timeline", "Places", "Characters"]);
    expect(sections[0].entries.map(({ term, definition }) => [term, definition])).toEqual([["1840", "The great flood"], ["1888", project.chapters.find((item) => item.id === chapter)!.title]]);
    expect(sections[1].entries[0]).toMatchObject({ term: "Harrow", definition: "A port of <salt>", details: [{ label: "Where it is", value: "On the coast" }] });
    expect(JSON.stringify(sections)).not.toMatch(/She did it|it sinks/);
  });

  it("remembers what the writer left out, through a save", () => {
    const { project, mara, chapter } = filled();
    const chosen = parseProject(JSON.stringify(leaveOut(leaveOut(setAlmanac(setAlmanacPart(project, "place", false), { brief: true }), mara, true), chapter, true)));
    expect(almanac(chosen).map((section) => [section.title, section.entries.length])).toEqual([["Timeline", 1]]);
    expect(almanac(chosen, true).map((section) => section.title)).toEqual(["Timeline", "Characters"]);
    expect(almanac(setAlmanacPart(leaveOut(chosen, mara, false), "place", true)).map((section) => section.title)).toEqual(["Timeline", "Places", "Characters"]);
    const plain = setAlmanac(chosen, { off: [], leftOut: [], brief: false });
    expect(plain.back!.almanac).toEqual({ hidden: undefined, text: "" });
  });

  it("is left out of the book when there is nothing in it", () => {
    const empty = addBookPage({ ...sample, bible: undefined, plotting: undefined }, "almanac");
    expect(hasBookPage(empty, "almanac")).toBe(true);
    expect(backPages(empty)).toEqual([]);
  });

  it("goes at the back of every export", async () => {
    const { project } = filled();
    const back = backPages(project);
    const book = bookFromProject(project, texts);
    const print = buildPrintHtml(project.title, book, "trade", { back });
    expect(print).toContain('back-page almanac opens-right"><h2>Almanac</h2>');
    expect(print).toContain("<h3>Places</h3>");
    expect(print).toContain('<p class="term"><b>Harrow</b>\u2002A port of &lt;salt&gt;<br/><i>Where it is:</i> On the coast</p>');
    const epub = await JSZip.loadAsync(await buildEpub(project.title, book, { back }));
    expect(await epub.file("OEBPS/almanac.xhtml")!.async("string")).toContain("<h2>Timeline</h2>");
    const word = await JSZip.loadAsync(await buildDocx(project.title, book, { back }));
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml).toContain("The great flood");
    expect(xml).toContain('w:val="Heading2"');
    expect(buildMarkdown(project, texts)).toContain("### Places\n\n**Harrow**: A port of <salt>  \n*Where it is:* On the coast");
  });
});
