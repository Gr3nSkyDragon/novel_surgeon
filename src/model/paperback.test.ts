import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { picturePdf } from "./boardPicture";
import { DEFAULT_CROP, coverInExports } from "./cover";
import { buildDocx } from "./exportDocx";
import { buildEpub } from "./exportEpub";
import { coverSize } from "./kdpCover";
import { backLogo, backText, coverParts, frontArt, hasPaperback, newPaperback, parsePaperback, pdfInches, readyNotes, spinePlan, spineWords, type LogoSpot, type Measure } from "./paperback";
import type { Project } from "./types";

/** Every letter half an em wide, so the numbers can be worked out by hand. */
const measure: Measure = (_, text) => ({ width: text.length * 0.5, up: 0.7, down: 0.2 });
const size = coverSize("trade", "cream", 300);
const cover = newPaperback("#203040");
const words = { title: "The Long Way Home", author: "Ann Writer", number: "" };
const square = { w: 400, h: 400 };

describe("the ebook cover in exports", () => {
  const book = [{ id: "a", title: "One", blocks: [] }];
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

  it("goes along unless the writer turned it off", () => {
    expect(coverInExports({})).toBe(true);
    expect(coverInExports({ coverInExports: false })).toBe(false);
  });

  it("is the EPUB's cover image, with no page of its own", async () => {
    const zip = await JSZip.loadAsync(await buildEpub("Book", book, { cover: jpeg }));
    const opf = await zip.file("OEBPS/content.opf")!.async("string");
    expect(opf).toContain(`href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"`);
    expect(opf).toContain(`<meta name="cover" content="cover-image"/>`);
    expect(await zip.file("OEBPS/images/cover.jpg")!.async("uint8array")).toEqual(jpeg);
    const plain = await JSZip.loadAsync(await buildEpub("Book", book));
    expect(await plain.file("OEBPS/content.opf")!.async("string")).not.toContain("cover");
  });

  it("has a section of its own at the front of a Word file", async () => {
    const sections = async (bytes: Uint8Array) => ((await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string")).match(/<w:sectPr/g) ?? []).length;
    expect(await sections(await buildDocx("Book", book, { cover: jpeg }))).toBe(2);
    expect(await sections(await buildDocx("Book", book))).toBe(1);
  });
});

describe("a saved paperback cover", () => {
  it("comes back as it was saved", () => {
    const saved = { ...cover, kind: "ready" as const, ready: { file: "assets/abc.pdf", name: "Wrap.pdf", w: 12.5, h: 9.25 } };
    expect(parsePaperback(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  });

  it("never points outside the book's folder, and falls back where a value makes no sense", () => {
    const read = parsePaperback({ kind: "ready", ready: { file: "assets/../../secret.pdf", name: "x", w: 1, h: 1 }, color: "red", back: { size: 900 }, logo: { spot: "moon" } })!;
    expect(read.ready).toBeUndefined();
    expect(read.kind).toBe("made");
    expect(read.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(read.back.size).toBe(36);
    expect(read.logo.spot).toBe("bottom-left");
    expect(parsePaperback("nonsense")).toBeUndefined();
  });

  it("is only there to export once it has what it is made from", () => {
    expect(hasPaperback(undefined, true)).toBe(false);
    expect(hasPaperback(cover, false)).toBe(false);
    expect(hasPaperback(cover, true)).toBe(true);
  });
});

describe("the front", () => {
  it("fills the front to the edge of the bleed, and says how much is cut off", () => {
    const { to, from, lost } = frontArt(size, 1600, 2560, DEFAULT_CROP, "fill");
    expect(to).toEqual(coverParts(size).front);
    expect(from.w / from.h).toBeCloseTo(to.w / to.h, 5);
    expect(lost).toBeGreaterThan(0.04);
    expect(lost).toBeLessThan(0.07);
  });

  it("uses more of a wider picture before it cuts any off", () => {
    expect(frontArt(size, 3000, 2560, DEFAULT_CROP, "fill").lost).toBeCloseTo(0, 5);
  });

  it("can show the whole ebook cover inside the trim", () => {
    const { to, lost } = frontArt(size, 1600, 2560, DEFAULT_CROP, "whole");
    const { trimmedFront } = coverParts(size);
    expect(lost).toBe(0);
    expect(to.w / to.h).toBeCloseTo(0.625, 5);
    expect(to.x).toBeGreaterThanOrEqual(trimmedFront.x - 1e-9);
    expect(to.y).toBeGreaterThanOrEqual(trimmedFront.y - 1e-9);
  });
});

describe("the back", () => {
  it("keeps the logo off the barcode wherever it is put", () => {
    const { barcode } = coverParts(size);
    for (const spot of ["top-left", "top-center", "top-right", "bottom-left", "bottom-center", "bottom-right"] as LogoSpot[]) {
      const box = backLogo(size, square, { back: true, spot, size: "large", color: null });
      const apart = box.x + box.w <= barcode.x || box.y + box.h <= barcode.y;
      expect(apart, spot).toBe(true);
    }
  });

  it("wraps the words inside the margins and keeps paragraphs apart", () => {
    const back = { ...cover.back, text: `${"word ".repeat(60)}\n\nSecond paragraph.` };
    const plan = backText(size, back, null, measure)!;
    const room = (6 - 0.75) / (back.size / 72);
    for (const line of plan.lines) expect(line.text.length * 0.5).toBeLessThanOrEqual(room);
    expect(plan.lines.at(-1)!.text).toBe("Second paragraph.");
    const [a, b, last] = [plan.lines[0].y, plan.lines[1].y, plan.lines.at(-1)!.y - plan.lines.at(-2)!.y];
    expect(last).toBeGreaterThan(b - a);
    expect(plan.overflow).toBe(false);
  });

  it("says when the words need more room than there is above the barcode", () => {
    expect(backText(size, { ...cover.back, text: "word ".repeat(900) }, null, measure)!.overflow).toBe(true);
    expect(backText(size, { ...cover.back, text: "  \n " }, null, measure)).toBeNull();
  });
});

describe("the spine", () => {
  it("fits the text between the folds, whichever way it runs", () => {
    for (const turn of ["rotated", "horizontal"] as const) {
      const plan = spinePlan(size, { ...cover, spine: { ...cover.spine, turn } }, words, null, measure);
      expect(plan.note, turn).toBeNull();
      for (const piece of plan.pieces) {
        const across = turn === "rotated" ? piece.size * 0.9 : piece.text.length * 0.5 * piece.size;
        expect(across, piece.text).toBeLessThanOrEqual(size.spine - 0.125 + 1e-9);
      }
    }
  });

  it("puts each word on a line of its own when horizontal, author first", () => {
    const plan = spinePlan(size, { ...cover, spine: { ...cover.spine, turn: "horizontal" } }, words, null, measure);
    expect(plan.pieces.map((piece) => piece.text)).toEqual(["Ann", "Writer", "The", "Long", "Way", "Home"]);
    const down = plan.pieces.map((piece) => piece.y);
    expect([...down].sort((a, b) => a - b)).toEqual(down);
  });

  it("ends above the logo, even with a very long title", () => {
    const plan = spinePlan(size, { ...cover, spine: { ...cover.spine, logo: true } }, { ...words, title: "A title that goes on ".repeat(12).trim() }, square, measure);
    const title = plan.pieces.at(-1)!;
    expect(title.y + title.text.length * 0.5 * title.size).toBeLessThanOrEqual(plan.logo!.y + 1e-9);
  });

  it("stands the series number upright at the foot or the top, clear of the rest", () => {
    for (const turn of ["rotated", "horizontal"] as const) {
      for (const place of ["top", "foot"] as const) {
        const marked = { ...cover, spine: { ...cover.spine, turn, logo: true, number: { ...cover.spine.number, show: true, place } } };
        const { pieces, logo } = spinePlan(size, marked, { ...words, title: "A title that goes on ".repeat(12).trim(), number: "2" }, square, measure);
        const number = pieces.find((piece) => piece.text === "2")!;
        const rest = pieces.filter((piece) => piece !== number);
        expect(number.turned).toBe(false);
        expect(number.y).toBeLessThan(logo!.y);
        for (const piece of rest) {
          const [from, to] = piece.turned ? [piece.y, piece.y + piece.text.length * 0.5 * piece.size] : [piece.y - piece.size * 0.7, piece.y + piece.size * 0.2];
          if (place === "top") expect(from, piece.text).toBeGreaterThan(number.y);
          else expect(to, piece.text).toBeLessThan(number.y - number.size * 0.7);
        }
      }
    }
  });

  it("gives every book of a series the same size of number", () => {
    const sized = (number: string) => spinePlan(size, cover, { title: "", author: "", number }, null, measure).pieces[0].size;
    expect(sized("1")).toBe(sized("10"));
    expect(sized("Book 2")).toBeLessThanOrEqual(sized("1"));
  });

  it("can stand the number in Roman numerals", () => {
    const book = { title: "T", ebook: { number: "4" } } as Project;
    const numbered = (text?: string) => ({ ...cover, spine: { ...cover.spine, number: { ...cover.spine.number, show: true, roman: true, text } } });
    expect(spineWords(book, numbered(), "A").number).toBe("IV");
    expect(["12", "2.5", "Two", "0"].map((text) => spineWords(book, numbered(text), "A").number)).toEqual(["XII", "2.5", "Two", "0"]);
    expect(parsePaperback(JSON.parse(JSON.stringify(numbered())))!.spine.number.roman).toBe(true);
    const sized = (number: string) => spinePlan(size, numbered(), { title: "", author: "", number }, null, measure).pieces[0].size;
    expect(sized("I")).toBe(sized("VII"));
  });

  it("has no number until it is asked for, and then the ebook's unless the writer types one", () => {
    const book = { title: "T", ebook: { number: "3" } } as Project;
    const shown = { ...cover, spine: { ...cover.spine, number: { ...cover.spine.number, show: true } } };
    expect(spineWords(book, cover, "A").number).toBe("");
    expect(spineWords(book, shown, "A").number).toBe("3");
    expect(spineWords(book, { ...shown, spine: { ...shown.spine, number: { ...shown.spine.number, text: "III" } } }, "A").number).toBe("III");
    // A cover saved before there were numbers.
    const { number: _, ...older } = cover.spine;
    expect(parsePaperback({ ...cover, spine: older })!.spine.number).toEqual(cover.spine.number);
  });

  it("stays plain on a book too thin for KDP to print one, and warns when letters come out tiny", () => {
    const thin = spinePlan(coverSize("trade", "cream", 60), cover, words, null, measure);
    expect(thin.pieces).toEqual([]);
    expect(thin.note).toContain("79 pages");
    expect(spinePlan(coverSize("trade", "white", 80), cover, words, null, measure).note).toContain("points");
  });
});

describe("a finished cover", () => {
  it("is checked against the size this book needs", () => {
    const right = pdfInches(picturePdf(new Uint8Array(4), 10, 10, size.width * 96, size.height * 96, "x"))!;
    expect(right.w).toBeCloseTo(size.width, 2);
    expect(right.h).toBeCloseTo(size.height, 2);
    const pdf = { file: "assets/a.pdf", name: "a.pdf" };
    expect(readyNotes({ ...pdf, ...right }, size)[0].tone).toBe("good");
    expect(readyNotes({ ...pdf, w: right.w + 0.3, h: right.h }, size)[0].tone).toBe("warn");
    expect(readyNotes({ ...pdf, w: 0, h: 0 }, size)[0].tone).toBe("note");
  });

  it("warns about a picture that is too small or the wrong shape", () => {
    const picture = { file: "assets/a.png", name: "a.png" };
    const [w, h] = [size.width * 300, size.height * 300];
    expect(readyNotes({ ...picture, w, h }, size).map((note) => note.tone)).toEqual(["good"]);
    expect(readyNotes({ ...picture, w: w / 2, h: h / 2 }, size).map((note) => note.tone)).toEqual(["good", "warn"]);
    expect(readyNotes({ ...picture, w: w * 1.2, h }, size)[0].tone).toBe("warn");
  });
});
