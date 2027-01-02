import { expect, it } from "vitest";
import { addBookPage, backPages, updateBackPage } from "./backPages";
import { bible } from "./bible";
import { allSayings } from "./bibleMentions";
import { addLanguage, addWord, findWords, languages, lexiconSpellings, parseLanguages, printedLexicon, updateLanguage, updateWord } from "./lexicon";
import { buildMarkdown } from "./exportMarkdown";
import { bookFromProject } from "./book";
import { buildPrintHtml } from "./exportPrint";
import { parseProject } from "./project";
import { findNames } from "./searchAll";

const blank = parseProject(JSON.stringify({ version: 1, title: "Book", chapters: [{ id: "c-1", title: "One" }], acts: [{ id: "a-1", title: "", chapterIds: ["c-1"] }] }));
const made = () => {
  let { project, id } = addLanguage(blank, "Velish");
  const ids: string[] = [];
  for (const patch of [
    { word: "sael", say: "/seɪl/", part: "noun", meaning: "water", forms: ["saelen", "saelith"], etymology: "Old Velish sahal", morphology: "Plural in -en." },
    { word: "anu sael", say: "AH-noo SAYL", meaning: "rain" },
    { word: "-ith", part: "suffix", meaning: "of, from" },
    { word: "", meaning: "not named yet" },
  ]) {
    const added = addWord(project, id);
    project = updateWord(added.project, id, added.id, patch);
    ids.push(added.id);
  }
  return { project, id, ids };
};

it("keeps its words in project.json, in order", () => {
  const { project, id } = made();
  const back = parseProject(JSON.stringify(project));
  expect(languages(back)).toEqual(languages(project));
  expect(findWords(languages(back)[0], "").map(({ word }) => word)).toEqual(["anu sael", "-ith", "sael", ""]);
  expect(findWords(languages(back)[0], "SAELITH").map(({ word }) => word)).toEqual(["sael"]);
  expect(findNames(back, "saelen")[0]).toMatchObject({ title: "sael", what: "Velish", place: { kind: "language" } });
  expect(updateLanguage(back, id, { name: "Old Velish" }).bible!.languages![0].words).toHaveLength(4);
  expect(parseLanguages([null, { id: "x", words: [{}, { id: "y", word: 4 }] }])).toEqual([{ id: "x", name: "", words: [{ id: "y", word: "", meaning: "" }] }]);
  expect(bible(blank).languages).toBeUndefined();
});

it("teaches the spelling check and Read Aloud", () => {
  const { project } = made();
  expect(lexiconSpellings(project)).toEqual(["sael", "saelen", "saelith", "anu"]);
  expect(allSayings(project)).toEqual([
    { word: "sael", as: "/seɪl/" },
    { word: "anu", as: "AH-noo" },
    { word: "sael", as: "SAYL" },
  ]);
});

it("prints a dictionary at the back", () => {
  const { project, id, ids } = made();
  expect(backPages(project)).toEqual([]);
  const printed = addBookPage(updateWord(project, id, ids[2], { unprinted: true }), "lexicon");
  const [page] = backPages(printed);
  expect(page).toMatchObject({ id: "lexicon", heading: "Dictionary" });
  expect(page.sections).toEqual([
    {
      title: "Velish",
      entries: [
        { id: ids[1], term: "anu sael", definition: "rain", say: "AH-noo SAYL" },
        { id: ids[0], term: "sael", definition: "water", say: "/seɪl/", part: "noun", details: [{ label: "Forms", value: "saelen, saelith" }, { label: "From", value: "Old Velish sahal" }] },
      ],
    },
  ]);
  expect(buildMarkdown(printed, { "c-1": "Hi." })).toContain("**sael** (/seɪl/) *noun*: water");
  expect(buildPrintHtml("Book", bookFromProject(printed, { "c-1": "Hi." }), "trade", { back: backPages(printed) })).toContain("<b>sael</b> (/seɪl/)\u2002<i>noun</i>\u2002water<br/>");
  const plain = updateBackPage(printed, "lexicon", { say: undefined, brief: true });
  expect(printedLexicon(parseProject(JSON.stringify(plain)))[0].entries[1]).toEqual({ id: ids[0], term: "sael", definition: "water", part: "noun" });
  expect(backPages(updateLanguage(printed, id, { unprinted: true }))).toEqual([]);
});
