import { expect, test, vi } from "vitest";
import { chapterLines } from "../../../src/voice/lines";

vi.stubGlobal("window", {});
vi.stubGlobal("document", { addEventListener() {} });
const { lineAt } = await import("./reading");

const lines = chapterLines("Chapter One", "The bell rang once across the whole of the island that night. Nobody who heard it would say so in the morning.\n\n---\n\nMara ran.");
const at = (block: number, offset: number) => lineAt(lines, { chapterId: "a", block, at: offset })?.text;

test("reading starts with the line the cursor is in", () => {
  expect(at(0, 5)).toMatch(/^The bell/);
  expect(at(0, 70)).toMatch(/^Nobody/);
});
test("from a scene break it goes on to the next scene", () => expect(at(1, 0)).toBe("Mara ran."));
test("from the end of the chapter it starts over at the title", () => expect(at(2, 9)).toBe("Chapter One."));
