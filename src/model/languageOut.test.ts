import JSZip from "jszip";
import { afterEach, expect, it } from "vitest";
import { countWords } from "../../server/library";
import { bookFromProject } from "./book";
import { setBookLanguage } from "./bookLanguage";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { wordCount } from "./markdown";
import { createEmptyProject } from "./project";
import { smarten, typedPunctuation, setQuoteMarks } from "./punctuation";

const made = (language: string, prose: string) => {
  const project = setBookLanguage(createEmptyProject("Book").project, language);
  const id = project.chapters[0]?.id ?? "c1";
  if (!project.chapters.length) throw new Error("no chapter");
  return { project, texts: { [id]: prose } };
};
const part = async (bytes: Uint8Array, path: string) => (await JSZip.loadAsync(bytes)).file(path)!.async("string");
const type = (text: string) => {
  let out = "";
  for (const key of text) {
    out += key;
    const change = typedPunctuation(out);
    if (change) out = out.slice(0, out.length - change.take) + change.put;
  }
  return out;
};
afterEach(() => setQuoteMarks("curly"));

it("types each style's marks", () => {
  const said = `"Don't," she said. "He said 'no' twice."`;
  expect(type(said)).toBe("“Don’t,” she said. “He said ‘no’ twice.”");
  setQuoteMarks("low");
  expect(type(said)).toBe("„Don’t,“ she said. „He said ‚no‘ twice.“");
  expect(smarten(said)).toBe(type(said));
  setQuoteMarks("guillemets-spaced");
  expect(type(`"Bonjour", dit-il.`)).toBe("«\u202fBonjour\u202f», dit-il.");
  setQuoteMarks("corner");
  expect(type(`彼は"はい"と言った`)).toBe("彼は「はい」と言った");
});

it("prints the chosen marks in every export, and leaves a book with no choice as typed", async () => {
  const { project, texts } = made("de", "“Ja,” sagte *„sie“*.");
  const book = bookFromProject(project, texts);
  expect(buildMarkdown(project, texts)).toContain("„Ja,“ sagte");
  expect(buildPrintHtml("Book", book, "trade", { language: "de" })).toContain("„Ja,“");
  expect(await part(await buildDocx("Book", book, { language: "de" }), "word/document.xml")).toContain("„Ja,“");
  expect(await part(await buildDocx("Book", book, { language: "de" }), "word/styles.xml")).toContain(`<w:lang w:val="de"/>`);
  const plain = made("en", "\"Yes,\" she said.");
  expect(plain.project.quotes).toBeUndefined();
  expect(buildMarkdown(plain.project, plain.texts)).toContain("\"Yes,\" she said.");
});

it("turns a right-to-left book round", async () => {
  const { project, texts } = made("he", "״שלום״, אמרה.\n\nפסקה שנייה.");
  const book = bookFromProject(project, texts);
  const html = buildPrintHtml("Book", book, "trade", { language: "he" });
  expect(html).toContain(`<html lang="he" dir="rtl">`);
  const epub = await buildEpub("Book", book, { info: { language: "he" } });
  const zip = await JSZip.loadAsync(epub);
  const opf = Object.keys(zip.files).find((name) => name.endsWith(".opf"))!;
  expect(await zip.file(opf)!.async("string")).toContain(`<spine page-progression-direction="rtl">`);
  const docx = await buildDocx("Book", book, { language: "he" });
  expect(await part(docx, "word/styles.xml")).toContain("<w:pPrDefault><w:pPr><w:bidi/>");
  expect(await part(docx, "word/document.xml")).toContain("<w:rtl/>");
});

it("counts Chinese and Japanese by the character, and other scripts by the word", () => {
  for (const [text, count] of [["彼は「はい」と言った。", 8], ["안녕 하세요", 2], ["שלום עולם", 2], ["One two’s 三", 3]] as const) {
    expect(wordCount(text), text).toBe(count);
    expect(countWords(text), text).toBe(count);
  }
});
