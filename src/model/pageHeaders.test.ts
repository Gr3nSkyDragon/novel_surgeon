import { expect, it } from "vitest";
import { buildPrintHtml } from "./exportPrint";
import { createEmptyProject, parseProject } from "./project";

it("keeps the paperback's page headers with the book, and prints the chapter's title unless told otherwise", () => {
  const { project } = createEmptyProject("Book");
  expect(parseProject(JSON.stringify({ ...project, print: { headers: "both" } })).print).toEqual({ headers: "both" });
  expect(parseProject(JSON.stringify({ ...project, print: { headers: "sideways" } })).print).toBeUndefined();
  expect(buildPrintHtml("Book", [], "trade")).toContain('data-headers="chapter"');
  expect(buildPrintHtml("Book", [], "trade", { headers: "none" })).toContain('data-headers="none"');
});
