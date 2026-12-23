import { describe, expect, it } from "vitest";
import { contrastOf, customTheme, DESK_THEMES, deskTheme, parseCustomDesk } from "./deskThemes";
import { buildMarkdown } from "./exportMarkdown";
import { addAct, addChapter, createEmptyProject, manuscriptOrder, onlyChapters, startActAt } from "./project";
import { SPRINT_LENGTHS, addSprint, parseDeskSprints, removeSprint } from "./sprints";

function book() {
  let { project } = createEmptyProject("Tides");
  for (let extra = manuscriptOrder(project).length; extra < 4; extra += 1) project = addChapter(project).project;
  const ids = manuscriptOrder(project);
  return { project, ids, texts: Object.fromEntries(ids.map((id, at) => [id, `Words of number ${at}.`])) };
}

describe("part of a book", () => {
  it("exports only the chosen chapters, in the book's order", () => {
    const { project, ids, texts } = book();
    const dressed = { ...project, front: { dedication: { text: "For you" } } };
    const part = buildMarkdown(onlyChapters(dressed, [ids[2], ids[0]], false), texts);
    expect(part).toContain("number 0");
    expect(part.indexOf("number 2")).toBeGreaterThan(part.indexOf("number 0"));
    expect(part).not.toMatch(/number 1|number 3|For you/);
    expect(buildMarkdown(onlyChapters(dressed, [ids[0]], true), texts)).toContain("For you");
    expect(manuscriptOrder(project)).toEqual(ids);
  });

  it("starts an act at a chapter without losing or moving any", () => {
    const { project, ids } = book();
    const { project: next, id } = startActAt(addAct(project, "Last"), ids[2], "Two");
    expect(next.acts.map((act) => act.title).slice(-2)).toEqual(["Two", "Last"]);
    expect(next.acts.find((act) => act.id === id)!.chapterIds).toEqual(ids.slice(2));
    expect(manuscriptOrder(next)).toEqual(ids);
    expect(startActAt(project, "gone", "Two")).toEqual({ project, id: null });
  });
});

describe("sprint timers", () => {
  it("keeps the writer's own, and the usual ones until then", () => {
    expect(parseDeskSprints({ minutes: 20 }).lengths).toEqual(SPRINT_LENGTHS);
    expect(parseDeskSprints({ lengths: [50, 20, 20, 0, 1.5, "9", 601] }).lengths).toEqual([20, 50]);
    expect(parseDeskSprints({ lengths: [] }).lengths).toEqual([]);
  });

  it("removes one finished sprint", () => {
    const { project } = createEmptyProject("Tides");
    const sprint = (id: string) => ({ id, at: 1, minutes: 5, seconds: 300, words: 9, ended: "time" as const });
    const two = addSprint(addSprint(project, sprint("a")), sprint("b"));
    expect(removeSprint(two, "a").sprints).toEqual([sprint("b")]);
    expect(removeSprint(removeSprint(two, "a"), "b").sprints).toBeUndefined();
  });
});

describe("desk themes", () => {
  it("can all be read, on every surface", () => {
    for (const { name, colors } of DESK_THEMES) {
      for (const surface of [colors.bg, colors.panel, colors.panel2, colors.raised]) {
        expect(contrastOf(colors.text, surface), name).toBeGreaterThan(7);
        expect(contrastOf(colors.muted, surface), name).toBeGreaterThan(4.5);
      }
    }
  });

  it("builds a scheme from three colors, light or dark", () => {
    const light = { bg: "#dfe9ea", panel: "#eef4f4", text: "#1f2b2d" };
    expect(customTheme(light)).toMatchObject({ mode: "light", colors: light });
    expect(customTheme({ bg: "#101820", panel: "#182028", text: "#eeeeee" }).mode).toBe("dark");
    expect(deskTheme("custom", light).colors.bg).toBe(light.bg);
    expect(deskTheme("custom").id).toBe(DESK_THEMES[0].id);
    expect(parseCustomDesk({ ...light, text: "red" })).toBeNull();
  });
});
