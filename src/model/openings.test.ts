import JSZip from "jszip";
import { expect, it } from "vitest";
import { backPages, parseBack } from "./backPages";
import { newEntry } from "./bible";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { contentsActs } from "./frontPages";
import { openingOf, setOpening } from "./openings";
import { parseProject } from "./project";
import { readReview } from "./reviewDocx";
import { createSample } from "./sample";

const { project: sample, texts } = createSample();
const [one, two] = sample.chapters;
const project = setOpening(setOpening(sample, one.id, { subtitle: "In which it rains", epigraph: { quote: "The river\nremembers.", source: "- Old saying" } }), two.id, { omitFromContents: true });
const read = async (data: Uint8Array, name: RegExp) => (await Promise.all(Object.values((await JSZip.loadAsync(data)).files).filter((file) => name.test(file.name)).map((file) => file.async("string")))).join("\n");

it("keeps an opening, and nothing of an empty one", () => {
  expect(parseProject(JSON.stringify(project)).chapters[0]).toMatchObject({ subtitle: "In which it rains", epigraph: { quote: "The river\nremembers." } });
  expect(setOpening(project, one.id, { subtitle: " ", epigraph: { quote: "", source: "" } }).chapters[0]).toEqual(sample.chapters[0]);
  expect(openingOf({ epigraph: { quote: "", source: "Me" } })).toEqual({ subtitle: "", quote: [], source: "" });
});

it("prints it in every kind of file, and leaves a chapter out of the contents", async () => {
  const book = bookFromProject(project, texts);
  const epub = await buildEpub("T", book);
  const pages = await read(epub, /chapter-001\.xhtml$/);
  expect(pages).toContain("In which it rains</p>");
  expect(pages).toContain('<p>The river<br/>remembers.</p><p class="epigraph-source">— Old saying</p>');
  const nav = await read(epub, /nav\.xhtml$/);
  expect(nav).toContain("chapter-001");
  expect(nav).not.toContain("chapter-002");
  expect(await read(epub, /content\.opf$/)).toContain('idref="ch2"');
  expect(buildPrintHtml("T", book, "trade")).toContain('<p class="chapter-subtitle">In which it rains</p>\n<div class="epigraph">');
  expect(contentsActs(project).flatMap((act) => act.chapters.map((chapter) => chapter.id))).not.toContain(two.id);
  expect(buildMarkdown(project, texts)).toContain("*In which it rains*\n\n> The river  \n> remembers.  \n> — Old saying");
});

it("is not taken for prose when a reviewed copy comes back", async () => {
  const plain = await readReview((await buildDocx("T", bookFromProject(sample, texts), { review: true })).slice().buffer);
  const opened = await buildDocx("T", bookFromProject(project, texts), { review: true });
  expect(await read(opened, /document\.xml$/)).toContain("— Old saying");
  expect((await readReview(opened.slice().buffer)).parts[0].after).toEqual(plain.parts[0].after);
});

it("prints pronunciations when they are asked for", () => {
  const entry = { ...newEntry("place", "Xhara"), say: "ZAH-ra", summary: "A port.", inGlossary: true };
  const with_ = (say?: true) => backPages({ ...sample, bible: { ...sample.bible, entries: [entry] }, back: parseBack({ glossary: { text: "", say }, almanac: { text: "", say } }) } as never);
  expect(JSON.stringify(with_())).not.toContain("ZAH");
  const [almanac, glossary] = with_(true);
  expect(glossary.terms).toEqual([{ term: "Xhara", definition: "A port.", say: "ZAH-ra" }]);
  expect(almanac.sections!.find((section) => section.title === "Places")!.entries[0]).toMatchObject({ say: "ZAH-ra" });
  expect(buildPrintHtml("T", [], "trade", { back: [glossary] })).toContain("<b>Xhara</b> (ZAH-ra)");
});
