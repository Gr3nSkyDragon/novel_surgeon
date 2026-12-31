import { describe, expect, it } from "vitest";
import { docToProse, inlinesText, inlinesToHtml, inlinesToMarkdown, parseInlines, parseProse, proseToDoc, serializeInlines, type Inline } from "./markdown";
import { compareProse } from "./compare";
import { readInlines } from "./importInlines";
import { readRtf } from "./importRtf";
import { blocksFromHtml } from "./blocks";

const again = (inlines: Inline[]) => parseInlines(serializeInlines(inlines));

describe("underline and strikethrough", () => {
  it("reads them around bold and italics", () => {
    expect(parseInlines("a <u>b *c*</u> ~~d **e**~~")).toEqual([
      { text: "a " }, { text: "b ", underline: true }, { text: "c", underline: true, italic: true }, { text: " " }, { text: "d ", strike: true }, { text: "e", strike: true, bold: true },
    ]);
    expect(parseInlines("**bold ~~gone~~ on**")).toEqual([{ text: "bold ", bold: true }, { text: "gone", bold: true, strike: true }, { text: " on", bold: true }]);
  });

  it("comes back as it was written", () => {
    for (const markdown of ["a <u>b *c* d</u> e", "~~<u>all ***of*** it~~</u>".replace("~~</u>", "</u>~~"), "one ~~two~~ three^[A note.]", "~~a^[n]b~~"]) expect(serializeInlines(parseInlines(markdown))).toBe(markdown);
    expect(docToProse(proseToDoc("Some <u>under</u> and ~~through~~."))).toBe("Some <u>under</u> and ~~through~~.");
  });

  it("keeps the writer's own symbols", () => {
    for (const text of ["Hiii~~ byeee~~", "Nya~!", "~~wow~~", "5 < 6 and <u>tag</u>", "~~~"]) {
      expect(again([{ text }])).toEqual([{ text }]);
      expect(inlinesText(parseInlines(inlinesToMarkdown([{ text }])))).toBe(text);
    }
    expect(parseInlines("Hiii~~ byeee~~")).toEqual([{ text: "Hiii~~ byeee~~" }]);
    expect(again([{ text: "Hey~" }, { text: "x~", strike: true }, { text: "~y" }])).toEqual([{ text: "Hey~" }, { text: "x~", strike: true }, { text: "~y" }]);
  });

  it("strikes words, not the spaces around them", () => {
    expect(serializeInlines([{ text: "one" }, { text: " two ", strike: true }, { text: "three" }])).toBe("one ~~two~~ three");
  });

  it("shows in exports and in comparisons", () => {
    expect(inlinesToHtml(parseInlines("<u>a</u> ~~**b**~~"))).toBe("<u>a</u> <s><strong>b</strong></s>");
    expect(compareProse("a b", "a ~~b~~").rows[0].op).not.toBe("same");
  });

  it("comes in from other apps", () => {
    expect(readInlines("<u>a</u> ~~b~~ <del>c</del>")).toEqual([{ text: "a", underline: true }, { text: " " }, { text: "b", strike: true }, { text: " " }, { text: "c", strike: true }]);
    expect(readRtf(String.raw`{\rtf1 plain \ul under\ulnone  and \strike gone\strike0 .\par}`).lines[0].inlines).toEqual([{ text: "plain " }, { text: "under", underline: true }, { text: " and " }, { text: "gone", strike: true }, { text: "." }]);
    const [block] = blocksFromHtml("<p>a <u>b</u> <s>c</s></p>");
    expect(block).toEqual({ type: "paragraph", markdown: "a <u>b</u> ~~c~~" });
  });

  it("leaves a paragraph with only plain words alone", () => {
    expect(parseProse("Plain < words.")).toEqual([{ type: "paragraph", inlines: [{ text: "Plain < words." }] }]);
  });
});
