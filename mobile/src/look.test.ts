import { expect, it } from "vitest";
import { ACCENT_PRESETS, DESK_THEMES } from "../../src/model/deskThemes";
import { contrast, lookOf } from "./look";
import { readSettings, type Settings } from "./settings";

it("follows the desktop's colors until the writer picks their own", () => {
  const desk = { theme: "sage", accent: "#8d74a8" };
  expect(lookOf(readSettings({ desk })).vars).toMatchObject({ "--bg": "#e5ede7", "--accent": "#8d74a8" });
  expect(lookOf(readSettings({ desk })).mode).toBe("light");
  expect(lookOf(readSettings({ desk, theme: "plum" })).vars).toMatchObject({ "--bg": "#1a1420", "--accent": "#8d74a8" });
});

it("falls back to the usual look for anything it does not know", () => {
  const odd = { theme: "neon", accent: "red", appFont: "comic", page: "pink", desk: { theme: "x", accent: "url(evil)" } } as unknown as Partial<Settings>;
  expect(readSettings(odd)).toEqual(readSettings({}));
});

it("keeps words readable in every theme, accent and page color", () => {
  for (const { id } of DESK_THEMES) {
    for (const { hex } of ACCENT_PRESETS) {
      for (const page of ["paper", "white", "dark"] as const) {
        const { vars } = lookOf(readSettings({ theme: id, accent: hex, page }));
        const pairs = [["--text", "--raised"], ["--muted", "--raised"], ["--muted", "--bg"], ["--accent-text", "--raised"], ["--danger", "--panel-2"], ["--ink", "--paper"], ["--paper-muted", "--paper"], ["--paper-accent", "--paper"]];
        for (const [words, behind] of pairs) expect(contrast(vars[words], vars[behind]), `${id} ${hex} ${words} on ${behind}`).toBeGreaterThanOrEqual(4.4);
        expect(contrast(vars["--accent-ink"], vars["--accent"]), `${hex} button`).toBeGreaterThanOrEqual(3);
      }
    }
  }
});
