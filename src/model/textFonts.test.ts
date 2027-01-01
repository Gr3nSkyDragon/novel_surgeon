import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { afterEach, describe, expect, it } from "vitest";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { STAMP_GROUPS, STAMP_KINDS, isAfloat, stampIds } from "./mapStamps";
import { faceOf } from "./ownPieces";
import { BUNDLED_FONTS, TEXT_FONTS, fontById, ownTextFonts, registerOwnFace, resolvePage, textFontId } from "./pageStyle";
import type { BookChapter } from "./book";
import type { FaceStyle, OwnFace, TextFile } from "./types";

const file = (name: string) => new Uint8Array(readFileSync(`public/fonts/text/${name}.ttf`));
const styles: FaceStyle[] = ["regular", "italic", "bold", "bold-italic"];
const garamond: TextFile[] = styles.map((style) => ({ style, bytes: file(`eb-garamond-${style}`) }));
const chapters = [{ id: "a", title: "One", blocks: [{ type: "paragraph", inlines: [{ text: "Plain and " }, { text: "slanted", italic: true }] }] }] as unknown as BookChapter[];
const page = resolvePage({ font: "eb-garamond", dropCap: "off" });
const face = (style: FaceStyle, more: Partial<OwnFace> = {}): OwnFace => ({ id: `own-face-${style}`, name: "My Serif", style, file: `${style}.ttf`, ...more });

afterEach(() => styles.forEach((style) => registerOwnFace(face(style), null)));

describe("font files", () => {
  it("say which typeface and style they are", () => {
    for (const style of styles) expect(faceOf(file(`eb-garamond-${style}`), "x.ttf")).toEqual({ name: "EB Garamond", style, varies: false });
  });
  it("are told by their names when packed", () => {
    expect(faceOf(new Uint8Array(20), "Minion-BoldItalic.woff2")).toMatchObject({ name: "Minion", style: "bold-italic" });
    expect(faceOf(new Uint8Array(20), "Lora[wght].woff2")).toMatchObject({ name: "Lora", style: "regular", varies: true });
  });
  it("are the typeface and style they are filed as", () => {
    for (const { name, faces } of TEXT_FONTS) for (const { style, url } of faces ?? []) {
      const found = faceOf(new Uint8Array(readFileSync(`public/${url}`)), "x.ttf");
      expect({ ...found, name: found.name.toLowerCase() }, url).toEqual({ name: name.toLowerCase(), style, varies: false });
    }
  });
  it("come with the app for every style listed", () => {
    for (const font of TEXT_FONTS) for (const { url } of font.faces ?? []) expect(readFileSync(`public/${url}`).length).toBeGreaterThan(1000);
  });
});

it("no two typefaces share a name inside the app", () => {
  const names = [...TEXT_FONTS, ...BUNDLED_FONTS].map((font) => font.probe);
  expect(names.filter((name, index) => names.indexOf(name) !== index)).toEqual([]);
});

describe("the writer's own typefaces", () => {
  it("gather their styles under one name", () => {
    registerOwnFace(face("italic"), "blob:i");
    registerOwnFace(face("regular"), "blob:r");
    expect(ownTextFonts()).toHaveLength(1);
    const font = fontById(textFontId("My Serif"));
    expect(font.name).toBe("My Serif");
    expect(font.faces?.map(({ style }) => style)).toEqual(["regular", "italic"]);
    expect(buildPrintHtml("Book", chapters, "trade", { page: resolvePage({ font: font.id }) })).toContain(font.probe);
  });
});

describe("a typeface in an export", () => {
  it("is carried in an e-book and set on the body", async () => {
    const zip = await JSZip.loadAsync(await buildEpub("Book", chapters, { page, textFont: garamond }));
    const css = await zip.file("OEBPS/style.css")!.async("string");
    expect(css).toContain('body { font-family: "Book Text", serif; }');
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    for (const style of styles) {
      expect(zip.file(`OEBPS/fonts/text-${style}.ttf`)).toBeTruthy();
      expect(opf).toContain(`href="fonts/text-${style}.ttf" media-type="font/ttf"`);
    }
  });
  it("is one typeface with four styles in Word", async () => {
    const zip = await JSZip.loadAsync(await buildDocx("Book", chapters, { design: { page, accent: "#000000", art: {}, textFont: garamond } }));
    const table = await zip.file("word/fontTable.xml")!.async("string");
    expect(table.match(/<w:font /g)).toHaveLength(1);
    expect(table).toMatch(/w:name="EB Garamond".*embedRegular.*embedBold .*embedItalic.*embedBoldItalic/);
    expect(await zip.file("word/styles.xml")!.async("string")).toContain("EB Garamond");
  });
  it("leaves books with a font of the computer's own as they were", async () => {
    const zip = await JSZip.loadAsync(await buildEpub("Book", chapters, { page: resolvePage({ dropCap: "off" }) }));
    expect(await zip.file("OEBPS/style.css")!.async("string")).not.toContain("Book Text");
  });
});

describe("map stamps", () => {
  it("are all in a kind that is listed, with a picture each", () => {
    const kinds = new Set<string>(STAMP_KINDS.map(([id]) => id));
    for (const group of STAMP_GROUPS) {
      expect(kinds.has(group.kind), group.id).toBe(true);
      for (const id of stampIds(group)) expect(readFileSync(`public/maps/stamps/${id}.webp`).length).toBeGreaterThan(50);
    }
    for (const [kind] of STAMP_KINDS) expect(STAMP_GROUPS.some((group) => group.kind === kind)).toBe(true);
  });
  it("keep the ids that maps already use", () => {
    expect(isAfloat("marks-ships-0")).toBe(true);
    expect(isAfloat("mountains-bold-0")).toBe(false);
    expect(isAfloat("marks-compass-roses-10")).toBe(true);
  });
});
