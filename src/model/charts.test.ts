import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addMap, mapAlt, printedMaps } from "./maps";
import { createEmptyProject } from "./project";
import { blankChart, carried, colored, CONSTELLATIONS, constellation, DECORATION_LOOKS, DEEP_LOOKS, joined, newSphere, orbitThrough, parseChart, PLANET_LOOKS, satellites, settled, spots, spun, STAR_LOOKS, SUN_LOOKS, titled, titleOf, titleSpot, withKnown, without, type Chart } from "./charts";
import { lookUrl } from "../state/chartPainter";

const three = (): Chart => {
  const chart = blankChart("stars");
  const spheres = [newSphere("dot", 100, 100), newSphere("dot", 200, 100), newSphere("dot", 900, 900)];
  const next = { ...chart, spheres };
  return { ...next, ...joined(next, spheres[0].id, spheres[1].id) };
};

describe("charts", () => {
  it("joins two stars, and parts them again", () => {
    const chart = three();
    const [a, b, c] = chart.spheres.map(({ id }) => id);
    expect(constellation(chart, b).sort()).toEqual([a, b].sort());
    expect(constellation(chart, c)).toEqual([c]);
    expect(joined(chart, b, a).links).toEqual([]);
    expect(joined(chart, a, a)).toEqual({});
  });

  it("names a constellation by any of its stars, and keeps the name while one is left", () => {
    let chart = three();
    const [a, b] = chart.spheres.map(({ id }) => id);
    chart = { ...chart, ...titled(chart, a, "The Needle") };
    expect(titleOf(chart, b)?.text).toBe("The Needle");
    expect(titleSpot(chart, chart.titles[0]).x).toBe(150);
    const left = { ...chart, ...without(chart, [a]) };
    expect(left.links).toEqual([]);
    expect(titleOf(left, b)?.text).toBe("The Needle");
    expect({ ...chart, ...without(chart, [a, b]) }.titles).toEqual([]);
    expect(titled(chart, b, "").titles).toEqual([]);
  });

  it("carries moons along with their planet, and takes them off with it", () => {
    let chart = blankChart("solar");
    const sun = chart.spheres[0];
    const planet = newSphere("plain", 0, 0, { round: { id: sun.id, far: 400, angle: 0 } });
    const moon = newSphere("craters", 0, 0, { round: { id: planet.id, far: 100, angle: 90 } });
    chart = { ...chart, spheres: [moon, sun, planet], belts: [{ id: "b", round: planet.id, far: 50, wide: 9, how: "dust" }] };
    const at = spots(chart);
    expect(at.get(planet.id)).toEqual({ x: sun.x + 400, y: sun.y });
    expect(at.get(moon.id)!.y).toBeCloseTo(sun.y + 100);
    expect(spots({ ...chart, ...carried(chart, [sun.id], 10, 0) }).get(moon.id)!.x).toBeCloseTo(at.get(moon.id)!.x + 10);
    expect(satellites(chart, sun.id).sort()).toEqual([planet.id, moon.id].sort());
    const left = without(chart, [planet.id]);
    expect(left.spheres).toEqual([sun]);
    expect(left.belts).toEqual([]);
  });

  it("finds the orbit through a point, leaning or not", () => {
    expect(orbitThrough({ x: 0, y: 0 }, { x: 0, y: 100 }, 1)).toEqual({ far: 100, angle: 90 });
    expect(orbitThrough({ x: 0, y: 0 }, { x: 0, y: 100 }, 0.5)).toEqual({ far: 200, angle: 90 });
  });

  it("turns and spreads a constellation around its middle", () => {
    const chart = three();
    const ids = chart.spheres.slice(0, 2).map(({ id }) => id);
    const wide = spun(chart, ids, { x: 150, y: 100 }, 2, 0).spheres!;
    expect(wide.map(({ x }) => x)).toEqual([50, 250, 900]);
    const turned = spun(chart, ids, { x: 150, y: 100 }, 1, 90).spheres!;
    expect([turned[0].x, turned[0].y]).toEqual([150, 50]);
  });

  it("settles the ends of a hand-drawn line on the stars near them", () => {
    expect(settled([0, 0, 50, 50, 101, 99], ({ x }) => (x > 90 ? { x: 100, y: 100 } : null))).toEqual([0, 0, 50, 50, 100, 100]);
  });

  it("has every constellation of Earth's sky, with lines between stars that are there", () => {
    expect(new Set(CONSTELLATIONS.map(({ name }) => name)).size).toBe(89);
    for (const { stars, links, w, h, name } of CONSTELLATIONS) {
      expect(Math.max(w, h), name).toBe(1000);
      expect(links.length, name).toBeGreaterThan(0);
      expect(links.flat().every((at) => stars[at]), name).toBe(true);
    }
  });

  it("puts a known constellation on the chart as stars that stay joined", () => {
    const chart = blankChart("systems");
    const crux = CONSTELLATIONS.find(({ name }) => name === "Crux")!;
    const { change, star } = withKnown(chart, crux, { x: 500, y: 500 }, 400, "bands", true);
    const next = { ...chart, ...change };
    expect(next.spheres).toHaveLength(crux.stars.length);
    expect(next.spheres.every(({ look }) => look === "bands")).toBe(true);
    expect(titleOf(next, star)?.text).toBe("Crux");
  });

  it("reads back what it wrote", () => {
    let chart = three();
    chart = { ...chart, ...titled(chart, chart.spheres[0].id, "The Needle"), hidden: ["figures"], trails: [{ id: "t", at: [0, 0, 5, 5], wide: 4, dash: "dotted" }], figures: [{ id: "f", art: "lion", x: 5, y: 5, size: 1, much: 0.5, painted: true }], words: [{ id: "w", kind: "words", text: "North", x: 1, y: 2, size: 80, font: "orbitron", bend: 20 }] };
    expect(parseChart(JSON.parse(JSON.stringify(chart)))).toEqual(chart);
    for (const kind of ["stars", "solar", "systems"] as const) expect(parseChart(blankChart(kind))?.kind).toBe(kind);
  });

  it("puts a look that was made by a person in place of one that the app drew", () => {
    const chart = blankChart("stars");
    const old = ["double", "glow", "flare", "ball", "cloud", "spiral", "plain", "smooth"].map((look, index) => ({ ...newSphere("dot", 0, 0), id: `s${index}`, look }));
    expect(parseChart({ ...chart, spheres: old })!.spheres.map(({ look }) => look)).toEqual(["ringed", "dot", "four", "sun-plain", "cluster", "cluster", "craters", "craters"]);
  });

  it("has a mark or a picture for every look", () => {
    for (const [look] of [...STAR_LOOKS, ...SUN_LOOKS, ...DEEP_LOOKS, ...DECORATION_LOOKS, ...PLANET_LOOKS]) {
      const url = lookUrl(look);
      if (url) expect(existsSync(`public${url}`), look).toBe(true);
    }
  });

  it("keeps the color over a painted planet apart from the one old charts ignored", () => {
    expect([colored("painted-3", "#ff0000"), colored("bands", "#ff0000")]).toEqual([{ wash: "#ff0000" }, { color: "#ff0000" }]);
    const old = { ...newSphere("painted-3", 0, 0), color: "#ff0000" };
    const [before, after] = parseChart({ ...blankChart("solar"), spheres: [old, { ...old, id: "b", wash: "#00ff00" }] })!.spheres;
    expect([before.wash, after.wash]).toEqual([undefined, "#00ff00"]);
  });

  it("keeps either grid, and nothing else", () => {
    const grids = [true, false, "astrolabe", "graph", undefined].map((grid) => parseChart({ ...blankChart("stars"), grid })!.grid);
    expect(grids).toEqual([true, false, "astrolabe", false, false]);
  });

  it("drops what can't be drawn", () => {
    const chart = blankChart("solar");
    const a = { ...newSphere("plain", 0, 0), id: "a", round: { id: "b", far: 10, angle: 0 } };
    const b = { ...a, id: "b", round: { id: "a", far: 10, angle: 0 } };
    const back = parseChart({ ...chart, spheres: [a, b, { ...a, id: "c", look: "moon pie" }, { ...a, id: "a" }], links: [{ id: "l", a: "a", b: "gone" }], belts: [{ id: "x", round: "gone", far: 9, wide: 9 }], titles: [{ id: "y", star: "gone", text: "No" }], trails: [{ id: "z", at: [1, "2", 3, 4] }], figures: [{ id: "q", art: "nope" }] })!;
    expect(back.spheres.map(({ id }) => id)).toEqual(["a", "b"]);
    expect(back.spheres.filter(({ round }) => round)).toHaveLength(1);
    expect([back.links, back.belts, back.titles, back.trails, back.figures].flat()).toEqual([]);
    expect(parseChart({ kind: "cake" })).toBeUndefined();
    expect(parseChart(null)).toBeUndefined();
  });
});

describe("a chart in the printed book", () => {
  it("writes its pins in light ink only on a night sky", () => {
    const { project } = createEmptyProject("Skies");
    const chart = blankChart("solar");
    const on = (sky: "night" | "paper") => printedMaps(addMap(project, { image: "a.jpg", w: 9, h: 9, name: "", chart: { ...chart, sky } }).project)[0];
    expect(on("night")).toMatchObject({ chart: true, night: { ink: chart.ink, edge: chart.color } });
    expect(on("paper").night).toBeUndefined();
    expect(mapAlt(on("paper"))).toBe("Chart");
  });
});
