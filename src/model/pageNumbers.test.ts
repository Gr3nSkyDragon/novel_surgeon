import { describe, expect, it } from "vitest";
import { pageLabels, type PagePlan } from "./pageNumbers";

const plan = (laterPrologues: PagePlan["laterPrologues"]): PagePlan => ({
  pageOneId: "c1",
  prologueIds: ["p1", "p2"],
  romanPrologue: true,
  romanIds: laterPrologues === "carry" ? ["p1", "p2"] : ["p1"],
  laterPrologues,
});

// Book 1: a two-page prologue, then two pages of chapter 1. Book 2: a two-page prologue, then its chapter 1.
const pages = ["p1", "p1", "c1", "c1", "p2", "p2", "c2"];
const texts = (labels: { text: string }[]) => labels.map((label) => label.text);

describe("page numbers in an omnibus", () => {
  it("carries the next prologue on from the last roman numeral, and the chapters from the last page", () => {
    expect(texts(pageLabels(pages, plan("carry"), 2))).toEqual(["i", "ii", "1", "2", "iii", "iv", "3"]);
  });

  it("can give later prologues the book's own page numbers", () => {
    const labels = pageLabels(pages, plan("pages"), 2);
    expect(texts(labels)).toEqual(["i", "ii", "1", "2", "3", "4", "5"]);
    expect(labels[4].roman).toBe(false);
  });

  it("leaves a single book as it was", () => {
    const single: PagePlan = { ...plan("carry"), prologueIds: ["p1"], romanIds: ["p1"] };
    expect(texts(pageLabels(["p1", null, "c1", "c1", null, "c2"], single, 2))).toEqual(["i", "", "1", "2", "3", "4"]);
  });
});
