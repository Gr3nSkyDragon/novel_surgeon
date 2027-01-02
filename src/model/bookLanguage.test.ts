import { expect, it } from "vitest";
import { mirrorCss, quoteText, restyleQuotes, usualQuotes, type QuoteStyle } from "./bookLanguage";

const ENGLISH = "“Don’t,” she said. “He told me ‘no’ twice.” It was Mara’s, back in the ’90s.";
const styled: Record<QuoteStyle, string> = {
  curly: ENGLISH,
  single: "‘Don’t,’ she said. ‘He told me “no” twice.’ It was Mara’s, back in the ’90s.",
  low: "„Don’t,“ she said. „He told me ‚no‘ twice.“ It was Mara’s, back in the ’90s.",
  "low-polish": "„Don’t,” she said. „He told me «no» twice.” It was Mara’s, back in the ’90s.",
  "low-hungarian": "„Don’t,” she said. „He told me »no« twice.” It was Mara’s, back in the ’90s.",
  guillemets: "«Don’t,» she said. «He told me “no” twice.» It was Mara’s, back in the ’90s.",
  "guillemets-spaced": "«\u202fDon’t,\u202f» she said. «\u202fHe told me “no” twice.\u202f» It was Mara’s, back in the ’90s.",
  "guillemets-in": "»Don’t,« she said. »He told me ›no‹ twice.« It was Mara’s, back in the ’90s.",
  same: "”Don’t,” she said. ”He told me ’no’ twice.” It was Mara’s, back in the ’90s.",
  corner: "「Don’t,」 she said. 「He told me 『no』 twice.」 It was Mara’s, back in the ’90s.",
};

it("puts English marks into every style, and every style back", () => {
  for (const [style, text] of Object.entries(styled) as [QuoteStyle, string][]) {
    expect(quoteText(ENGLISH, style), style).toBe(text);
    expect(quoteText(text, style), `${style} twice`).toBe(text);
    // Swedish ’ ’ and British ‘ ’ can't be told from an apostrophe or from inner marks.
    if (style !== "single" && style !== "same") expect(quoteText(text, "curly"), `${style} back`).toBe(ENGLISH);
  }
});

it("reads straight marks and marks in running characters", () => {
  expect(quoteText(`"Don't," she said. 'Go.'`, "low")).toBe("„Don’t,“ she said. ‚Go.‘");
  expect(quoteText(`"Bonjour," dit-il.`, "guillemets-spaced")).toBe("«\u202fBonjour,\u202f» dit-il.");
  expect(quoteText("« Bonjour », dit-il.", "guillemets-spaced")).toBe("«\u202fBonjour\u202f», dit-il.");
  expect(quoteText("彼は“こんにちは”と言った。", "corner")).toBe("彼は「こんにちは」と言った。");
  expect(quoteText(`彼は"こんにちは"と言った。`, "corner")).toBe("彼は「こんにちは」と言った。");
});

it("keeps each run of a paragraph to itself", () => {
  expect(restyleQuotes(["“", "No", "”", " said ", "Mara’s"], "low")).toEqual(["„", "No", "“", " said ", "Mara’s"]);
  expect(quoteText("No marks.", "low")).toBe("No marks.");
  expect(quoteText("“As typed.”", undefined)).toBe("“As typed.”");
});

it("knows the usual marks", () => {
  expect(["en", "de-AT", "fr", "pt", "pt-BR", "ja", "zh-Hans", "zh-Hant", "ar", "sv"].map(usualQuotes)).toEqual(["curly", "low", "guillemets-spaced", "guillemets", "curly", "corner", "curly", "corner", "guillemets", "same"]);
});

it("turns a page's styles round, but not what the writer set", () => {
  expect(mirrorCss("@page :left { margin-left: 0.6in; margin-right: 0.85in; }\np.term { margin: 0 0 1em 2em; text-align: left; padding: 0 1em; }\np.verse.right { text-align: right; }")).toBe(
    "@page :left { margin-right: 0.6in; margin-left: 0.85in; }\np.term { margin: 0 2em 1em 0; text-align: right; padding: 0 1em; }\np.verse.right { text-align: right; }",
  );
});
