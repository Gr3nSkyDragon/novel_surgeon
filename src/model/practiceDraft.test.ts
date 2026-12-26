import { describe, expect, it } from "vitest";
import { computeBookStats } from "../analysis/stats";
import { buildCallouts } from "../analysis/summary";
import { storyChecks } from "./continuity";
import { setStop } from "./plotting";
import { PRACTICE, createPracticeDraft } from "./practiceDraft";
import { manuscriptOrder, parseProject } from "./project";
import { setScene } from "./scenes";
import { cutAt, mergeProject, splitProject } from "./splitChapter";
import { swapVersion, versionsOf } from "./versions";

const { project, texts } = createPracticeDraft();
const callouts = (prose: Record<string, string>) =>
  buildCallouts(computeBookStats(manuscriptOrder(project).map((id) => ({ id, title: id, prose: prose[id], tagId: null }))), new Set()).map(({ text }) => text);
const kinds = (book = project, prose = texts) => storyChecks(book, prose).map(({ kind }) => kind);
const beat = project.chapters.find(({ id }) => id === PRACTICE.misdated)!.beats[0].id;
const dated = setScene(project, PRACTICE.misdated, beat, { when: PRACTICE.when });
const found = setStop(dated, PRACTICE.foundIn, PRACTICE.lostLine, true);

describe("the practice draft", () => {
  it("is a whole book, and comes back from its file as it was", () => {
    expect(manuscriptOrder(project)).toHaveLength(8);
    expect(manuscriptOrder(project).every((id) => texts[id].length > 1500)).toBe(true);
    expect(kinds(parseProject(JSON.stringify(project)))).toEqual(kinds());
  });

  it("has two mistakes in its plan, and each fix clears its own", () => {
    expect(kinds()).toEqual(["places", "line"]);
    expect(kinds(dated)).toEqual(["line"]);
    expect(kinds(found)).toEqual([]);
  });

  it("leans on one word, all in one chapter, until two are cut", () => {
    const leans = (prose: Record<string, string>) => callouts(prose).some((text) => text.includes(PRACTICE.word));
    const word = new RegExp(`\\b${PRACTICE.word}\\b`, "gi");
    expect(texts[PRACTICE.wordy].match(word)).toHaveLength(5);
    expect(manuscriptOrder(project).filter((id) => word.test(texts[id]))).toEqual([PRACTICE.wordy]);
    expect(leans(texts)).toBe(true);
    let left = 2;
    expect(leans({ ...texts, [PRACTICE.wordy]: texts[PRACTICE.wordy].replace(word, (hit) => (left-- > 0 ? "" : hit)) })).toBe(false);
  });

  it("opens two ways", () => {
    const other = versionsOf(project, { chapterId: PRACTICE.opening }).find((version) => !version.onPage)!;
    const swapped = swapVersion(project, texts, other.id)!;
    expect(swapped.prose.startsWith("The ship's bell")).toBe(true);
    const back = versionsOf(swapped.project, { chapterId: PRACTICE.opening }).find((version) => !version.onPage)!;
    expect(swapVersion(swapped.project, { ...texts, [PRACTICE.opening]: swapped.prose }, back.id)!.prose).toBe(texts[PRACTICE.opening]);
  });

  it("has a chapter that splits at its scene break and joins again, without losing the plotline", () => {
    const whole = texts[PRACTICE.double];
    const { before, parts } = cutAt(whole, [whole.split("\n\n").indexOf("---")]);
    const split = splitProject(found, PRACTICE.double, before, parts);
    const added = manuscriptOrder(split.project)[manuscriptOrder(split.project).indexOf(PRACTICE.double) + 1];
    const pages = { ...texts, [PRACTICE.double]: before, [added]: parts[0].prose };
    expect(kinds(split.project, pages)).toEqual([]);
    const joined = mergeProject(split.project, [PRACTICE.double, added], pages, true);
    expect(joined.prose).toBe(whole);
    expect(kinds(joined.project)).toEqual([]);
  });
});
