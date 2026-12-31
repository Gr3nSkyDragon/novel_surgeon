import { expect, it } from "vitest";
import { docToProse, parseProse, serializeProse } from "./markdown";
import { SYMBOL_TABS, usedSymbol } from "./symbols";
import { DEFAULT_TOOLBAR, TOOLS, parseToolbar, placeTool, stepTool } from "./toolbar";

it("has every button once, whatever was saved", () => {
  const all = TOOLS.map((tool) => tool.id).sort();
  const everything = (bar: ReturnType<typeof parseToolbar>) => [...bar.main, ...bar.more, ...bar.off].sort();
  expect(everything(DEFAULT_TOOLBAR)).toEqual(all);
  for (const saved of [null, {}, { main: ["bold", "bold", "nonsense"], off: ["bold", "cut"] }, { main: 4 }]) expect(everything(parseToolbar(saved))).toEqual(all);
  expect(parseToolbar({ main: ["cut"], more: [], off: ["bold"] })).toMatchObject({ main: ["cut"], off: ["bold"] });
});

it("moves a button within its group, across the divider and off the bar", () => {
  expect(placeTool(DEFAULT_TOOLBAR, "bold", "main", 2).main).toEqual(["italic", "bold", "underline", "scene"]);
  expect(placeTool(DEFAULT_TOOLBAR, "cut", "main", 0).main[0]).toBe("cut");
  const over = stepTool(DEFAULT_TOOLBAR, "scene", 1);
  expect([over.main.includes("scene"), over.more[0]]).toEqual([false, "scene"]);
  expect(stepTool(over, "scene", -1)).toEqual(DEFAULT_TOOLBAR);
  expect(stepTool(DEFAULT_TOOLBAR, "bold", -1)).toEqual(DEFAULT_TOOLBAR);
  expect(stepTool(DEFAULT_TOOLBAR, "cut", 1).off).toEqual(["cut"]);
});

it("saves every symbol and face as itself", () => {
  const items = SYMBOL_TABS.flatMap((tab) => tab.sets.flatMap((set) => set.items));
  expect(new Set(items).size).toBeGreaterThan(200);
  for (const text of items) {
    const saved = docToProse({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
    const [block] = parseProse(saved);
    expect(block).toEqual({ type: "paragraph", inlines: [{ text }] });
    expect(serializeProse([block])).toBe(saved);
  }
  expect(usedSymbol(["a", "b"], "b")).toEqual(["b", "a"]);
});
