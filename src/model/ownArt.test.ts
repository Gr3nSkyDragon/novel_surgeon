import { describe, expect, it } from "vitest";
import { buildFont, fontFamily, UNITS } from "./buildFont";
import { fontName } from "./exportDocx";
import { letterOf, mayEmbed, sharedName, tidyName } from "./ownPieces";
import { area, inkBox, inkOf, traceInk } from "./trace";

/** A picture from rows of characters: # is black, . is white, a space is clear, r is red. */
function picture(rows: string[]): { pixels: Uint8ClampedArray; width: number; height: number } {
  const colors: Record<string, number[]> = { "#": [0, 0, 0, 255], ".": [255, 255, 255, 255], " ": [0, 0, 0, 0], r: [220, 20, 20, 255] };
  return { pixels: new Uint8ClampedArray(rows.flatMap((row) => [...row].flatMap((key) => colors[key]))), width: rows[0].length, height: rows.length };
}
const ink = (rows: string[]) => {
  const { pixels, width, height } = picture(rows);
  return inkOf(pixels, width, height);
};

describe("ink", () => {
  it("is the dark part of a scan, and the shape of anything on a clear background", () => {
    expect([...ink(["#.", ".#"]).data]).toEqual([255, 0, 0, 255]);
    expect([...ink([" .", ". "]).data]).toEqual([0, 255, 255, 0]);
  });

  it("notices color", () => {
    expect(ink(Array(10).fill("rrrrr.....")).colorful).toBe(true);
    expect(ink(Array(10).fill("#####.....")).colorful).toBe(false);
  });

  it("is boxed without its margins", () => {
    expect(inkBox(ink(["....", ".##.", ".##.", "...."]))).toEqual({ left: 1, top: 1, right: 3, bottom: 3 });
    expect(inkBox(ink(["....", "...."]))).toBeNull();
  });
});

describe("tracing", () => {
  it("outlines a ring with its hole the other way around", () => {
    const ring = Array.from({ length: 12 }, (_, y) => Array.from({ length: 12 }, (_, x) => (x < 1 || y < 1 || x > 10 || y > 10 ? "." : x > 3 && x < 8 && y > 3 && y < 8 ? "." : "#")).join(""));
    const contours = traceInk(ink(ring), { tolerance: 0.1 }).sort((left, right) => Math.abs(area(right)) - Math.abs(area(left)));
    expect(contours).toHaveLength(2);
    expect(area(contours[0])).toBeGreaterThan(90);
    expect(area(contours[1])).toBeLessThan(-12);
  });

  it("closes ink that runs off the edge", () => {
    const [block] = traceInk(ink(Array(6).fill("######")));
    expect(area(block)).toBeGreaterThan(33);
  });
});

describe("the made font", () => {
  const square = [0, 0, 1000, 0, 1000, 1400, 0, 1400];
  const font = buildFont("Grandmother’s Wöodcut Initials, 1902!", [
    { letter: "B", advance: 1000, contours: [square] },
    { letter: "A", advance: 1100, contours: [square] },
  ]);
  const view = new DataView(font.buffer);
  const tables = new Map(Array.from({ length: view.getUint16(4) }, (_, index) => {
    const at = 12 + index * 16;
    return [String.fromCharCode(...font.subarray(at, at + 4)), { start: view.getUint32(at + 8), length: view.getUint32(at + 12) }] as const;
  }));

  it("has a name that Word accepts", () => {
    expect(fontName(font)).toBe(fontFamily("Grandmother’s Wöodcut Initials, 1902!"));
    expect(fontName(font)!.length).toBeLessThanOrEqual(31);
    expect(fontFamily("日本")).toBe("NS Drop Caps");
  });

  it("holds every table a program needs, with checksums that add up", () => {
    expect([...tables.keys()]).toEqual(["OS/2", "cmap", "glyf", "head", "hhea", "hmtx", "loca", "maxp", "name", "post"]);
    let sum = 0;
    for (let at = 0; at < font.length; at += 4) sum = (sum + view.getUint32(at)) >>> 0;
    expect(sum).toBe(0xb1b0afba);
    expect(view.getUint16(tables.get("head")!.start + 18)).toBe(UNITS);
    expect(view.getUint16(tables.get("maxp")!.start + 4)).toBe(4);
    expect(mayEmbed(font.buffer as ArrayBuffer)).toBe(true);
  });
});

describe("names", () => {
  it("finds the letter a picture is for", () => {
    expect(["B.png", "drop-cap-b.svg", "initialB.jpg", "B2.png", "page 1 Q.png", "É.png", "7.png"].map(letterOf)).toEqual(["B", "B", "B", "B", "Q", "É", "7"]);
    expect(["cover.png", "notes 12.png", "IMG_2041.jpg"].map(letterOf)).toEqual([null, null, null]);
  });

  it("tidies names for people to read", () => {
    expect(tidyName("my_vine-header (2).png")).toBe("My vine header");
    expect(sharedName(["gothic-A", "gothic-B"])).toBe("Gothic");
    expect(sharedName(["A", "B"])).toBe("My letters");
  });
});
