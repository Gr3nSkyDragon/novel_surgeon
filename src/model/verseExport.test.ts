import JSZip from "jszip";
import { expect, it } from "vitest";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { createSample } from "./sample";

const poem = "She sang.\n\n| *Low tide,*\n\n|   *and the bell*\n\n|\n\n| *asks again.*\n\nHe left.";

function book() {
  const { project } = createSample();
  return bookFromProject(project, Object.fromEntries(project.chapters.map((chapter) => [chapter.id, poem])));
}
const files = async (data: Uint8Array, name: RegExp) => {
  const zip = await JSZip.loadAsync(data);
  return (await Promise.all(Object.values(zip.files).filter((file) => name.test(file.name)).map((file) => file.async("string")))).join("\n");
};
const lines = ['<p class="verse start"><em>Low tide,</em></p>', '<p class="verse end">\u00a0\u00a0<em>and the bell</em></p>', '<p class="verse start end"><em>asks again.</em></p>'];

it("exports the lines, stanzas and indents of a poem", async () => {
  const epub = await files(await buildEpub("T", book()), /\.xhtml$/);
  const print = buildPrintHtml("T", book(), "trade");
  for (const line of lines) {
    expect(epub).toContain(line);
    expect(print).toContain(line);
  }
  const docx = await files(await buildDocx("T", book()), /document\.xml$/);
  expect(docx).toMatch(/Low tide,/);
  expect(docx).toContain("\u00a0\u00a0");
  expect(docx).not.toContain("| ");
});
