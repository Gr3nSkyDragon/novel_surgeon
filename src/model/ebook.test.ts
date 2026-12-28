import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { bookFromProject } from "./book";
import { parseEbook, setEbook, withIdentifier, type EbookInfo } from "./ebook";
import { buildEpub } from "./exportEpub";
import { createEmptyProject, parseProject } from "./project";

const opfOf = async (info: EbookInfo) => {
  const { project } = createEmptyProject("The Ferry");
  const epub = await JSZip.loadAsync(await buildEpub("The Ferry", bookFromProject(project, { [project.chapters[0].id]: "Words." }), { info }));
  return { opf: await epub.file("OEBPS/content.opf")!.async("string"), chapter: await epub.file("OEBPS/chapter-001.xhtml")!.async("string") };
};

describe("what an EPUB says about the book", () => {
  it("keeps one identifier for a book, through saving, and gives another book its own", () => {
    const { project } = createEmptyProject("One");
    const first = withIdentifier(project);
    expect(first.ebook!.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(withIdentifier(project).ebook!.id).toBe(first.ebook!.id);
    expect(parseProject(JSON.stringify(first)).ebook).toEqual(first.ebook);
    expect(withIdentifier({ ...first, chapters: [] }).ebook!.id).toBe(first.ebook!.id);
    expect(withIdentifier(createEmptyProject("One").project).ebook!.id).not.toBe(first.ebook!.id);
  });

  it("writes the language, description, series and accessibility", async () => {
    const { opf, chapter } = await opfOf({ id: "12345678-1234-8234-a234-123456789abc", language: "fr-CA", description: "Love & <war>", series: "The River", number: "2.5", accessibility: "Plain text." });
    expect(opf).toContain('<dc:identifier id="bookid">urn:uuid:12345678-1234-8234-a234-123456789abc<');
    expect(opf).toContain("<dc:language>fr-CA</dc:language>");
    expect(opf).toContain("<dc:description>Love &amp; &lt;war&gt;</dc:description>");
    expect(opf).toContain('<meta property="belongs-to-collection" id="series">The River</meta>');
    expect(opf).toContain('property="group-position">2.5<');
    expect(opf).toContain("accessibilitySummary\">Plain text.<");
    expect(chapter).toContain('xml:lang="fr-CA" lang="fr-CA"');
  });

  it("leaves out what isn't set, and a number that isn't one", async () => {
    const plain = (await opfOf({})).opf;
    expect(plain).toContain("<dc:language>en</dc:language>");
    expect(plain).not.toMatch(/dc:description|collection|calibre/);
    expect((await opfOf({ series: "S", number: "two" })).opf).not.toContain("group-position");
  });

  it("drops emptied details and refuses odd ones", () => {
    const { project } = createEmptyProject("One");
    expect(setEbook(setEbook(project, { series: "S" }), { series: "" }).ebook).toEqual({});
    expect(parseEbook({ id: "../../x", language: '"><x', series: 3 })).toBeUndefined();
  });
});
