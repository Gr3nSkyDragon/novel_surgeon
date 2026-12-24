import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { addEntry, bookPictures, removeEntry, updateEntry } from "./bible";
import { bookFromProject } from "./book";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { buildMarkdown } from "./exportMarkdown";
import { buildPrintHtml } from "./exportPrint";
import { frontPages } from "./frontPages";
import { addMap, addPin, fitMap, isPrinted, maps, mapsWith, pinName, placeLabels, printMap, updateMap, updatePin } from "./maps";
import { parseProject } from "./project";
import { renameEverywhere } from "./rename";
import { createSample } from "./sample";

const { project: sample, texts } = createSample();
const image = "assets/111111111111111111111111.jpg";
const other = "assets/222222222222222222222222.png";

function world() {
  const town = addEntry(sample, "place", "Harrow <Bay>");
  const north = addMap(town.project, { name: "The North", image, w: 2000, h: 1000 });
  const pinned = addPin(north.project, north.id, { x: 0.25, y: 1.4, entryId: town.id });
  const words = addPin(pinned.project, north.id, { x: 0.9, y: 0.1, label: "Here be dragons" });
  const south = addMap(words.project, { name: "The South", image: other, w: 900, h: 1600 });
  return { project: south.project, town: town.id, north: north.id, south: south.id, pin: pinned.id };
}

describe("maps", () => {
  it("names a pin after its place, through a rename, a save and the place being deleted", () => {
    const { project, town, north, pin } = world();
    const saved = parseProject(JSON.stringify(project));
    expect(maps(saved)).toEqual(maps(project));
    expect(maps(saved)[0].pins[0].y).toBe(1);
    expect(mapsWith(saved, town).map((map) => map.id)).toEqual([north]);
    const renamed = updateEntry(saved, town, { name: "Port Harrow" });
    expect(pinName(renamed, maps(renamed)[0].pins[0])).toBe("Port Harrow");
    const relabeled = updatePin(renamed, north, pin, { label: "Home" });
    expect(pinName(relabeled, maps(relabeled)[0].pins[0])).toBe("Home");
    const gone = removeEntry(renamed, town);
    expect(maps(gone)[0].pins[0]).toEqual({ id: pin, x: 0.25, y: 1, label: "Port Harrow" });
    expect(bookPictures(project)).toEqual(expect.arrayContaining([image, other]));
  });

  it("drops what can't be read, and keeps a book whose Story Bible is only a map", () => {
    const { project } = addMap({ ...sample, bible: undefined }, { name: "Alone", image, w: 10, h: 10 });
    expect(maps(parseProject(JSON.stringify(project)))).toHaveLength(1);
    const raw = JSON.parse(JSON.stringify(project));
    raw.bible.maps = [{ id: "a", image: "../secrets.jpg", w: 1, h: 1 }, { id: "b", image, w: 5, h: 0 }, { id: "c", image, w: 5, h: 5, pins: [{ id: "p", x: "left", y: 0 }, { id: "q", x: 0, y: 0, entryId: "nobody" }] }, null];
    expect(maps(parseProject(JSON.stringify(raw)))).toEqual([{ id: "c", name: "", image, w: 5, h: 5, pins: [{ id: "q", x: 0, y: 0 }] }]);
  });

  it("renames words on a map", () => {
    const { project, town } = world();
    const entry = project.bible!.entries.find((item) => item.id === town)!;
    const named = updateMap(project, maps(project)[0].id, { name: "Around Harrow" });
    const { project: change } = renameEverywhere(named, texts, entry, [{ from: "Harrow", to: "Marrow" }], new Set());
    expect(maps(change(named))[0].name).toBe("Around Marrow");
  });

  it("prints only the maps asked for", () => {
    const { project, north, south } = world();
    expect(frontPages(project)).toEqual([]);
    const one = printMap(project, south, true);
    expect(frontPages(one)[0].maps!.map((map) => map.name)).toEqual(["The South"]);
    const both = parseProject(JSON.stringify(printMap(one, north, true)));
    expect(frontPages(both)[0].maps!.map((map) => map.name)).toEqual(["The North", "The South"]);
    const none = printMap(printMap(both, north, false), south, false);
    expect(frontPages(none)).toEqual([]);
    expect(maps(none).some((map) => isPrinted(none, map))).toBe(false);
  });

  it("puts each map on a page of its own in every export", async () => {
    const { project, north, south } = world();
    const both = printMap(printMap(project, north, true), south, true);
    // A map whose picture could not be loaded is left out of the file.
    const front = frontPages(both).map((page) => ({ ...page, maps: page.maps!.map((map) => ({ ...map, bytes: new Uint8Array([255, 216, 255, 224]) })) }));
    const book = bookFromProject(both, texts);

    const print = buildPrintHtml(both.title, book, "trade", { front });
    expect(print.match(/<section class="front-page maps">/g)).toHaveLength(2);
    expect(print).toContain('alt="Map: The North. Shows Harrow &lt;Bay&gt;, Here be dragons" style="width: 4.55in; height: 2.2');
    expect(print.indexOf("front-page maps", print.indexOf("<body>"))).toBeLessThan(print.indexOf("opens-right", print.indexOf("<body>")));
    expect(buildPrintHtml(both.title, book, "trade", { front: frontPages(both) }).split("<body>")[1]).not.toContain("front-page maps");

    const epub = await JSZip.loadAsync(await buildEpub(both.title, book, { front }));
    const page = await epub.file("OEBPS/maps.xhtml")!.async("string");
    expect(page).toContain("<h1>The North</h1>");
    expect(page).toContain('src="images/map-2.jpg"');
    expect(epub.file("OEBPS/images/map-1.jpg")).toBeTruthy();
    expect(await epub.file("OEBPS/content.opf")!.async("string")).toContain('href="images/map-1.jpg" media-type="image/jpeg"');

    const word = await JSZip.loadAsync(await buildDocx(both.title, book, { front }));
    expect(Object.keys(word.files).filter((name) => /^word\/media\/.+\.jpg$/.test(name)).length).toBeGreaterThan(0);
    const xml = await word.file("word/document.xml")!.async("string");
    expect(xml).toContain("The South");
    expect(xml).toContain("Here be dragons");

    expect(buildMarkdown(both, texts)).toContain("**The North**: Harrow <Bay>, Here be dragons");
  });

  it("fits a map to the page and keeps names inside it, off each other", () => {
    expect(fitMap({ w: 900, h: 1600 }, 4.5, 7)).toEqual({ width: 3.94, height: 7 });
    const pins = [{ x: 0.99, y: 0.5, name: "Eastmost" }, { x: 0.5, y: 0.5, name: "First" }, { x: 0.52, y: 0.5, name: "Second" }];
    const labels = placeLabels(pins, 1000, 500, 20, (text) => text.length * 10);
    for (const label of labels) {
      expect(label.x).toBeGreaterThanOrEqual(0);
      expect(label.x + label.w).toBeLessThanOrEqual(1000);
    }
    const [, a, b] = labels;
    expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
  });
});
