import { describe, expect, it } from "vitest";
import { addEntry, removeEntry, updateEntry } from "./bible";
import { storyChecks } from "./continuity";
import { calculate } from "./formula";
import { countWords } from "./history";
import { parseProse } from "./markdown";
import { parseProject } from "./project";
import { addStats, addStep, curve, parseStats, readBox, removeStat, renameInFormulas, setStart, sheetAt, statBox, statClashes, statTracker, systemShare, updateStat, updateStep, type StatStep } from "./statTracker";
import type { Project } from "./types";

const blank = parseProject(JSON.stringify({ version: 1, title: "Book", chapters: ["c-1", "c-2", "c-3"].map((id, at) => ({ id, title: ["One", "Two", "Three"][at] })), acts: [{ id: "a-1", title: "", chapterIds: ["c-1", "c-2", "c-3"] }] }));

function made() {
  const added = addEntry(blank, "character");
  let project = updateEntry(added.project, added.id, { name: "Kara" });
  const stats = addStats(project, [{ name: "Level" }, { name: "CON" }, { name: "HP", formula: "HP = CON * 10" }]);
  project = stats.project;
  const [level, con, hp] = stats.ids;
  const kara = added.id;
  project = setStart(setStart(project, kara, "stat", level, "1"), kara, "stat", con, "12");
  const steps: string[] = [];
  const step = (chapterId: string, kind: StatStep["kind"], name: string, op: StatStep["op"], value: string) => {
    const next = addStep(project, kara, { chapterId, kind, name, op, value });
    project = next.project;
    steps.push(next.id);
  };
  step("c-3", "item", "healing potion", "add", "-1");
  step("c-1", "item", "Healing Potion", "add", "3");
  step("c-2", "stat", con, "add", "2");
  step("c-2", "stat", level, "set", "2");
  step("c-2", "skill", "Stealth", "set", "Adept");
  return { project, kara, level, con, hp, steps };
}
const values = (project: Project, id: string, chapter?: string) => Object.fromEntries(sheetAt(project, id, chapter).stats.map(({ stat, value }) => [stat.name, value]));

describe("formulas", () => {
  const work = (text: string, held: Record<string, number> = {}) => calculate(text, Object.keys(held), (name) => held[name]);
  it("works out sums", () => {
    expect(work("2 + 3 * 4 ^ 2 - -1")).toBe(51);
    expect(work("HP = floor(Max Mana / 3) + max(CON, 2) × 10", { "Max Mana": 10, Max: 1, CON: 4 })).toBe(43);
    expect(work("con * 1.5", { CON: 3 })).toBe(4.5);
  });
  it("says what is wrong", () => {
    for (const [text, says] of [["FOO * 2", "No stat is called “FOO”."], ["(1 + 2", "A “)” is missing."], ["1 / 0", "It divides by zero."], ["1 +", "It stops too soon."], ["1 2", "“2” is out of place."], ["1 & 2", "“&” can’t be used here."], ["constructor(1)", "No stat is called “constructor”."]]) expect(() => work(text)).toThrow(says);
  });
});

describe("stats, chapter by chapter", () => {
  it("adds up in story order", () => {
    const { project, kara } = made();
    expect(values(project, kara)).toEqual({ Level: 1, CON: 12, HP: 120 });
    expect(values(project, kara, "c-3")).toEqual({ Level: 2, CON: 14, HP: 140 });
    expect(sheetAt(project, kara, "c-1")).toMatchObject({ skills: [], items: [{ name: "Healing Potion", value: 3 }] });
    expect(sheetAt(project, kara, "c-3")).toMatchObject({ skills: [{ name: "Stealth", value: "Adept" }], items: [{ value: 2 }] });
  });
  it("carries an early change through, and a bonus on a formula stays", () => {
    const { project, kara, hp, con } = made();
    const boosted = addStep(project, kara, { chapterId: "c-1", kind: "stat", name: hp, op: "set", value: "150" }).project;
    expect(curve(boosted, kara, { kind: "stat", name: hp })).toEqual([150, 170, 170]);
    expect(curve(setStart(boosted, kara, "stat", con, "20"), kara, { kind: "stat", name: con })).toEqual([20, 22, 22]);
  });
  it("is kept in project.json and goes with its character", () => {
    const { project, kara, con } = made();
    const back = parseProject(JSON.stringify(project));
    expect(statTracker(back)).toEqual(statTracker(project));
    expect(statTracker(removeEntry(back, kara)).tracks).toEqual([]);
    expect(statTracker(removeStat(back, con)).tracks[0].steps.some((step) => step.name === con)).toBe(false);
    expect(parseStats({ stats: [{ id: 4 }], tracks: [{ entryId: "gone" }] }, new Set())).toBeUndefined();
    const renamed = renameInFormulas(updateStat(back, con, { name: "Toughness" }), "CON", "Toughness");
    expect(values(renamed, kara, "c-2").HP).toBe(140);
  });
});

describe("stats on the page", () => {
  it("writes a box that agrees with itself", () => {
    const { project, kara } = made();
    const box = statBox(project, kara, "c-3");
    expect(box).toBe(":::system\n\n**Kara**\n\n|  |  |\n| --- | --- |\n| Level | 2 |\n| CON | 14 |\n| HP | 140 |\n\nSkills\n\n|  |  |\n| --- | --- |\n| Stealth | Adept |\n\nInventory\n\n|  |  |\n| --- | --- |\n| Healing Potion | 2 |\n\n:::");
    expect(statClashes(project, { "c-3": box })).toEqual([]);
  });
  it("warns when an edit breaks later numbers", () => {
    const { project, kara, con, steps } = made();
    const texts = { "c-2": "Ding.\n\n:::system\n\nCON: 14 (+2)\n\nHP: 80/140\n\n:::", "c-3": statBox(project, kara, "c-3") };
    expect(storyChecks(project, texts)).toEqual([]);
    const edited = setStart(project, kara, "stat", con, "10");
    expect(statClashes(edited, texts)).toEqual([
      { kind: "reads", entryId: kara, chapterId: "c-2", name: "CON", says: 14, has: 12 },
      { kind: "reads", entryId: kara, chapterId: "c-2", name: "HP", says: 140, has: 120 },
      { kind: "reads", entryId: kara, chapterId: "c-3", name: "CON", says: 14, has: 12 },
      { kind: "reads", entryId: kara, chapterId: "c-3", name: "HP", says: 140, has: 120 },
    ]);
    expect(storyChecks(edited, texts)[0].text).toBe("**Kara**’s CON is **14** in a system box in “Two”, but their stats make it **12**.");
    expect(statClashes(updateStep(project, kara, steps[0], { value: "-5" }), {})).toEqual([{ kind: "short", entryId: kara, chapterId: "c-3", name: "healing potion", has: -2 }]);
    const circle = updateStat(project, con, { formula: "HP / 10" });
    expect(statClashes(circle, {})[0]).toMatchObject({ kind: "formula", error: "CON → HP → CON goes around in a circle." });
  });
  it("takes a number in a box only where it is plainly the stat's", () => {
    const read = (text: string) => readBox(parseProse(`:::system\n\n${text}\n\n:::`), ["Level", "CON", "HP"]);
    expect(read("Level 5 Goblin appears")).toEqual([]);
    expect(read("CON: +2")).toEqual([]);
    expect(read("HP Regen: 4")).toEqual([]);
    expect(read("Level: 3 | CON: 1,200")).toEqual([{ name: "Level", numbers: [3] }, { name: "CON", numbers: [1200] }]);
    expect(read("| Level | CON |\n| --- | --- |\n| 3 | 14 → 15 |")).toEqual([{ name: "Level", numbers: [3] }, { name: "CON", numbers: [14, 15] }]);
  });
  it("leaves a box alone when it could be anyone's", () => {
    const { project } = made();
    const other = addEntry(project, "character");
    const two = addStep(updateEntry(other.project, other.id, { name: "Bram" }), other.id, { chapterId: "", kind: "stat", name: statTracker(project).stats[1].id, op: "set", value: "3" }).project;
    expect(statClashes(two, { "c-1": ":::system\n\nCON: 99\n\n:::" })).toEqual([]);
    expect(statClashes(two, { "c-1": ":::system\n\nBram\n\nCON: 99\n\n:::" })).toMatchObject([{ entryId: other.id, says: 99, has: 3 }]);
  });
  it("counts the words in system boxes", () => {
    expect(systemShare("One two three.\n\n:::system\n\nLevel up!\n\n| HP | 3 |\n| --- | --- |\n| MP | 4 |\n\n:::", countWords)).toEqual({ system: 6, words: 9 });
  });
});
