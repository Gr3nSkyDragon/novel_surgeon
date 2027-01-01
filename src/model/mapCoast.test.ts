import { describe, expect, it } from "vitest";
import { inRing, movePiece, outlines, pieceAt, Push } from "./mapCoast";
import { blankDrawing, type MapDrawing } from "./mapDrawing";

const SIDE = 60;
/** An island with a lake, an islet in the lake, and another island. */
const land = Uint8Array.from({ length: SIDE * SIDE }, (_, at) => {
  const [x, y] = [at % SIDE, Math.floor(at / SIDE)];
  const within = (left: number, top: number, right: number, bottom: number) => x >= left && x < right && y >= top && y < bottom;
  return (within(4, 4, 40, 40) && !(within(10, 10, 34, 34) && !within(18, 18, 26, 26))) || within(44, 44, 56, 56) ? 255 : 0;
});
const place = { x: 0, y: 0, scale: 1 };
const rings = outlines(land, SIDE, SIDE, false, place);
const drawing: MapDrawing = { ...blankDrawing(), strokes: rings, items: [{ kind: "stamp", stamp: "a", x: 6, y: 6, size: 1 }, { kind: "stamp", stamp: "b", x: 50, y: 50, size: 1 }, { kind: "line", line: "road", wide: 4, at: [5, 5, 6, 30, 30, 50] }] };
const width = (at: number[]) => Math.max(...at.filter((_, index) => index % 2 === 0)) - Math.min(...at.filter((_, index) => index % 2 === 0));

describe("outlines", () => {
  it("finds islands, lakes, and islets, each after what it lies on", () => {
    expect(rings.map((ring) => [!!ring.water, Math.round(width(ring.at))])).toEqual([[false, 36], [true, 24], [false, 12], [false, 8]]);
  });
  it("closes the land where the picture ends", () => {
    const [all, lake] = outlines(land.map((dot) => 255 - dot), SIDE, SIDE, false, place);
    expect(all.water).toBeUndefined();
    expect(lake.water).toBe(true);
  });
  it("starts with water when land is all around", () => {
    expect(outlines(land.map((dot) => 255 - dot), SIDE, SIDE, true, place).map((ring) => !!ring.water)).toEqual([true, false, true, true]);
  });
  it("finds both pieces when they only touch at a corner", () => {
    const dots = Uint8Array.from({ length: 400 }, (_, at) => ((at % 20 < 10) === (at < 200) ? 255 : 0));
    const found = outlines(dots, 20, 20, false, place);
    expect(found.reduce((count, ring) => count + ring.at.length / 2, 0)).toBeGreaterThan(5);
    expect(found.every((ring) => !ring.water)).toBe(true);
  });
  it("comes out the same when there is nothing", () => expect(outlines(new Uint8Array(100), 10, 10, false, place)).toEqual([]));
});

describe("moving a piece", () => {
  it("takes an island with its lake, its islet, and what stands on it", () => {
    const piece = pieceAt(rings, 6, 20)!;
    expect(piece).toHaveLength(3);
    const moved = movePiece(drawing, rings, piece, 100, 0);
    expect(moved.strokes!.map((ring) => !!ring.water)).toEqual([false, false, true, false]);
    expect(inRing(moved.strokes![1].at, 106, 20)).toBe(true);
    expect(moved.items).toMatchObject([{ x: 106 }, { x: 50 }, { at: [105, 5, 106, 30, 130, 50] }]);
  });
  it("takes a lake, and leaves land where it was", () => {
    const moved = movePiece(drawing, rings, pieceAt(rings, 12, 12), 2, 0).strokes!;
    expect(moved.map((ring) => !!ring.water)).toEqual([false, false, true, false]);
    expect(moved[0]).toBe(rings[0]);
  });
  it("takes everything from out in the open", () => {
    expect(pieceAt(rings, 1, 1)).toBeNull();
    expect(movePiece(drawing, rings, null, 1, 1).items).toMatchObject([{ x: 7 }, { x: 51 }, { at: [6, 6, 7, 31, 31, 51] }]);
  });
});

describe("pushing a coast", () => {
  const pushed = (from: typeof rings, x: number, y: number, toX: number, toY: number, wide: number) => {
    const push = new Push(from);
    push.move(x, y, toX, toY, wide);
    return push.rings;
  };
  const next = pushed(rings, 40, 20, 50, 20, 20);
  it("bulges where it is pushed, and nowhere else", () => {
    expect(inRing(rings[0].at, 45, 20)).toBe(false);
    expect(inRing(next[0].at, 45, 20)).toBe(true);
    expect(inRing(next[0].at, 42, 35)).toBe(false);
  });
  it("leaves the coast it stretches rough", () => {
    const shore = [{ wide: 4, at: [0, 0, 1000, 0, 1000, 900, 0, 900], shape: "in" as const, exact: true as const }];
    const { at } = pushed(shore, 500, 0, 500, -200, 400)[0];
    // Up the side of the bulge, a smooth curve never turns back.
    const side = at.filter((x, index) => index % 2 === 0 && at[index + 1] < -20 && at[index + 1] > -170 && x < 500);
    expect(side.length).toBeGreaterThan(20);
    expect(side.filter((x, index) => index && x < side[index - 1]).length).toBeGreaterThan(0);
  });
  it("is caught by a brush that sweeps in from away", () => {
    const shore = [{ wide: 4, at: [0, 0, 1000, 0, 1000, 900, 0, 900], shape: "in" as const, exact: true as const }];
    expect(inRing(shore[0].at, 500, 150)).toBe(true);
    const [swept] = pushed(shore, 500, -400, 500, 200, 200);
    expect(inRing(swept.at, 500, 150)).toBe(false);
    expect(inRing(swept.at, 200, 50)).toBe(true);
    expect(pushed(shore, 500, -400, 500, -200, 200)[0]).toBe(shore[0]);
  });
  it("leaves the coasts it doesn't touch as they were", () => expect(next[3]).toBe(rings[3]));
});
