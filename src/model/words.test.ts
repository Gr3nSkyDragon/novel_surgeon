import { describe, expect, it } from "vitest";
import { bookMatches, matchCase, replaceEdits } from "./find";
import { blockSpans, docToProse, docToSource, parseProse, plainText, proseToDoc, readSource, serializeProse, sourceToDoc } from "./markdown";
import { cutPassage, returnPassage, type Spot } from "./passages";
import { smarten, typedPunctuation } from "./punctuation";
import { applyEdits, undoWords } from "./words";

const PROSE = "The *river* was cold. Mara waited. **Then** she left.\n\n> A quoted line.\n\n---\n\nThe river rose.\nIt kept on.\n\nLast *words*.";

describe("replacing", () => {
  const swap = (prose: string, pattern: RegExp, put: string) => {
    const edits = replaceEdits(prose, bookMatches(["a"], { a: prose }, pattern), (found) => matchCase(found, put));
    return applyEdits(prose, edits);
  };
  it("changes every hit, keeping styles, quotes and the rest of the file", () => {
    expect(swap(PROSE, /river|line/gi, "lake").text).toBe(PROSE.replace(/river/g, "lake").replace("line", "lake").replace("rose.\nIt", "rose. It"));
    expect(swap("River, river, RIVER.", /river/gi, "lake").text).toBe("Lake, lake, LAKE.");
    expect(matchCase("river", "McKay")).toBe("McKay");
  });
  it("drops a paragraph with nothing left in it", () => {
    expect(swap("One.\n\nGone.\n\nTwo.", /Gone\./g, "").text).toBe("One.\n\nTwo.");
  });
  it("finds a phrase across bold and italics", () => {
    expect(swap("The *river* was cold.", /river was/g, "lake is").text).toBe("The *lake is* cold.");
  });
  it("is undone exactly, and around words typed since", () => {
    const { text, back } = swap(PROSE, /river/gi, "lake");
    const change = { kind: "edits" as const, chapters: { a: { after: text, back } } };
    expect(undoWords(change, { a: text }, { a: PROSE }).a).toBe(PROSE);
    const typed = `${text} More.`;
    expect(undoWords(change, { a: typed }, { a: PROSE }).a).toBe(`${PROSE} More.`);
  });
});

describe("cut passages", () => {
  const tidy = (prose: string) => serializeProse(parseProse(prose));
  const lengths = parseProse(PROSE).map((block) => (block.type === "scene" ? 0 : block.inlines.map((inline) => inline.text).join("").length));

  it("go back exactly where they were, wherever they were cut", () => {
    const spots: Spot[] = lengths.flatMap((length, block) => Array.from({ length: length + 1 }, (_, at) => ({ block, at })));
    let count = 0;
    for (let from = 0; from < spots.length; from += 1) {
      for (let to = from + 1; to < spots.length; to += 1) {
        const cut = cutPassage(PROSE, "a", "One", spots[from], spots[to]);
        if (!cut) continue;
        count += 1;
        const back = returnPassage(cut.prose, cut.passage).prose;
        if (back !== tidy(PROSE)) throw new Error(`${JSON.stringify([spots[from], spots[to], cut])}\n${back}`);
      }
    }
    expect(count).toBeGreaterThan(4000);
  });

  it("leave one space behind, not two", () => {
    const at = "The river was cold. ".length;
    expect(cutPassage(PROSE, "a", "One", { block: 0, at }, { block: 0, at: at + "Mara waited.".length })?.prose).toContain("cold. **Then** she");
  });

  it("are not made from nothing", () => {
    expect(cutPassage(PROSE, "a", "One", { block: 2, at: 0 }, { block: 2, at: 0 })).toBeNull();
    expect(cutPassage("", "a", "One", { block: 0, at: 0 }, { block: 0, at: 0 })).toBeNull();
  });
});

describe("Show Markdown", () => {
  it("shows the Markdown and saves it back unchanged", () => {
    const source = "**Bold** and *plain*.\n\n> Quoted.\n\n---\n\n**unfinished";
    expect(docToSource(sourceToDoc(source))).toBe(source);
    expect(docToProse(readSource(sourceToDoc(source)))).toBe(source);
    expect(sourceToDoc("").content).toEqual([{ type: "paragraph" }]);
  });
  it("numbers blocks the way the chapter does", () => {
    for (const text of [PROSE, "", "a\nb\n---\n> c\n> d\n\n\n***\n\ne", "> a\nb"]) expect(blockSpans(text)).toHaveLength(parseProse(text).length);
  });
  it("finds its way between the words and the Markdown", () => {
    const source = "> The *river* was **very** cold";
    const { text, sourceAt } = plainText(source);
    expect(text).toBe("The river was very cold");
    for (const word of ["The", "river", "was", "very", "cold"]) expect(source.slice(sourceAt(text.indexOf(word) + 1) - 1)).toMatch(new RegExp(`^${word}`));
  });
  it("does not glue words together across a line break", () => {
    expect(docToProse({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "One" }, { type: "hardBreak" }, { type: "text", text: "two" }] }] })).toBe("One two");
    expect(docToProse(proseToDoc("2 * 3 ** 4"))).toBe("2 * 3 ** 4");
  });
});

describe("smart punctuation", () => {
  /** Types a line one key at a time. */
  const type = (keys: string) => {
    let text = "";
    for (const key of keys) {
      text += key;
      const change = typedPunctuation(text);
      if (change) text = text.slice(0, -change.take) + change.put;
    }
    return text;
  };
  const cases: [string, string][] = [
    [`"Don't," she said, "it's Mara's."`, "“Don’t,” she said, “it’s Mara’s.”"],
    [`"'Hi,' he said," said Jo.`, "“‘Hi,’ he said,” said Jo."],
    [`"Wait--" he said--"no"--and left...`, "“Wait—” he said—“no”—and left…"],
    [`'Tis the '90s, get 'em.`, "’Tis the ’90s, get ’em."],
    [`("quoted")`, "(“quoted”)"],
    [`the dogs' bowls`, "the dogs’ bowls"],
  ];
  it.each(cases)("sets %s", (plain, set) => {
    expect(smarten(plain)).toBe(set);
    expect(type(plain)).toBe(set);
  });
  it("leaves a scene break alone", () => {
    expect(type("---")).toBe("---");
    expect(smarten("One.\n\n---\n\n\"Two\"")).toBe("One.\n\n---\n\n“Two”");
  });
});
