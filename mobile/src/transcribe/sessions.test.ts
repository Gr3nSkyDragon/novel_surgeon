import { expect, test } from "vitest";
import { sessionFor, sessionsOf } from "./sessions";

const minute = 60_000;
const page = (id: string, at: number, project = "loose", session?: number) => ({ id, at: at * minute, project, ...(session === undefined ? {} : { session: session * minute }) });

test("pictures taken close together make one stack, and each project has its own", () => {
  const pages = [page("a", 100, "loose", 100), page("b", 108, "loose", 100)];
  expect(sessionFor(pages, "loose", 115 * minute)).toBe(100 * minute);
  expect(sessionFor(pages, "loose", 130 * minute)).toBe(130 * minute);
  expect(sessionFor(pages, "harbor", 109 * minute)).toBe(109 * minute);
  expect(sessionFor([page("old", 100)], "loose", 101 * minute)).toBe(100 * minute);
});

test("a stack stays one when a picture is deleted from its middle, and older pictures are stacked by when they were taken", () => {
  const shown = (pages: ReturnType<typeof page>[]) => sessionsOf(pages).map((stack) => stack.pages.map(({ id }) => id).join(""));
  expect(shown([page("c", 118, "loose", 100), page("a", 100, "loose", 100), page("z", 300, "loose", 300)])).toEqual(["z", "ac"]);
  expect(shown([page("a", 1), page("b", 5), page("c", 40), page("d", 6, "harbor")])).toEqual(["c", "d", "ab"]);
});
