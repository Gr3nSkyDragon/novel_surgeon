import { readFileSync, readdirSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { afterEach, expect, it } from "vitest";
import { gather, updated } from "../scripts/language.mjs";
import { many, setWords, t, tn, tx, type Words } from "./i18n";

afterEach(() => setWords("en", {}));
const read = (name: string): Words => JSON.parse(readFileSync(new URL(`../lang/${name}`, import.meta.url), "utf8"));

it("has every text of the interface in lang/en.json (npm run language puts them there)", async () => {
  const { words, unread } = await gather();
  const english = read("en.json");
  expect(unread).toEqual([]);
  expect(Object.keys(words).filter((key) => !(key in english))).toEqual([]);
  expect(english).toEqual(words);
});

it("has the same blanks to fill in every translation", () => {
  const blanks = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
  for (const file of readdirSync(new URL("../lang", import.meta.url)).filter((name) => name.endsWith(".json") && name !== "en.json"))
    for (const [key, entry] of Object.entries(read(file)))
      for (const text of typeof entry === "string" ? [entry] : Object.values(entry)) if (text) expect(blanks(key), `${file}: ${key}`).toEqual(expect.arrayContaining(blanks(text)));
});

it("falls back to English, and fills in what it is given", () => {
  setWords("pl", { "Delete {name}": "Usuń {name}", "{count} words": { one: "{count} słowo", few: "{count} słowa", many: "{count} słów", other: "{count} słowa" }, Undo: "" });
  expect(t("Delete {name}", { name: "$& “X”" })).toBe("Usuń $& “X”");
  expect([1, 3, 5].map((count) => many(count, "word"))).toEqual(["1 słowo", "3 słowa", "5 słów"]);
  expect(t("Undo")).toBe("Undo");
  expect(tn(1, "{n} act", "{n} acts", { n: 1 })).toBe("1 act");
  expect(t("{{not a blank}", {})).toBe("{not a blank}");
});

it("puts elements where the translation wants them", () => {
  setWords("de", { "Press {key} to leave": "Zum Verlassen {key} drücken" });
  expect(renderToStaticMarkup(tx("Press {key} to leave", { key: createElement("kbd", null, "Esc") }))).toBe("Zum Verlassen <kbd>Esc</kbd> drücken");
});

it("starts a translation with the forms its language counts in", () => {
  expect(updated({ Undo: "Undo", "{count} words": { one: "", other: "" } }, { Undo: "Cofnij", Gone: "x" }, "pl")).toEqual({ Undo: "Cofnij", "{count} words": { one: "", few: "", many: "", other: "" } });
});
