import { readFileSync } from "node:fs";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import { readScriptPdf, type PdfPage } from "./importScriptPdf";
import { pdfPages } from "./pdfWords";
import type { ScriptLine } from "./screenplay";
import { buildFdx, parseFdx } from "./scriptFdx";
import { layOut } from "./scriptPages";
import { buildScriptPdf } from "./scriptPdf";

const line = (type: ScriptLine["type"], text: string, rest: Partial<ScriptLine> = {}): ScriptLine => ({ type, text, ...rest });
const face = (name: string) => new Uint8Array(readFileSync(new URL(`../../public/fonts/screenplay/CourierPrime-${name}.ttf`, import.meta.url)));
const fonts = { regular: face("Regular"), bold: face("Bold"), italic: face("Italic"), boldItalic: face("BoldItalic") };
const titlePage = { title: "The Drowned Bell", credit: "Written by", author: "A. Writer", source: "", draft: "", contact: "12 Quay Road\na@example.com" };

const SCRIPT: ScriptLine[] = [
  line("action", "FADE IN:"),
  line("scene", "EXT. HARROW QUAY - DAY", { note: "Mara comes home.\nIt rains." }),
  line("action", "Rain on the quay. *Mara*, thirties, steps down off the last boat with **everything** she owns & a bell wrapped in sacking – café crème, “naïve”."),
  line("character", "MARA"),
  line("parenthetical", "to no one"),
  line("dialogue", "I said I would never come back here, and I never said a truer thing in my whole life."),
  line("action", "She walks."),
  line("character", "MARA"),
  line("dialogue", "And here I am."),
  line("character", "TOM (O.S.)"),
  line("dialogue", "Here you are."),
  line("transition", "CUT TO:"),
  line("scene", "INT. BELL ROOM - NIGHT"),
  line("action", "Dark."),
];

describe("Final Draft files", () => {
  it("come back as they went, cards and title page included", () => {
    const xml = buildFdx(SCRIPT, titlePage);
    expect(xml).toContain('<Paragraph Type="Scene Heading">');
    expect(xml).toContain("MARA</Text>\n      <Text> (CONT&#39;D)</Text>".replace("&#39;", "'"));
    const back = parseFdx(xml);
    expect(back.lines).toEqual(SCRIPT);
    expect(back.titlePage).toEqual({ title: "THE DROWNED BELL", credit: "Written by", author: "A. Writer", contact: "12 Quay Road\na@example.com" });
  });

  it("reads two people talking at once, styles, and lines it has no name for", () => {
    const { lines } = parseFdx(`<?xml version="1.0"?><FinalDraft><Content>
      <Paragraph Type="General"><Text>A note.</Text></Paragraph>
      <Paragraph><DualDialogue><Paragraph Type="Character"><Text>A</Text></Paragraph><Paragraph Type="Dialogue"><Text>One </Text><Text Style="Bold+Underline">two</Text></Paragraph><Paragraph Type="Character"><Text>B</Text></Paragraph><Paragraph Type="Parenthetical"><Text>(low)</Text></Paragraph></DualDialogue></Paragraph>
      <Paragraph Type="Shot"><Text>CLOSE</Text><ScriptNote><Paragraph><Text>private</Text></Paragraph></ScriptNote></Paragraph></Content></FinalDraft>`);
    expect(lines).toEqual([line("action", "A note."), line("character", "A"), line("dialogue", "One _**two**_"), line("character", "B"), line("parenthetical", "low"), line("shot", "CLOSE")]);
    expect(() => parseFdx("<html></html>")).toThrow("not a Final Draft");
  });
});

describe("PDF", () => {
  const read = async (lines: ScriptLine[], title: typeof titlePage | null = titlePage) => {
    const bytes = buildScriptPdf(layOut(lines), fonts, title);
    return pdfPages({ getDocument } as never, bytes);
  };

  it("puts every line where a script has it, and is read back as the same script", async () => {
    const pages = await read(SCRIPT);
    expect(pages.map((page) => [page.width, page.height])).toEqual([[612, 792], [612, 792]]);
    const heading = pages[1].words.find((word) => word.text.startsWith("EXT."))!;
    expect(Math.round(heading.x)).toBe(108);
    const name = pages[1].words.find((word) => word.text === "MARA")!;
    expect(Math.round(name.x * 10) / 10).toBe(266.4);
    const back = readScriptPdf(pages);
    expect(back.titlePage).toEqual({ title: "THE DROWNED BELL", credit: "Written by", author: "A. Writer", contact: "12 Quay Road\na@example.com" });
    // A PDF has no cards.
    expect(back.lines).toEqual(SCRIPT.map(({ note: _note, ...rest }) => rest));
  });

  it("joins what a page break cut, and drops page numbers and (MORE)", async () => {
    const speech = Array.from({ length: 40 }, (_, index) => `This is sentence number ${index} of a very long speech.`).join(" ");
    const lines = [...Array.from({ length: 17 }, (_, index) => line("action", `Paragraph ${index}.`)), line("character", "MARA"), line("dialogue", speech), line("scene", "INT. ROOM 12 - DAY"), line("action", "End.")];
    const pages = await read(lines, null);
    expect(pages.length).toBeGreaterThan(1);
    expect(pages[1].words[0].text).toBe("2.");
    expect(readScriptPdf(pages).lines).toEqual(lines);
  });

  it("copes with scene numbers in the margins and with other people's indents", () => {
    const row = (text: string, x: number, y: number) => ({ text, x, y, width: text.length * 7.2 });
    const page = (words: PdfPage["words"]): PdfPage => ({ width: 612, height: 792, words });
    const { lines } = readScriptPdf([page([
      row("12", 72, 100), row("INT. HOUSE - DAY", 126, 100), row("12", 550, 100),
      row("A room, with a chair", 126, 124), row("in it.", 126, 136), row("Another.", 126, 160),
      row("BOB", 280, 184), row("(sits)", 230, 196), row("Hello", 190, 208), row("there.", 190, 220),
      row("13", 72, 256), row("EXT. HOUSE - NIGHT", 126, 256), row("13", 550, 256), row("Dark.", 126, 280),
    ])]);
    expect(lines).toEqual([line("scene", "INT. HOUSE - DAY"), line("action", "A room, with a chair in it."), line("action", "Another."), line("character", "BOB"), line("parenthetical", "sits"), line("dialogue", "Hello there."), line("scene", "EXT. HOUSE - NIGHT"), line("action", "Dark.")]);
  });

  it("says so when the pages are only pictures", () => {
    expect(() => readScriptPdf([{ width: 612, height: 792, words: [] }])).toThrow("scan");
  });
});
