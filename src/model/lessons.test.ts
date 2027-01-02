import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LESSONS, LESSON_TOPICS, SUGGESTED, lessonAfter, lessonById, lightsOf, pagesOf, watched } from "./lessons";
import { createPracticeDraft } from "./practiceDraft";
import { parseTutorial } from "./tutorial";
import { createEmptyProject } from "./project";

const asks = LESSONS.flatMap((lesson) => lesson.asks.map((ask) => ({ lesson, ask })));
const SRC = fileURLToPath(new URL("../", import.meta.url));
const source = (readdirSync(SRC, { recursive: true }) as string[])
  .filter((file) => /\.tsx$/.test(file) || /(model|analysis)\/\w+\.ts$/.test(file))
  .filter((file) => !/lessons|\.test\./.test(file))
  .map((file) => readFileSync(SRC + file, "utf8"))
  .join("\n");

describe("More to try", () => {
  it("names every lesson once, and leads on to lessons that exist", () => {
    expect(new Set(LESSONS.map(({ id }) => id)).size).toBe(LESSONS.length);
    expect(new Set(LESSONS.map(({ title }) => title)).size).toBe(LESSONS.length);
    for (const id of [...Object.values(SUGGESTED).flat(), ...LESSONS.flatMap(({ needs }) => needs?.first ?? [])]) expect(lessonById(id), id).toBeTruthy();
    expect(lessonAfter("appearances")).toBeUndefined();
    expect(lessonAfter("beats")?.id).toBe("moving");
    // One on the projects page would close the book.
    for (const { id, home } of LESSONS) expect(lessonAfter(id)?.home ?? home, id).toBe(home);
  });

  it("has every lesson in one topic", () => {
    expect(LESSON_TOPICS.flatMap(({ lessons }) => lessons).sort()).toEqual(LESSONS.map(({ id }) => id).sort());
  });

  it("asks for one short thing at a time, and can tell when it is done", () => {
    for (const { lesson, ask } of asks) {
      expect(ask.goal.split(" ").length, `${lesson.id}: ${ask.goal}`).toBeLessThanOrEqual(7);
      expect(!!ask.sees || !!ask.changes, ask.goal).toBe(true);
    }
  });

  it("only points at what is still in the app", () => {
    const gone = new Set<string>();
    for (const { lesson, ask } of asks) {
      for (const { at } of [...lightsOf(ask, "manuscript"), ...lightsOf(ask, ask.view ?? "outline"), ...(ask.sees ? [ask.sees] : [])]) {
        const named = at.replace(/\[[^\]]*\]/g, "");
        const words = [...named.matchAll(/\.([a-zA-Z][\w-]*)/g), ...at.matchAll(/="([^"]+)"|='([^']+)'/g), ...at.matchAll(/\[(data-[\w-]+)/g)].map((match) => match[1] ?? match[2]);
        for (const word of words) {
          // React Flow's own, and names put together in the source.
          if (/^(react-flow|ProseMirror|true$|false$)/.test(word)) continue;
          const made = word.match(/^(settings|menu|revisions|chapter)-(\w+)$/)?.[2];
          if (!source.includes(word) && !(made && source.includes(`"${made}"`))) gone.add(`${lesson.id}: ${word}`);
        }
      }
    }
    expect([...gone]).toEqual([]);
  });

  it("has what it needs in the practice draft, which lessons open from the projects page", () => {
    const { project, texts } = createPracticeDraft();
    for (const { id, needs } of LESSONS) expect(!needs || needs.has(project, pagesOf(project, texts)), id).toBe(true);
  });

  it("says what is missing in an empty book", () => {
    const { project, texts } = createEmptyProject("New");
    expect(lessonById("relationships")!.needs!.has(project, texts)).toBe(false);
    expect(lessonById("style")!.needs!.has(project, texts)).toBe(false);
  });

  it("sees a change to what a step watches, and nothing else", () => {
    const { project, texts } = createPracticeDraft();
    const ask = lessonById("goals")!.asks[0];
    expect(watched(ask, project, texts)).toBe("");
    const pad = lessonById("scratchpad")!.asks[0];
    expect(watched(pad, { ...project, pad: "x" }, texts)).not.toBe(watched(pad, project, texts));
    expect(watched(pad, { ...project, title: "x" }, texts)).toBe(watched(pad, project, texts));
  });

  it("remembers the lessons finished", () => {
    expect(parseTutorial({ offered: true, runs: {}, learned: ["tags", 3], draft: "b1" })).toEqual({ offered: true, runs: {}, learned: ["tags"], draft: "b1" });
    expect(parseTutorial({ offered: true, runs: {} })).toEqual({ offered: true, runs: {} });
  });
});
