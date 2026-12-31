import JSZip from "jszip";
import { expect, it } from "vitest";
import mammoth from "mammoth";
import { WORD_STYLES, blocksFromHtml, blocksFromMarkdown } from "./blocks";
import { bookFromProject, sidesOf } from "./book";
import { compareProse } from "./compare";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { replaceEdits } from "./find";
import { pinNotes } from "./footnotes";
import { BOX_DESIGNS, docToProse, docToSource, lineBlocks, notesIn, parseProse, plainText, proseToDoc, readSource, serializeProse, sourceToDoc, wordCount } from "./markdown";
import { picturesIn } from "./pictures";
import { readReview } from "./reviewDocx";
import { createSample } from "./sample";
import { chapterForPosting } from "./serial";
import { applyEdits } from "./words";

const src = "assets/0123456789abcdef01234567.png";
const picture = `![A map](${src}){.left width=40% ratio=1.5}`;
const inside = `She went down ^[${picture}]to the river.^[A note.]`;
const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (char) => char.charCodeAt(0));
const { project } = createSample();
const id = project.chapters[0].id;
const book = (text: string) => bookFromProject({ ...project, chapters: project.chapters.slice(0, 1) }, { [id]: text }).slice(0, 1);
const roundTrips = (text: string) => {
  expect(serializeProse(parseProse(text))).toBe(text);
  expect(docToProse(proseToDoc(text))).toBe(text);
  expect(docToSource(sourceToDoc(text))).toBe(text);
  expect(docToProse(readSource(sourceToDoc(text)))).toBe(text);
};

it("keeps a picture where it stands inside a paragraph", async () => {
  roundTrips(inside);
  expect(proseToDoc(inside).content[0].content!.map((node) => node.type)).toEqual(["text", "inset", "text", "footnote"]);
  expect(notesIn(inside)).toEqual(["A note."]);
  expect(wordCount(inside)).toBe(6);
  expect(picturesIn([inside, picture])).toEqual([src]);
  expect(pinNotes("a", inside).prose).toBe(`She went down ^[${picture}]to the river.`);
  expect(compareProse(inside, inside.replace("40%", "50%")).rows[0].op).toBe("changed");
  const print = buildPrintHtml("T", book(inside), "trade", { pictures: { [src]: "x.png" } });
  expect(print).toMatch(/She went down <span class="picture left"[^>]*><img src="x.png"[^>]*><\/span>to the river\.<sup class="note-ref">1<\/sup>/);
  const chapter = async (text: string) => (await JSZip.loadAsync(await buildEpub("T", book(text), { pictures: { [src]: png } }))).file("OEBPS/chapter-001.xhtml")!.async("string");
  expect(await chapter(inside)).toMatch(/down <span class="picture left"[^>]*><img [^>]*><\/span>to/);
  // On a page of its own it can't be in a paragraph.
  expect(await chapter(inside.replace("}]to", " .own-page}]to"))).toMatch(/down to the river.*<\/p>\n<div class="picture own">/);
  const docx = await buildDocx("T", book(inside), { review: true, pictures: { [src]: png } });
  expect(await (await JSZip.loadAsync(docx)).file("word/document.xml")!.async("string")).toContain('relativeFrom="line"');
  expect(serializeProse((await readReview(docx.slice().buffer)).parts[0].after)).toBe(inside);
  expect(chapterForPosting({ title: "One" }, inside).text).toContain("down [Picture: A map]to the river.[1]");
});

it("sets poetry left, center and right, and in", async () => {
  const poem = "|^ *One*\n\n|     *two*\n\n|\n\n|> *three*";
  roundTrips(poem);
  expect(parseProse(poem).map((block) => ("side" in block ? block.side : undefined))).toEqual(["center", undefined, "right"]);
  expect(plainText("|> *three*").text).toBe("three");
  expect(lineBlocks("|^ One")[0]).toEqual({ block: 0, offset: -3 });
  expect(parseProse("| > quoted")[0]).toMatchObject({ inlines: [{ text: "> quoted" }] });
  expect(blocksFromMarkdown(poem).map((block) => block.type === "paragraph" && block.markdown)).toEqual(["|^ *One*", "|     *two*", "|", "|> *three*"]);
  expect(buildPrintHtml("T", book(poem), "trade")).toContain('<p class="verse start end right"><em>three</em></p>');
  expect(await (await JSZip.loadAsync(await buildDocx("T", book(poem)))).file("word/document.xml")!.async("string")).toContain('<w:jc w:val="center"/>');
});

it("puts messages on the side they were given, in every look", async () => {
  const talk = "> You wake.\n\n< I run.\n\nMara: No.\n\n\\> not a mark";
  for (const { type, look } of BOX_DESIGNS) if (type === "text") roundTrips(`:::text${look ? ` ${look}` : ""}\n\n${talk}\n\n:::`);
  // Looks from before there were drawings; other words are not a look.
  expect(serializeProse(parseProse(":::text round plain panel\nHi\n:::"))).toBe(":::text ai-dialogue\n\nHi\n\n:::");
  expect(serializeProse(parseProse(":::letter bordered\nHi\n:::"))).toBe(":::letter\n\nHi\n\n:::");
  expect(parseProse(":::text loud\n\nHi\n\n:::").some((block) => block.type === "text")).toBe(false);
  expect(sidesOf(["Mara: a", "Jo: b", "c"], ["right", null, null])).toEqual([true, true, true]);
  // A side chosen for one message is for that one alone.
  expect(sidesOf(["a", "b", "c"], [null, "right", null])).toEqual([false, true, false]);
  expect(sidesOf(["Mara: a", "Mara: b", "Mara: c"], [null, "right", null])).toEqual([false, true, false]);
  const text = ":::text caret\n\n> You wake.\n\n< I run.\n\n:::";
  const swapped = applyEdits(text, replaceEdits(text, [{ chapterId: "a", block: 1, at: 2, length: 3 } as never], () => "hide")).text;
  expect(swapped).toBe(text.replace("run", "hide"));
  expect(serializeProse((await readReview((await buildDocx("T", book(text), { review: true })).slice().buffer)).parts[0].after)).toBe(text);
  // An import, with a picture beside the scene break after it.
  const word = await buildDocx("T", book(`${text}\n\n${picture}\n\nShort.\n\n---\n\nBye.`), { pictures: { [src]: png } });
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(word) }, { styleMap: WORD_STYLES });
  const read = blocksFromHtml(value);
  expect(read.some((block) => block.type === "scene" || (block.type === "paragraph" && /^(\* \* \*|---)$/.test(block.markdown)))).toBe(true);
  const back = read.map((block) => (block.type === "paragraph" ? block.markdown : "")).join("\n\n");
  expect(back).toContain("\n\n> You wake.");
  expect(back).toContain("\n\n< I run.");
  const imported = blocksFromMarkdown(text).map((block) => (block.type === "paragraph" ? block.markdown : "")).join("\n\n");
  expect(serializeProse(parseProse(imported))).toBe(text);
});

it("puts a scene break below a picture, or beside one that lets it, and can keep words from its side", async () => {
  const scene = (more: string, from = picture) => `${from.replace("}", `${more}}`)}\n\nShe went.\n\n---\n\nHe left.`;
  roundTrips(scene(" .no-wrap .wrap-scenes"));
  const options = { pictures: { [src]: "x.png" } };
  expect(buildPrintHtml("T", book(scene("")), "trade", options)).toContain('<p class="scene">');
  expect(buildPrintHtml("T", book(scene(" .wrap-scenes")), "trade", options)).toContain('<p class="scene beside">');
  expect(buildPrintHtml("T", book(scene(" .no-wrap")), "trade", options)).toContain('class="picture left apart"');
  // The last picture before it has the say, wherever that one stands.
  expect(buildPrintHtml("T", book(`${scene(" .wrap-scenes")}\n\n${inside}\n\n---\n\nBye.`), "trade", options).match(/<p class="scene[^>]*>/g)).toEqual(['<p class="scene beside">', '<p class="scene">']);
  const chapter = await (await JSZip.loadAsync(await buildEpub("T", book(scene(" .wrap-scenes")), { pictures: { [src]: png } }))).file("OEBPS/chapter-001.xhtml")!.async("string");
  expect(chapter).toContain('<p class="scene beside">');
  const word = async (text: string) => {
    const docx = await buildDocx("T", book(text), { review: true, pictures: { [src]: png } });
    expect((await readReview(docx.slice().buffer)).parts[0].after.map((block) => block.type)).toContain("scene");
    return (await JSZip.loadAsync(docx)).file("word/document.xml")!.async("string");
  };
  expect(await word(scene(""))).toContain('<w:br w:type="textWrapping" w:clear="all"/>');
  for (const more of [" .wrap-scenes", " .no-wrap"]) expect(await word(scene(more))).not.toContain("w:clear");
  expect(await word(scene(" .no-wrap"))).not.toContain("wrapSquare");
  // So does a box, and words that already went below it leave the next one alone.
  expect((await word(`${picture}\n\n:::text caret\n\nHi.\n\n:::\n\n---\n\nBye.`)).match(/w:clear/g)).toHaveLength(1);
  // A picture with no words beside it goes below the one before.
  expect(await word(`${scene(" .wrap-scenes")}\n\n${picture.replace("}", " .no-wrap}")}`)).toContain("w:clear");
});
