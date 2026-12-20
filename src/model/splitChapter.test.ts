import { describe, expect, it } from "vitest";
import { docToProse, proseToDoc } from "./markdown";
import { manuscriptOrder } from "./project";
import { createSample } from "./sample";
import { cutAt, joinProse, mergeProject, splitDoc, splitProject, textsAfterUndo } from "./splitChapter";

const prose = "One.\n\n*Two.*\n\n---\n\nThree.\n\nFour.";

describe("splitting a chapter", () => {
  it("turns the scene break at the cursor into the chapter break", () => {
    expect(splitDoc(proseToDoc(prose), 3)).toEqual({ before: "One.\n\n*Two.*", after: "Three.\n\nFour." });
  });

  it("leaves the new chapter empty at the end of the old one", () => {
    const doc = proseToDoc("One.\n\n---");
    doc.content.push({ type: "paragraph" });
    expect(splitDoc(doc, 2)).toEqual({ before: "One.", after: "" });
  });

  it("puts the new chapter next, and takes the notes past the split along", () => {
    const { project } = createSample();
    const [first, second] = manuscriptOrder(project);
    const pin = (block: number) => ({ chapterId: first, block, at: 0, length: 3, quote: "" });
    const notes = [0, 2].map((block) => ({ id: `n${block}`, text: "", createdAt: 0, pin: pin(block) }));
    const { project: next, change } = splitProject({ ...project, scratch: notes }, first, "One.\n\nTwo.", [{ prose: "Three.", glue: "" }]);
    expect(manuscriptOrder(next).slice(0, 3)).toEqual([first, change.added[0], second]);
    expect(next.scratch?.map((note) => [note.pin?.chapterId, note.pin?.block])).toEqual([[first, 0], [change.added[0], 0]]);
  });

  it("loses no words when undone, including ones typed since", () => {
    const { project, texts } = createSample();
    const [first, second] = manuscriptOrder(project);
    const whole = { ...texts, [first]: joinProse("One.", "Two.") };
    const { change } = splitProject(project, first, "One.", [{ prose: "Two.", glue: "" }]);
    const [added] = change.added;
    const typed = { ...whole, [first]: "One.", [added]: "Two. And more." };
    const undone = textsAfterUndo({ project, texts: whole, words: change }, typed).texts;
    expect(undone[first]).toBe("One.\n\nTwo. And more.");
    expect(undone[second]).toBe(texts[second]);
    expect(added in undone).toBe(false);
  });

  it("cuts one chapter into several, using up scene breaks and typed headings, and puts them back", () => {
    const { project, texts } = createSample();
    const [first] = manuscriptOrder(project);
    const long = "One.\n\n---\n\nTwo.\n\nChapter 9: The Storm\n\nThree.\n\nFour.";
    const { before, parts } = cutAt(long, [1, 3, 5]);
    expect(before).toBe("One.");
    expect(parts).toEqual([
      { prose: "Two.", glue: "---" },
      { prose: "Three.", glue: "Chapter 9: The Storm", title: "Chapter 9: The Storm" },
      { prose: "Four.", glue: "" },
    ]);
    const notes = [0, 2, 4, 5].map((block) => ({ id: `n${block}`, text: "", createdAt: 0, pin: { chapterId: first, block, at: 0, length: 0, quote: "" } }));
    const { project: next, change } = splitProject({ ...project, scratch: notes }, first, before, parts);
    expect(manuscriptOrder(next).slice(0, 4)).toEqual([first, ...change.added]);
    expect(next.scratch?.map((note) => [note.pin?.chapterId, note.pin?.block])).toEqual([first, ...change.added].map((id) => [id, 0]));
    const now = { ...texts, [first]: before, ...Object.fromEntries(change.added.map((id, index) => [id, parts[index].prose])) };
    expect(textsAfterUndo({ project, texts: { ...texts, [first]: long }, words: change }, now).texts).toEqual({ ...texts, [first]: long });
  });
});

describe("merging chapters", () => {
  const { project: sample, texts } = createSample();
  const [a, b, c, d] = manuscriptOrder(sample);
  const prose = { ...texts, [a]: "One.\n\nTwo.", [b]: "Three.", [c]: "Four." };
  const pin = (chapterId: string, block: number) => ({ id: chapterId, text: "", createdAt: 0, pin: { chapterId, block, at: 0, length: 4, quote: "" } });
  const project = { ...sample, scratch: [pin(a, 1), pin(b, 0), pin(c, 0)] };
  const merged = mergeProject(project, [a, b, c], prose, true);

  it("joins them in order with a scene break, notes and all", () => {
    expect(manuscriptOrder(merged.project)).toEqual([a, d]);
    expect(merged.prose).toBe("One.\n\nTwo.\n\n---\n\nThree.\n\n---\n\nFour.");
    expect(merged.project.scratch?.map((note) => [note.pin?.chapterId, note.pin?.block])).toEqual([[a, 1], [a, 3], [a, 5]]);
  });

  it.each([
    ["nothing changed", (text: string) => text, ["One.\n\nTwo.", "Three.", "Four."]],
    ["words added at the end of the first", (text: string) => text.replace("Two.", "Two. More."), ["One.\n\nTwo. More.", "Three.", "Four."]],
    ["a paragraph added to the last", (text: string) => `${text}\n\nFive.`, ["One.\n\nTwo.", "Three.", "Four.\n\nFive."]],
    ["the middle rewritten", (text: string) => text.replace("Three.", "Other."), ["One.\n\nTwo.", "Other.", "Four."]],
  ])("comes apart again with %s", (_name, type, expected) => {
    const undone = textsAfterUndo({ project, texts: prose, words: merged.change }, { [a]: type(merged.prose), [d]: prose[d] });
    expect([a, b, c].map((id) => undone.texts[id])).toEqual(expected);
  });
});

it("keeps every paragraph of a quote", () => {
  const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
  expect(docToProse({ type: "doc", content: [{ type: "blockquote", content: [paragraph("One."), paragraph("Two.")] }] })).toBe("> One.\n\n> Two.");
});
