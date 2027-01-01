import { expect, it } from "vitest";
import { keepOutline, keepProse, movePad, outlineDraft, padProse, shapeOutline, titleFrom, turnPad, type OutlineAs } from "./keepAs";
import { parseOutline } from "./outlinePlan";
import { bringHome, marksOf } from "./phone";
import { createEmptyProject, looseOrder, manuscriptOrder } from "./project";
import type { Project } from "./types";

const named = (project: Project, ids: string[]) => ids.map((id) => project.chapters.find((chapter) => chapter.id === id)!.title);

it("puts the scratchpad's page with the loose ones, named for how it begins", () => {
  const { project, texts } = createEmptyProject("Harbor");
  const kept = turnPad({ ...project, pad: "Gulls\nover the *pier*" }, texts)!;
  expect(kept.project.pad).toBeUndefined();
  expect(named(kept.project, looseOrder(kept.project))).toEqual(["Gulls"]);
  expect(kept.texts[kept.id!]).toBe("Gulls\n\nover the *pier*");
  expect(manuscriptOrder(kept.project)).toEqual(manuscriptOrder(project));
  expect(turnPad({ ...project, pad: " \n" }, texts)).toBeNull();
});

it("reads the scratchpad as a page, and the page it saved as it was", () => {
  expect(padProse("Gulls\nover the pier\n\n\nAt dusk ")).toBe("Gulls\n\nover the pier\n\n\nAt dusk");
  for (const saved of ["One\n\n| A line\n| and another\n\nTwo", "> Said\n> again", ":::text\n> Hi\nThere\n:::\n\nAfter"]) expect(padProse(saved)).toBe(saved);
});

it("takes back a change to the scratchpad and keeps what was written since", () => {
  expect(movePad("", "", "Gulls")).toBe("Gulls");
  expect(movePad("New words", "", "Gulls")).toBe("Gulls\n\nNew words");
  expect(movePad("Gulls\n\nA missive, and more", "Gulls\n\nA missive", "Gulls")).toBe("Gulls, and more");
  expect(movePad("Changed", "Gulls", "")).toBe("Changed");
});

it("names a page by its first words", () => {
  expect(titleFrom("\n  - The ferry left before anyone could say what had happened")).toBe("The ferry left before anyone could say…");
  expect(titleFrom("  ")).toBe("");
});

it("adds outlines one after another, and only a new book's blank chapter makes way", () => {
  const start = createEmptyProject("Harbor");
  const first = keepOutline(start.project, start.texts, "- The Ferry\n    - Mara crosses\n    - The letter is gone");
  expect(named(first.project, manuscriptOrder(first.project))).toEqual(["The Ferry"]);
  const second = keepOutline(first.project, first.texts, "- The Bank\n- The Ferry");
  expect(named(second.project, manuscriptOrder(second.project))).toEqual(["The Ferry", "The Bank", "The Ferry"]);
  expect(second.project.chapters[0].beats.map((beat) => beat.text)).toEqual(["Mara crosses", "The letter is gone"]);
  expect(second.project.chapters[0].beats).toEqual(first.project.chapters[0].beats);
  expect(Object.keys(second.texts).sort()).toEqual([...manuscriptOrder(second.project)].sort());
  expect(keepOutline(first.project, first.texts, "  ").project).toBe(first.project);

  const written = { ...start.texts, [start.project.chapters[0].id]: "Words." };
  expect(manuscriptOrder(keepOutline(start.project, written, "- The Bank").project)).toHaveLength(2);
});

it("a page turned on the phone comes home as a loose page, once", () => {
  const { project, texts } = createEmptyProject("Harbor");
  const desk = { project: { ...project, pad: "Gulls" }, texts };
  const phone = turnPad({ ...desk.project, phone: { base: marksOf(desk) } }, texts)!;
  const home = bringHome(desk, phone);
  expect(home.project.pad ?? "").toBe("");
  expect(named(home.project, looseOrder(home.project))).toEqual(["Gulls"]);
  // More written here since stays where it is.
  const busy = bringHome({ ...desk, project: { ...desk.project, pad: "Gulls and terns" } }, phone);
  expect(busy.project.pad).toBe("Gulls and terns");
  // And the phone's next page comes in as the scratchpad.
  const next = bringHome(home, { ...phone, project: { ...phone.project, pad: "Tide" } });
  expect([next.project.pad, looseOrder(next.project).length]).toEqual(["Tide", 1]);
});

it("saves a chapter at the end of the book", () => {
  const { project, texts } = createEmptyProject("Harbor");
  const kept = keepProse(project, texts, "chapter", " Words. ");
  expect(manuscriptOrder(kept.project).at(-1)).toBe(kept.id);
  expect(kept.texts[kept.id!]).toBe("Words.");
});

it("makes chapter titles or beats of a missive's lines, with numbers in words or digits", () => {
  const list = "- Prologue\n- The Ferry\n    - Mara crosses\n- Chapter 2: The Bank\n- The Letter";
  const made = (as: OutlineAs) => shapeOutline(parseOutline(list), as).flatMap((act) => act.chapters.map(({ title, beats }) => [title, ...beats].join(" | ")));
  expect(made({ lines: "titles", numbers: "none" })).toEqual(["Prologue", "The Ferry | Mara crosses", "Chapter 2: The Bank", "The Letter"]);
  expect(made({ lines: "titles", numbers: "digit" })).toEqual(["Prologue", "Chapter 1: The Ferry | Mara crosses", "Chapter 2: The Bank", "Chapter 3: The Letter"]);
  expect(made({ lines: "beats", numbers: "word" })).toEqual(["Prologue", "Chapter One | The Ferry | Mara crosses", "Chapter 2: The Bank", "Chapter Three | The Letter"]);
});

it("goes on counting after the chapters already in the book", () => {
  const start = createEmptyProject("Book");
  const first = keepOutline(start.project, start.texts, "- The Ferry", { lines: "beats", numbers: "word" });
  const second = keepOutline(first.project, first.texts, "- The Bank\n- The Hill", { lines: "beats", numbers: "word" });
  expect(second.project.chapters.map((chapter) => chapter.title)).toEqual(["Chapter One", "Chapter Two", "Chapter Three"]);
  const written = { ...first.texts, [first.project.chapters[0].id]: "Words." };
  const chapters = parseOutline(outlineDraft(first.project, written, "- The Bank", { lines: "titles", numbers: "digit" }), "Book").flatMap((act) => act.chapters);
  expect(chapters.map(({ title, beats }) => [title, ...beats])).toEqual([["Chapter One", "The Ferry"], ["Chapter 2: The Bank"]]);
});
