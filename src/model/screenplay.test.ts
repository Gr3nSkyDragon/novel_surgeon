import { describe, expect, it } from "vitest";
import { buildFountain, continued, headingParts, knownWords, parseFountain, parseScriptInfo, plainText, recentSpeakers, runsOf, sceneMove, scenesOf, suggestions, textOfRuns, type ScriptLine } from "./screenplay";
import { PAGE_LINES, eighths, eighthsText, layOut, sceneLengths, wrap } from "./scriptPages";

const line = (type: ScriptLine["type"], text: string, rest: Partial<ScriptLine> = {}): ScriptLine => ({ type, text, ...rest });

const SOURCE = `Title: The Bell
Credit: Written by
Author: A. Writer
Draft date: 1 May 2026
Contact:
    12 Quay Road
    a@example.com

FADE IN:

EXT. HARROW QUAY - DAY #1#

= Mara comes home.

Rain. *Mara*, 30s, steps off a boat.
She looks back once.

MARA (V.O.)
(quietly)
I said I'd never.
  
But I did.

The boat leaves.

MARA (V.O.) (CONT'D)
And here I am.

@McTavish
Aye.

CUT TO:

.THE BELL ROOM

> THE END <

> FADE OUT.
`;

describe("Fountain", () => {
  it("reads headings, speech, transitions, cards and the title page", () => {
    const { titlePage, lines } = parseFountain(SOURCE);
    expect(titlePage).toEqual({ title: "The Bell", credit: "Written by", author: "A. Writer", draft: "1 May 2026", contact: "12 Quay Road\na@example.com" });
    expect(lines).toEqual([
      line("action", "FADE IN:"),
      line("scene", "EXT. HARROW QUAY - DAY", { note: "Mara comes home." }),
      line("action", "Rain. *Mara*, 30s, steps off a boat.\nShe looks back once."),
      line("character", "MARA (V.O.)"),
      line("parenthetical", "quietly"),
      line("dialogue", "I said I'd never.\n\nBut I did."),
      line("action", "The boat leaves."),
      line("character", "MARA (V.O.)"),
      line("dialogue", "And here I am."),
      line("character", "McTavish"),
      line("dialogue", "Aye."),
      line("transition", "CUT TO:"),
      line("scene", "THE BELL ROOM"),
      line("action", "THE END", { center: true }),
      line("transition", "FADE OUT."),
    ]);
  });

  it("comes back the same after saving, however awkward the words", () => {
    const awkward: ScriptLine[] = [
      line("action", "INT. is short for interior."),
      line("scene", "int. kitchen - night", { note: "Two lines\nof notes" }),
      line("action", "BANG\nThe door."),
      line("action", "HE POINTS TO:"),
      line("action", "@home, #1, > this. 2 \\* 3 = 6"),
      line("action", ".45 on the table"),
      line("character", "DR. NO"),
      line("dialogue", "One.\n\nTwo."),
      line("parenthetical", "beat"),
      line("dialogue", "**Three** _four_."),
      line("character", "MARA"),
      line("shot", "CLOSE ON THE BELL"),
      line("action", "It rings."),
      line("transition", "SMASH CUT TO:"),
      line("transition", "FADE OUT."),
    ];
    const once = parseFountain(buildFountain(awkward)).lines;
    expect(once).toEqual(awkward.map((item) => (item.type === "scene" ? { ...item, text: item.text.toUpperCase() } : item)));
    expect(parseFountain(buildFountain(once)).lines).toEqual(once);
  });

  it("writes for other apps with (CONT'D) spelled out and shots as action", () => {
    const text = buildFountain([line("scene", "INT. A - DAY"), line("character", "Mara"), line("dialogue", "Hi."), line("shot", "The bell"), line("character", "Mara"), line("dialogue", "Hm.")], { forOthers: true, titlePage: { title: "T", credit: "", author: "", source: "", draft: "", contact: "a\nb" } });
    expect(text).toBe("Title: T\nContact:\n    a\n    b\n\nINT. A - DAY\n\nMARA\nHi.\n\n!THE BELL\n\nMARA (CONT'D)\nHm.\n");
  });

  it("puts notes and sections on cards, and keeps cut text aside", () => {
    const { lines, omitted } = parseFountain("# Act One\n\nINT. A - DAY\n\nHe waits. [[check the date]]\n\n/* old\nscene */\n\nHe goes.");
    expect(lines).toEqual([line("scene", "INT. A - DAY", { note: "Act One\ncheck the date" }), line("action", "He waits."), line("action", "He goes.")]);
    expect(omitted).toEqual(["old\nscene"]);
  });

  it("reads styles, and leaves a stray asterisk alone", () => {
    expect(runsOf("a *b* **c** ***d*** _e_ 2 * 3")).toEqual([{ text: "a " }, { text: "b", italic: true }, { text: " " }, { text: "c", bold: true }, { text: " " }, { text: "d", bold: true, italic: true }, { text: " " }, { text: "e", underline: true }, { text: " 2 * 3" }]);
    const runs = [{ text: "snake_case * " }, { text: "loud ", bold: true, underline: true }];
    expect(plainText(textOfRuns(runs))).toBe("snake_case * loud ");
    expect(runsOf(textOfRuns(runs))[1]).toEqual({ text: "loud", bold: true, underline: true });
  });
});

describe("who speaks and where", () => {
  it("marks a speaker who goes on after action, but not in a new scene", () => {
    const lines = [line("character", "Mara"), line("dialogue", "a"), line("action", "b"), line("character", "MARA (O.S.)"), line("dialogue", "c"), line("character", "Tom"), line("dialogue", "d"), line("scene", "INT. X"), line("character", "TOM")];
    expect([...continued(lines)]).toEqual([3]);
  });
  it("takes headings apart and scenes with their cast", () => {
    expect(headingParts("int./ext. mara's car - river road - night")).toEqual({ inside: "INT./EXT.", place: "MARA'S CAR - RIVER ROAD", time: "NIGHT" });
    const scenes = scenesOf([line("action", "x"), line("scene", "int. a"), line("character", "Mara (V.O.)"), line("character", "MARA"), line("scene", "ext. b")]);
    expect(scenes.map((scene) => [scene.at, scene.end, scene.heading, scene.cast])).toEqual([[1, 4, "INT. A", ["MARA"]], [4, 5, "EXT. B", []]]);
  });
  it("moves a scene whole, and knows when it would not move", () => {
    const lines = ["a", "b", "c"].flatMap((name) => [line("scene", name), line("action", name)]);
    expect(sceneMove(lines, 2, 0)).toEqual({ from: 4, to: 6, insert: 0 });
    expect(sceneMove(lines, 0, 3)).toEqual({ from: 0, to: 2, insert: 6 });
    expect(sceneMove(lines, 1, 2)).toBeNull();
  });
});

describe("finishing what is typed", () => {
  const known = knownWords([line("scene", "INT. MARA'S KITCHEN - NIGHT"), line("scene", "EXT. MARKET - DAY"), line("scene", "INT. MARA'S KITCHEN - DAY"), line("character", "MARA"), line("character", "MARTIN"), line("character", "MARA (V.O.)"), line("character", "TOM")]);
  it("offers headings, places already used, and times", () => {
    expect(suggestions("scene", "i", known)).toEqual(["INT. ", "INT./EXT. "]);
    expect(suggestions("scene", "ext. ma", known)).toEqual(["EXT. MARA'S KITCHEN", "EXT. MARKET"]);
    expect(suggestions("scene", "INT. MARKET - n", known)).toEqual(["INT. MARKET - NIGHT"]);
    expect(suggestions("scene", "INT. MARKET - ", known)[0]).toBe("INT. MARKET - DAY");
  });
  it("offers names, whoever is likelier to answer first, and (V.O.)", () => {
    expect(suggestions("character", "ma", known)).toEqual(["MARA", "MARTIN"]);
    expect(suggestions("character", "", known, ["MARA", "TOM"])).toEqual(["TOM", "MARTIN", "MARA"]);
    expect(suggestions("character", "tom (v", known)).toEqual(["TOM (V.O.)"]);
    expect(suggestions("transition", "sm", known)).toEqual(["SMASH CUT TO:"]);
    expect(suggestions("action", "ma", known)).toEqual([]);
  });
  it("knows who has spoken in the scene", () => {
    expect(recentSpeakers([line("character", "X"), line("scene", "a"), line("character", "A"), line("character", "B"), line("character", "A")], 5)).toEqual(["A", "B"]);
  });
});

describe("pages", () => {
  it("wraps where a page would", () => {
    const text = "one two-three four\nfive";
    expect(wrap(text, 9).map(([from, to]) => text.slice(from, to))).toEqual(["one two-", "three", "four", "five"]);
    expect(wrap("abcdefghij", 4)).toEqual([[0, 4], [4, 8], [8, 10]]);
  });

  it("sets each kind of line in its place", () => {
    const { pages, tops } = layOut([line("scene", "int. a - day"), line("action", "Rain."), line("character", "mara"), line("parenthetical", "low"), line("dialogue", "Hi."), line("transition", "cut to:")]);
    expect(pages[0].rows.map((row) => [row.y, row.left, row.runs.map((run) => run.text).join("")])).toEqual([[0, 15, "INT. A - DAY"], [2, 15, "Rain."], [4, 37, "MARA"], [5, 31, "(low)"], [6, 25, "Hi."], [8, 68, "CUT TO:"]]);
    expect(tops).toEqual([0, 2, 4, 5, 6, 8]);
  });

  it("splits a long speech with (MORE), and never strands a heading or a name", () => {
    const filler = Array.from({ length: 24 }, () => line("action", "x"));
    // 24 one-line paragraphs fill 47 lines.
    const speech = Array.from({ length: 12 }, (_, index) => `Row ${index}.`).join("\n");
    const split = layOut([...filler, line("character", "MARA"), line("dialogue", speech)]);
    expect(split.pages.length).toBe(2);
    expect(split.pages[0].rows.at(-1)!.runs[0].text).toBe("(MORE)");
    expect(split.pages[1].rows.slice(0, 2).map((row) => row.runs[0].text)).toEqual(["MARA (CONT'D)", "Row 4."]);
    expect(split.starts).toEqual([{ page: 2, line: 25, at: speech.indexOf("Row 4."), spare: 0, speaker: "MARA" }]);
    const heading = layOut([...filler, line("action", "x"), line("action", "x"), line("scene", "INT. B"), line("action", "Go.")]);
    expect(heading.starts.map((start) => [start.line, start.at])).toEqual([[26, 0]]);
    expect(heading.pages[1].rows[0].y).toBe(0);
  });

  it("keeps every word, in order, within the page, for scripts of any shape", () => {
    let seed = 7;
    const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
    const kinds: ScriptLine["type"][] = ["scene", "action", "action", "character", "parenthetical", "dialogue", "transition", "shot"];
    for (let round = 0; round < 60; round += 1) {
      const lines = Array.from({ length: 90 }, () => line(kinds[random(kinds.length)], Array.from({ length: 1 + random(random(9) ? 40 : 900) }, () => "word-ish ".slice(0, 1 + random(8)).trim()).join(" ")));
      const layout = layOut(lines);
      const rows = layout.pages.flatMap((page) => page.rows).filter((row) => row.line >= 0);
      lines.forEach((item, index) => {
        const words = rows.filter((row) => row.line === index).map((row) => row.runs.map((run) => run.text).join("")).join("").replace(/\s/g, "").replace(/\(CONT'D\)$/, "").replace(/^\(|\)$/g, "");
        expect(words.toLowerCase()).toBe(item.text.replace(/\s/g, ""));
      });
      for (const page of layout.pages) {
        expect(page.used).toBeLessThanOrEqual(PAGE_LINES);
        expect(page.rows.length).toBeGreaterThan(0);
        // Nothing empty is left at the foot, and nothing at the head.
        expect(page.used).toBe(page.rows.at(-1)!.y + 1);
        expect(page.rows[0].y).toBe(0);
      }
      expect(layout.starts.length).toBe(layout.pages.length - 1);
    }
  });

  it("measures scenes in eighths", () => {
    expect([1, 7, 27, 54, 75].map((lines) => eighthsText(eighths(lines)))).toEqual(["1/8", "1/8", "4/8", "1", "1 3/8"]);
    const lines = [line("scene", "a"), ...Array.from({ length: 13 }, () => line("action", "x")), line("scene", "b")];
    expect(sceneLengths(layOut(lines), scenesOf(lines)).map(eighthsText)).toEqual(["4/8", "1/8"]);
  });
});

describe("a script's own details", () => {
  it("fills in what a damaged file is missing", () => {
    expect(parseScriptInfo({ titlePage: { author: "A", contact: 5 }, pages: 12.4, scenes: -1 }, "T")).toEqual({ titlePage: { title: "T", credit: "Written by", author: "A", source: "", draft: "", contact: "" }, showTitlePage: true, pages: 12 });
  });
});
