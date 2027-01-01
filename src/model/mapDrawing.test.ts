import { existsSync } from "node:fs";
import { bookPictures } from "./bible";
import { describe, expect, it } from "vitest";
import { blankDrawing, painted, bodyOf, waterOf, distanceTo, drawOrder, ownStampsOn, PAPERS, MAP_FONTS, mapFontFile, parseDrawing, reshaped, ripsOn, rubOn, startsAsSea, thin, type MapDrawing, type MapItem, type MapStamp } from "./mapDrawing";
import { addMap, maps, parseMaps } from "./maps";
import { bodyFor, STAMP_GROUPS, STAMP_KINDS, stampIds, stampOf } from "./mapStamps";
import { createSample } from "./sample";
import { parseProject } from "./project";

const drawn: MapDrawing = {
  ...blankDrawing(),
  strokes: [{ wide: 300, at: [100, 100, 900, 700] }, { water: true, wide: 80, at: [400, 400] }],
  items: [
    { kind: "stamp", stamp: "mountains-bold-0", x: 300, y: 500, size: 1.5, turn: 20, flip: true, rubs: [{ how: "smudge", much: 0.5, wide: 30, at: [-10.5, 0, 12, 4] }] },
    { kind: "line", line: "river", wide: 6, at: [1, 2, 3, 4] },
    { kind: "words", text: "The Reach", x: 900, y: 400, size: 80, font: "cinzel", bend: 30 },
  ],
};

/** A picture of dots: # is ink. */
const ink = (rows: string[]) => Uint8Array.from(rows.join("").split("").map((dot) => (dot === "#" ? 255 : 0)));
const shown = (body: Uint8Array, w: number) => Array.from({ length: body.length / w }, (_, y) => [...body.slice(y * w, y * w + w)].map((dot) => (dot ? "#" : ".")).join(""));

describe("a drawing in the book", () => {
  it("comes back as it was saved", () => {
    const { project } = createSample();
    const made = addMap(project, { name: "Reach", image: `assets/${"1".repeat(24)}.jpg`, w: 2700, h: 1900, drawing: drawn }).project;
    expect(maps(parseProject(JSON.stringify(made)))[0].drawing).toEqual(drawn);
  });
  it("remembers when its picture is behind", () => {
    const raw = { id: "a", name: "A", image: `assets/${"1".repeat(24)}.jpg`, w: 10, h: 10, pins: [], behind: true };
    expect(parseMaps([{ ...raw, drawing: drawn }], new Set())![0].behind).toBe(true);
    expect(parseMaps([raw], new Set())![0]).not.toHaveProperty("behind");
  });
  it("leaves the map with its picture when the drawing makes no sense", () => {
    const [map] = parseMaps([{ id: "a", name: "A", image: `assets/${"1".repeat(24)}.jpg`, w: 10, h: 10, pins: [], drawing: { w: "wide" } }], new Set())!;
    expect(map.image).toBeTruthy();
    expect(map).not.toHaveProperty("drawing");
  });
  it("drops what it can't draw, and keeps the rest", () => {
    const read = parseDrawing({ ...drawn, ink: "url(x)", paper: { sheet: "../x", tone: 9 }, strokes: [{ at: [1] }, null, ...drawn.strokes], items: [{ kind: "stamp", stamp: "../../x" }, { kind: "line", at: ["a", 1] }, { kind: "words", text: " " }, ...drawn.items] })!;
    expect(read.ink).toBe(blankDrawing().ink);
    expect(read.paper).toMatchObject({ sheet: "aged", tone: 1 });
    expect(read.strokes).toEqual(drawn.strokes);
    expect(read.items).toEqual(drawn.items);
  });
});

it("starts as sea only when land is drawn first", () => {
  expect(startsAsSea(blankDrawing())).toBe(false);
  expect(startsAsSea(drawn)).toBe(true);
  expect(startsAsSea({ ...drawn, strokes: [drawn.strokes[1]] })).toBe(false);
});

it("puts nearer stamps over farther ones, between the lines and the words", () => {
  const stamp = (y: number): MapItem => ({ kind: "stamp", stamp: "a", x: 0, y, size: 1 });
  const [near, far] = [stamp(90), stamp(10)];
  expect(drawOrder([drawn.items[2], near, far, drawn.items[1]], ({ y }) => y)).toEqual([drawn.items[1], far, near, drawn.items[2]]);
  // A lion placed on a shield stays on it, though the shield reaches lower.
  const [shield, lion] = [{ ...stamp(50), stamp: "shield" }, { ...stamp(20), stamp: "lion" }];
  expect(drawOrder([shield, lion, near], ({ y }) => y, (id) => id !== "a")).toEqual([near, shield, lion]);
});

it("knows the writer's own stamps", () => {
  expect(ownStampsOn({ ...drawn, items: [...drawn.items, { kind: "stamp", stamp: "own-1a", x: 0, y: 0, size: 1 }, { kind: "stamp", stamp: "own-1a", x: 5, y: 0, size: 1 }] })).toEqual(["own-1a"]);
});

it("thins a line but keeps both its ends", () => {
  expect(thin([0, 0, 1, 0, 2, 0, 10, 0, 11, 0], 5)).toEqual([0, 0, 10, 0, 11, 0]);
  expect(distanceTo([0, 0, 10, 0], 5, 3)).toBe(3);
  expect(distanceTo([0, 0], 3, 4)).toBe(5);
});

it("keeps the map in the middle when the sheet changes shape", () => {
  const tall = reshaped(drawn, 1800, 2700);
  expect(tall.strokes[1].at).toEqual([-50, 800]);
  expect(tall.items[0]).toMatchObject({ x: -150, y: 900, turn: 20 });
  expect(reshaped(tall, drawn.w, drawn.h)).toEqual(drawn);
});

describe("rips", () => {
  it("come out the same every time, and one more leaves the others alone", () => {
    const five = ripsOn(2700, 1900, { rips: 5, ripped: 42 });
    expect(five).toHaveLength(5);
    expect(ripsOn(2700, 1900, { rips: 6, ripped: 42 }).slice(0, 5)).toEqual(five);
    expect(ripsOn(2700, 1900, { rips: 5, ripped: 43 })).not.toEqual(five);
    expect(five.flat().every(Number.isFinite)).toBe(true);
  });
  it("leaves drawings from before there were any as they were", () => {
    const { tear, rips, ripped, ...paper } = { ...blankDrawing().paper, edge: "torn" };
    expect(parseDrawing({ ...blankDrawing(), paper })?.paper).toMatchObject({ edge: "torn", tear: 0, rips: 0, ripped: 0 });
  });
});

describe("rubbing at a stamp", () => {
  const stamp: MapStamp = { kind: "stamp", stamp: "a", x: 1000, y: 500, size: 2 };
  const size = { w: 100, h: 60 };
  const rub = { how: "erase" as const, much: 1, wide: 40, at: [1050, 500] };
  it("is kept where it was on the stamp, however that is sized, turned, or flipped", () => {
    expect(rubOn(stamp, size, rub)).toEqual({ how: "erase", much: 1, wide: 20, at: [25, 0] });
    expect(rubOn({ ...stamp, flip: true }, size, rub)?.at).toEqual([-25, 0]);
    const [x, y] = rubOn({ ...stamp, turn: 90 }, size, rub)!.at;
    expect([x, y]).toEqual([expect.closeTo(0), expect.closeTo(-25)]);
  });
  it("leaves the stamps it misses alone", () => {
    expect(rubOn(stamp, size, { ...rub, at: [1200, 500] })).toBeNull();
    expect(rubOn(stamp, size, { ...rub, at: [0, 500, 100, 500] })).toBeNull();
  });
  it("counts one that it only crosses between two points", () => {
    expect(rubOn(stamp, size, { ...rub, at: [500, 500, 1500, 500] })?.at).toEqual([-250, 0, 250, 0]);
  });
});

describe("what a stamp hides", () => {
  it("is everything under a mountain's skyline, though its foot is open", () => {
    expect(shown(bodyOf(ink(["...#...", "..#.#..", ".#...#.", "#.....#"]), 7, 4, "whole"), 7)).toEqual(["...#...", "..###..", ".#####.", "#######"]);
  });
  it("leaves the gaps between the trees of a forest", () => {
    const row = `${"#".repeat(10)}${".".repeat(100)}${"#".repeat(10)}`;
    const body = bodyOf(ink(Array(10).fill(row)), 120, 10, "parts");
    expect(shown(body, 120)[5]).toBe(row);
  });
  it("is nothing for hatching", () => {
    expect(bodyOf(ink(["##"]), 2, 1, "none").some(Boolean)).toBe(false);
  });
  it("is nothing for an empty picture", () => {
    expect(bodyOf(ink(["..", ".."]), 2, 2, "whole").some(Boolean)).toBe(false);
  });
});

describe("what comes with the app", () => {
  it("has a file for every stamp, sheet, and typeface", () => {
    const files = [...STAMP_GROUPS.flatMap(stampIds).map((id) => `public/maps/stamps/${id}.webp`), ...PAPERS.flatMap(([id]) => [`public/maps/paper/${id}.webp`, `public/maps/paper/${id}-small.webp`]), ...MAP_FONTS.map(([id]) => `public/${mapFontFile(id)}`)];
    expect(files.filter((file) => !existsSync(file))).toEqual([]);
  });
  it("lists every group under a kind, once", () => {
    const kinds: string[] = STAMP_KINDS.map(([id]) => id);
    expect(STAMP_GROUPS.filter(({ kind }) => !kinds.includes(kind))).toEqual([]);
    expect(new Set(STAMP_GROUPS.map(({ id }) => id)).size).toBe(STAMP_GROUPS.length);
    expect(stampOf("mountains-bold-0")?.w).toBeGreaterThan(0);
    expect(bodyFor(stampOf("wild-lakes-0")!.group)).toBe("whole");
  });
});

describe("layers, colors, and a picture to draw over", () => {
  const reference = { image: `assets/${"2".repeat(24)}.png`, x: 10, y: 20, w: 300, h: 200, size: 1.5, turn: 4, much: 0.8, map: 0.4 };
  const full: MapDrawing = { ...drawn, landFill: { color: "#a8b98a", much: 0.5 }, waterFill: { color: "#123456", much: 1 }, layers: { words: { much: 0.5, hidden: true } }, coastRubs: [{ how: "blur", much: 0.5, wide: 40, at: [1, 2, 3, 4] }], strokes: [{ wide: 4, at: [0.5, 0, 9, 0, 9, 9], shape: "in", exact: true }, { water: true, wide: 4, at: [1, 1, 5, 1, 5, 5], shape: "out" }], reference };
  it("come back as they were saved", () => expect(parseDrawing(JSON.parse(JSON.stringify(full)))).toEqual(full));
  it("only take a picture from the book", () => expect(parseDrawing({ ...full, reference: { ...reference, image: "https://x.example/a.png" } })).not.toHaveProperty("reference"));
  it("turn a sea in color into a color for the water", () => expect(parseDrawing({ ...drawn, sea: "wash" })).toMatchObject({ sea: "plain", waterFill: { color: "#5fa5a8" } }));
  it("keep the picture with the book", () => {
    const { project } = createSample();
    const made = addMap(project, { name: "Reach", image: `assets/${"1".repeat(24)}.jpg`, w: 2700, h: 1900, drawing: full }).project;
    expect(bookPictures(made)).toContain(reference.image);
  });
  it("stay in the middle on a sheet of another shape", () => expect(reshaped(full, full.w + 20, full.h)).toMatchObject({ reference: { x: 20, y: 20 }, coastRubs: [{ at: [11, 2, 13, 4] }] }));
});

it("finds the water between level lines, and not in the tuft beside it", () => {
  const [w, h] = [100, 60];
  const ink = Uint8Array.from({ length: w * h }, (_, at) => {
    const [x, y] = [at % w, Math.floor(at / w)];
    return (x >= 10 && x < 70 && y >= 10 && y < 50 && y % 5 === 0) || (x >= 85 && x < 88 && y >= 20 && y < 40) ? 255 : 0;
  });
  const water = waterOf(ink, w, h);
  const at = (x: number, y: number) => water[y * w + x] > 0;
  expect([at(40, 22), at(12, 43), at(86, 30), at(78, 22), at(40, 4)]).toEqual([true, true, false, false, false]);
  expect(waterOf(new Uint8Array(100), 10, 10).some(Boolean)).toBe(false);
});

it("brings a rubbed-out coast back where land or water is painted over it", () => {
  const stroke = { wide: 100, water: true as const, at: [0, 0, 50, 50] };
  expect(painted(drawn, stroke)).toEqual({ strokes: [...drawn.strokes, stroke] });
  const rubbed: MapDrawing = { ...drawn, coastRubs: [{ how: "erase", much: 1, wide: 40, at: [10, 10] }] };
  const after = { ...rubbed, ...painted(rubbed, stroke) };
  expect(painted(rubbed, { ...stroke, at: [900, 900] })).not.toHaveProperty("coastRubs");
  expect(after.coastRubs).toMatchObject([{ how: "erase" }, { how: "mend", at: stroke.at }]);
  expect(parseDrawing(JSON.parse(JSON.stringify(after)))?.coastRubs).toEqual(after.coastRubs);
});
