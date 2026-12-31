import JSZip from "jszip";
import { expect, it } from "vitest";
import { blocksFromMarkdown } from "./blocks";
import { bookFromProject, senderOf, sidesOf } from "./book";
import { readFileSync } from "node:fs";
import { DRAWN, designsFile, svgOf } from "../../scripts/message-designs";
import { allArt, artOf, holdArt, parseArt } from "./boxArt";
import { compareProse } from "./compare";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { replaceEdits } from "./find";
import { blockSpans, docToProse, docToSource, lineBlocks, parseProse, proseToDoc, readSource, serializeProse, sourceToDoc, wordCount } from "./markdown";
import { cutPassage, returnPassage } from "./passages";
import { readReview } from "./reviewDocx";
import { createSample } from "./sample";
import { chapterForPosting } from "./serial";
import { applyEdits } from "./words";

const boxes = "She looked down.\n\n:::text\n\nMara: Where *are* you?\n\nJo: Outside.\n\nLook up.\n\n:::\n\n:::text\n\nMara: No.\n\n:::\n\n:::letter\n\nDear Jo,\n\nCome home.\n\n:::\n\n:::system\n\nLevel up!\n\nStrength: 12 > 13\n\n:::\n\nHe left.";

it("keeps boxes through the page and back, and in Show Markdown", () => {
  const blocks = parseProse(boxes);
  expect(blocks.map((block) => block.type)).toEqual(["paragraph", "text", "text", "text", "text", "letter", "letter", "system", "system", "paragraph"]);
  expect(serializeProse(blocks)).toBe(boxes);
  expect(proseToDoc(boxes).content.map((node) => [node.type, node.content?.length])).toEqual([["paragraph", 1], ["box", 3], ["box", 1], ["box", 2], ["box", 2], ["paragraph", 1]]);
  expect(docToProse(proseToDoc(boxes))).toBe(boxes);
  expect(docToSource(sourceToDoc(boxes))).toBe(boxes);
  expect(docToProse(readSource(sourceToDoc(boxes)))).toBe(boxes);
  expect(wordCount(boxes)).toBe(25);
});

it("reads a box written close together, and counts its lines alike everywhere", () => {
  const tight = "Hi.\n:::system\nOne\nTwo\n:::\nBye.";
  expect(parseProse(tight).map((block) => block.type)).toEqual(["paragraph", "system", "system", "paragraph"]);
  expect(blockSpans(tight).map(({ from, to }) => tight.slice(from, to))).toEqual(["Hi.", "One", "Two", "Bye."]);
  expect(lineBlocks(tight).map((line) => line?.block)).toEqual([0, undefined, 1, 2, undefined, 3]);
  expect(blockSpans(boxes)).toHaveLength(parseProse(boxes).length);
});

it("leaves a box that never closes, or runs over a scene break, as words", () => {
  for (const text of [":::text\n\nHi.", ":::letter\n\nHi.\n\n---\n\nBye.\n\n:::"]) expect(parseProse(text).some((block) => ["text", "letter"].includes(block.type))).toBe(false);
  const typed = { type: "doc" as const, content: [":::text", "Hi.", ":::"].map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })) };
  expect(proseToDoc(docToProse(typed))).toEqual(typed);
});

it("stays a box when its words are replaced, taken out, or cut and put back", () => {
  const swap = (block: number, length: number, to: string) => applyEdits(boxes, replaceEdits(boxes, [{ chapterId: "a", block, at: 0, length }], () => to)).text;
  expect(swap(5, 4, "Oh")).toBe(boxes.replace("Dear", "Oh"));
  expect(parseProse(swap(6, 10, "")).map((block) => block.type)).toEqual(["paragraph", "text", "text", "text", "text", "letter", "system", "system", "paragraph"]);
  const cut = cutPassage(boxes, "a", "A", { block: 2, at: 0 }, { block: 3, at: Infinity })!;
  expect(returnPassage(cut.prose, cut.passage).prose).toBe(boxes);
  expect(compareProse(boxes, boxes.replace("home", "back")).rows.filter((row) => row.op !== "same")).toHaveLength(1);
});

it("knows who sent a message", () => {
  expect([senderOf("Mara: Hi"), senderOf("It was 5:30 then"), senderOf("Look. This: that")]).toEqual(["Mara", "", ""]);
  expect(sidesOf(["Mara: Hi", "Jo: Hey", "You up?", "Mara: Yes"])).toEqual([false, true, true, false]);
});

const { project } = createSample();
const id = project.chapters[0].id;
const book = () => bookFromProject({ ...project, chapters: project.chapters.slice(0, 1) }, { [id]: boxes }).slice(0, 1);

it("exports them so they still read without styles", async () => {
  const zip = await JSZip.loadAsync(await buildEpub("T", book()));
  const epub = (await Promise.all(Object.values(zip.files).filter((file) => file.name.endsWith(".xhtml")).map((file) => file.async("string")))).join("\n");
  expect(epub.replace(/\n/g, "")).toContain('<blockquote class="text"><p><b class="sender">Mara:</b> Where <em>are</em> you?</p><p class="right"><b class="sender">Jo:</b> Outside.</p><p class="right">Look up.</p></blockquote><blockquote class="text">');
  const print = buildPrintHtml("T", book(), "trade");
  expect(print).toContain('<p class="box box-text right"><b class="sender">Jo:</b> Outside.</p>');
  expect(print).toContain('<p class="box box-system start">Level up!</p>');
  expect([epub, print].join("")).not.toContain(":::");
  const post = chapterForPosting({ title: "One" }, boxes);
  expect(JSON.stringify(post).replaceAll("\\n", "")).toContain("<blockquote><p>Dear Jo,</p><p>Come home.</p></blockquote>");
});

it("comes back from Word as it was", async () => {
  const file = await buildDocx("T", book(), { review: true });
  const { parts } = await readReview(file.slice().buffer);
  expect(serializeProse(parts[0].after)).toBe(boxes);
});

it("is kept by an import", () => {
  const text = blocksFromMarkdown(`${boxes}\n`).map((block) => (block.type === "paragraph" ? block.markdown : "")).join("\n\n");
  expect(serializeProse(parseProse(text))).toBe(boxes);
});

it("draws text messages in more than one way, and keeps each through Markdown, the page and Word", async () => {
  const looks = "Hi.\n\n:::text doubled\n\nMara: One.\n\n:::\n\n:::text pixelated\n\nMara: Two.\n\nJo: Three.\n\n:::\n\n:::text\n\nJo: Four.\n\n:::";
  expect(serializeProse(parseProse(looks))).toBe(looks);
  expect(docToProse(proseToDoc(looks))).toBe(looks);
  expect(docToProse(readSource(sourceToDoc(looks)))).toBe(looks);
  const [chapter] = bookFromProject({ ...project, chapters: project.chapters.slice(0, 1) }, { [id]: looks });
  const html = buildPrintHtml("T", [chapter], "trade");
  for (const name of ["box box-text doubled start end", "box box-text pixelated start", "box box-text pixelated end right", "box box-text start end"]) expect(html).toContain(`class="${name}"`);
  const { parts } = await readReview((await buildDocx("T", [chapter], { review: true })).slice().buffer);
  expect(serializeProse(parts[0].after)).toBe(looks);
  const epub = await JSZip.loadAsync(await buildEpub("T", [chapter]));
  expect(await epub.file("OEBPS/chapter-001.xhtml")!.async("string")).toContain('<blockquote class="text doubled">');
});

const download = readFileSync("website/designs/message-designs.json", "utf8");

it("leaves the designs drawn with AI out of the app, and lets nothing else through", () => {
  // npm run designs
  expect(download).toBe(designsFile());
  for (const design of DRAWN) expect(readFileSync(`website/designs/${design.id.slice(3)}.svg`, "utf8")).toBe(svgOf(design));
  const designs = parseArt(JSON.parse(download).designs)!;
  expect(designs).toMatchObject(DRAWN);
  expect(allArt().some(({ id }) => id.startsWith("ai-"))).toBe(false);
  const [good] = designs;
  expect(parseArt([{ ...good, id: "ai-x} body{" }, { ...good, art: '<image href="https://a.b/c.png"/>' }, { ...good, w: "9px" }, { ...good, cut: [1, 2, 3, "url(x)"] }, null])).toBeUndefined();
});

it("keeps a design that isn't here, as a plain box", async () => {
  const drawn = boxes.replaceAll(":::text", ":::text ai-roses");
  expect(artOf("ai-roses")).toBeUndefined();
  expect(docToProse(proseToDoc(drawn))).toBe(drawn);
  const chapters = bookFromProject({ ...project, chapters: project.chapters.slice(0, 1) }, { [id]: drawn }).slice(0, 1);
  expect(serializeProse((await readReview((await buildDocx("T", chapters, { review: true })).slice().buffer)).parts[0].after)).toBe(drawn);
  const epub = await JSZip.loadAsync(await buildEpub("T", chapters));
  expect(await epub.file("OEBPS/chapter-001.xhtml")!.async("string")).toContain('<blockquote class="text">');
});

it("keeps every drawn design in the text, Word, an ebook and print", async () => {
  holdArt(parseArt(JSON.parse(download).designs));
  expect(new Set(allArt().map((design) => design.id)).size).toBe(allArt().length);
  await Promise.all(
    allArt().map(async ({ id: look }) => {
      const drawn = boxes.replaceAll(":::text", `:::text ${look}`);
      const own = () => bookFromProject({ ...project, chapters: project.chapters.slice(0, 1) }, { [id]: drawn }).slice(0, 1);
      expect(docToProse(proseToDoc(drawn))).toBe(drawn);
      const { parts } = await readReview((await buildDocx("T", own(), { review: true })).slice().buffer);
      expect(serializeProse(parts[0].after)).toBe(drawn);
      expect((await buildDocx("T", own())).length).toBeGreaterThan(0);
      expect(buildPrintHtml("T", own(), "trade")).toContain(`box-text ${look}`);
      const zip = await JSZip.loadAsync(await buildEpub("T", own()));
      const files = await Promise.all(Object.values(zip.files).filter((file) => /\.(xhtml|css)$/.test(file.name)).map((file) => file.async("string")));
      expect(files.join("\n")).toContain(`<blockquote class="text ${look}">`);
      expect(files.join("\n")).toContain(`blockquote.${look} p`);
    }),
  );
});
