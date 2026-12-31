import { expect, it } from "vitest";
import { bookFromProject } from "./book";
import { boxArtCss, dropBox, heldCss, holdBox, parseBoxes } from "./boxArt";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildPrintHtml } from "./exportPrint";
import { floodWhite, measureBox } from "./ownBoxes";
import JSZip from "jszip";
import { readReview } from "./reviewDocx";
import { parseProse, serializeProse } from "./markdown";
import { createSample } from "./sample";
import type { OwnBox } from "./types";

const box: OwnBox = { id: "own-0123456789ab", name: "Wood", file: "own-0123456789ab.png", w: 60, h: 40, cut: [8, 8, 8, 8], frame: [6, 6, 6, 6], size: 4, tint: false, flip: true };
const text = `:::text ${box.id}\n\nMara: Where are you?\n\n< Jo: Here.\n\n:::`;

function picture(width: number, height: number, color: (x: number, y: number) => [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) data.set(color(x, y), (y * width + x) * 4);
  return { data, width, height };
}

it("keeps a design of the writer's own through Markdown, Word, print, and EPUB", async () => {
  expect(serializeProse(parseProse(text))).toBe(text);
  const { project } = createSample();
  const [first] = project.chapters;
  const chapters = bookFromProject({ ...project, chapters: [first] }, { [first.id]: text });
  const word = await buildDocx("T", chapters, { review: true });
  expect(JSON.stringify(await readReview(word.slice().buffer))).toContain(box.id);
  expect(buildPrintHtml("T", chapters, "trade")).not.toContain("PICTURE");
  holdBox({ box, picture: "data:image/png;base64,PICTURE", mirrored: "data:image/png;base64,MIRROR" });
  const print = buildPrintHtml("T", chapters, "trade");
  expect(print).toContain("PICTURE");
  expect(print).toContain("MIRROR");
  dropBox(box.id);
  const epub = await JSZip.loadAsync(await buildEpub("T", chapters));
  const pages = await Promise.all(Object.values(epub.files).filter(({ name }) => /\.xhtml$/.test(name)).map((file) => file.async("string")));
  expect(pages.join("")).not.toContain("own-");
});

it("lets nothing but a design into the page's styles", () => {
  expect(parseBoxes([box])).toEqual([box]);
  expect(parseBoxes([{ ...box, file: "../../x.png" }])).toEqual([box]);
  expect(parseBoxes([{ ...box, id: "own-1} body{" }, { ...box, cut: [8, 8, 8, "url(x)"] }, { ...box, cut: [30, 0, 30, 0] }, null])).toBeUndefined();
  expect(parseBoxes("no")).toBeUndefined();
});

it("turns a design round for a response only when asked to", () => {
  const look = { line: "p", page: "#fff", edge: 0 };
  const held = { box, picture: "PLAIN", mirrored: "TURNED" };
  expect(heldCss(held, look)).toContain("TURNED");
  expect(heldCss({ ...held, box: { ...box, flip: false } }, look)).not.toContain("TURNED");
  expect(boxArtCss(look)).not.toContain("own-");
});

it("finds what stretches and how deep a frame is", () => {
  // A dark frame three dots thick, with a corner piece eight across.
  const { cut, frame } = measureBox(picture(60, 40, (x, y) => {
    const [side, end] = [Math.min(x, 59 - x), Math.min(y, 39 - y)];
    return side < 3 || end < 3 || (side < 8 && end < 8) ? [20, 20, 20, 255] : [240, 220, 180, 255];
  }));
  for (const side of cut) expect(side).toBeGreaterThanOrEqual(8), expect(side).toBeLessThanOrEqual(10);
  for (const side of frame) expect(side).toBeGreaterThanOrEqual(2), expect(side).toBeLessThanOrEqual(4);
});

it("clears the white around a drawing and leaves the white inside", () => {
  const image = picture(12, 12, (x, y) => (x > 1 && x < 10 && y > 1 && y < 10 && (x === 2 || x === 9 || y === 2 || y === 9) ? [200, 0, 0, 255] : [255, 255, 255, 255]));
  floodWhite(image);
  expect(image.data[3]).toBe(0);
  expect(image.data[(5 * 12 + 5) * 4 + 3]).toBe(255);
});
