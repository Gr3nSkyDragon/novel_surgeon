import { describe, expect, it } from "vitest";
import { SHEET_SIZES, TRIM_SIZES, kdpCustomSize, trimSize } from "./exportPrint";
import { coverSize, trimInches } from "./kdpCover";
import { createEmptyProject, parseProject } from "./project";

describe("page sizes", () => {
  it("are all ones KDP can print", () => {
    for (const { id } of TRIM_SIZES) {
      const { width, height } = trimInches(id);
      expect(width, id).toBeGreaterThanOrEqual(4);
      expect(width, id).toBeLessThanOrEqual(8.5);
      expect(height, id).toBeGreaterThanOrEqual(6);
      expect(height, id).toBeLessThanOrEqual(11.69);
    }
    expect(new Set(TRIM_SIZES.map((item) => item.id)).size).toBe(TRIM_SIZES.length);
  });

  it("are the size their labels say, to within a millimeter", () => {
    for (const { id, label } of TRIM_SIZES) {
      const [, width, height, unit] = /([\d.]+) × ([\d.]+) (in|mm)$/.exec(label)!;
      const inches = trimInches(id);
      const scale = unit === "mm" ? 25.4 : 1;
      expect(Math.abs(inches.width * scale - Number(width)), label).toBeLessThan(unit === "mm" ? 1 : 0.001);
      expect(Math.abs(inches.height * scale - Number(height)), label).toBeLessThan(unit === "mm" ? 1 : 0.001);
    }
  });

  it("measure the paperback's cover from the size chosen", () => {
    const size = coverSize("a5", "white", 200);
    expect(size.height).toBeCloseTo(8.52, 5);
    expect(size.width).toBeCloseTo(2 * 5.83 + 0.25 + 200 * 0.002252, 5);
  });

  it("say what to type into KDP when it doesn't list them", () => {
    expect(kdpCustomSize("a5")).toBe("5.83 × 8.27 in");
    expect(kdpCustomSize("a4")).toBeNull();
    expect(kdpCustomSize("trade")).toBeNull();
  });

  it("are remembered with the book, apart for each kind of PDF", () => {
    const { project } = createEmptyProject("Book");
    const read = (print: object) => parseProject(JSON.stringify({ ...project, print })).print;
    expect(read({ trim: "b5", sheet: "a4" })).toEqual({ trim: "b5", sheet: "a4" });
    expect(read({ trim: "tabloid", sheet: "royal" })).toBeUndefined();
    for (const { id } of SHEET_SIZES) expect(trimSize(id)).toMatch(/^[\d.]+in [\d.]+in$/);
  });
});