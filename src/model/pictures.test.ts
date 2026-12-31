import JSZip from "jszip";
import { expect, it } from "vitest";
import { bookPictures } from "./bible";
import { bookFromProject } from "./book";
import { compareProse } from "./compare";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { blockSpans, docToProse, lineBlocks, parseProse, plainText, proseToDoc, readSource, serializeProse, sourceToDoc, withoutNotes, wordCount } from "./markdown";
import { cutPassage, returnPassage } from "./passages";
import { readPicture, writePicture } from "./pictures";
import { createEmptyProject } from "./project";
import { chapterForPosting } from "./serial";
import { mergeProse } from "./mergeText";

const src = `assets/${"0a".repeat(12)}.png`;
const line = `![A map of the coast](${src}){.right width=40% ratio=1.5 .own-page}`;
const prose = `One two.\n\n${line}\n\nThree four five.`;
const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), (letter) => letter.charCodeAt(0));

it("reads and writes a picture, and nothing that only looks like one", () => {
  expect(writePicture(readPicture(line)!)).toBe(line);
  expect(readPicture(`![](${src})`)).toEqual({ src, place: "center", width: 100, ratio: 1.5 });
  for (const other of ["![x](https://example.com/a.png)", `See ![x](${src})`, "![x](assets/../a.png)"]) expect(readPicture(other)).toBeNull();
});

it("is a block with no words, the same in every way of counting them", () => {
  const blocks = parseProse(prose);
  expect(blocks.map((block) => block.type)).toEqual(["paragraph", "picture", "paragraph"]);
  expect(serializeProse(blocks)).toBe(prose);
  expect(docToProse(proseToDoc(prose))).toBe(prose);
  expect(docToProse(readSource(sourceToDoc(prose)))).toBe(prose);
  expect(blockSpans(prose).map(({ from, to }) => prose.slice(from, to))[1]).toBe(line);
  expect(lineBlocks(prose)[4]).toEqual({ block: 2, offset: 0 });
  expect([wordCount(prose), plainText(line).text]).toEqual([5, ""]);
  expect(withoutNotes(prose).split("\n")).toEqual(["One two.", "", "", "", "Three four five."]);
});

it("is compared, merged and cut whole", () => {
  const wider = prose.replace("40%", "60%");
  expect(compareProse(prose, wider).rows.filter((row) => row.op !== "same").map((row) => row.type)).toEqual(["picture", "picture"]);
  expect(serializeProse(mergeProse(parseProse(prose), parseProse(wider), parseProse(prose.replace("five", "six"))).blocks)).toBe(wider.replace("five", "six"));
  const cut = cutPassage(prose, "c", "One", { block: 0, at: 4 }, { block: 2, at: 5 }, 0)!;
  expect(cut.passage.text).toContain(line);
  expect(returnPassage(cut.prose, cut.passage).prose).toBe(prose);
});

it("goes into every kind of export", async () => {
  const { project } = createEmptyProject("Coast");
  const id = project.chapters[0].id;
  const texts = { [id]: prose };
  const book = bookFromProject(project, texts);
  expect(bookPictures(project, texts)).toEqual([src]);

  const epub = await JSZip.loadAsync(await buildEpub("Coast", book, { pictures: { [src]: png } }));
  const page = await epub.file("OEBPS/chapter-001.xhtml")!.async("text");
  expect(page).toContain(`<div class="picture own"><img src="images/picture-1.png" alt="A map of the coast"/></div>`);
  expect(await epub.file("OEBPS/content.opf")!.async("text")).toContain(`href="images/picture-1.png" media-type="image/png"`);
  expect(await (await JSZip.loadAsync(await buildEpub("Coast", book))).file("OEBPS/chapter-001.xhtml")!.async("text")).not.toContain("picture");

  const print = buildPrintHtml("Coast", book, "trade", { pictures: { [src]: "blob:here" } });
  expect(print).toContain(`<figure class="picture right" style="width: 40%"><img src="blob:here"`);
  // A tall one at full width would run off the page.
  const tall = bookFromProject(project, { [id]: `![](${src}){.center width=100% ratio=0.3}` });
  expect(Number(/center" style="width: ([\d.]+)%/.exec(buildPrintHtml("Coast", tall, "trade"))![1])).toBeLessThan(60);

  for (const design of [{ review: true }, {}]) {
    const word = await JSZip.loadAsync(await buildDocx("Coast", book, { ...design, pictures: { [src]: png } }));
    expect(await word.file("word/document.xml")!.async("text")).toContain("wrapSquare");
  }
  expect(buildMarkdown(project, texts)).toContain("*[Picture: A map of the coast]*");
  expect(chapterForPosting({ title: "One" }, prose).html).toContain("[Picture: A map of the coast]");
});
