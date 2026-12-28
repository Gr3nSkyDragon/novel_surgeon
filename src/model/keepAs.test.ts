import { expect, it } from "vitest";
import { keepOutline, keepProse, titleFrom, turnPad } from "./keepAs";
import { bringHome, marksOf } from "./phone";
import { createEmptyProject, looseOrder, manuscriptOrder } from "./project";
import type { Project } from "./types";

const named = (project: Project, ids: string[]) => ids.map((id) => project.chapters.find((chapter) => chapter.id === id)!.title);

it("puts the scratchpad's page with the loose ones, named for how it begins", () => {
  const { project, texts } = createEmptyProject("Harbor");
  const kept = turnPad({ ...project, pad: "Gulls\nover the *pier*" }, texts)!;
  expect(kept.project.pad).toBeUndefined();
  expect(named(kept.project, looseOrder(kept.project))).toEqual(["Gulls"]);
  expect(kept.texts[kept.id!]).toBe("Gulls\n\nover the \\*pier\\*");
  expect(manuscriptOrder(kept.project)).toEqual(manuscriptOrder(project));
  expect(turnPad({ ...project, pad: " \n" }, texts)).toBeNull();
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
