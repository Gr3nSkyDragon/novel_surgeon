import { t } from "../../src/i18n";
import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { customTheme, deskTheme, readableInk } from "../../src/model/deskThemes";
import type { Settings } from "./settings";

const SANS = 'system-ui, -apple-system, Roboto, "Segoe UI", sans-serif';
const SERIF = '"Iowan Old Style", Palatino, "Palatino Linotype", "Book Antiqua", Georgia, "Noto Serif", serif';

/** The first two are the phone's own. The rest come with the app (fonts.css). */
export const FONTS: { id: string; name: string; stack: string; /** Its letters are wide: the tabs need smaller ones to fit. */ wide?: boolean }[] = [
  { id: "system", name: t("Phone's Own"), stack: SANS },
  { id: "serif", name: t("Phone's Serif"), stack: SERIF },
  { id: "literata", name: "Literata", stack: `Literata, ${SERIF}` },
  { id: "garamond", name: "Garamond", stack: `"EB Garamond", ${SERIF}` },
  { id: "typewriter", name: "Typewriter", stack: '"Courier Prime", monospace', wide: true },
  { id: "hyperlegible", name: t("Atkinson Hyperlegible"), stack: `"Atkinson Hyperlegible", ${SANS}` },
  { id: "dyslexic", name: "OpenDyslexic", stack: `OpenDyslexic, ${SANS}`, wide: true },
];

export const PAGES = {
  paper: { page: "#f4ecd8", ink: "#2b2416", faint: "#6f6350" },
  white: { page: "#ffffff", ink: "#1b1b1b", faint: "#666666" },
  dark: { page: "#171513", ink: "#d8d0c3", faint: "#a39888" },
};

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
function light(hex: string): number {
  const [red, green, blue] = channels(hex).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
export function contrast(a: string, b: string): number {
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** A color used for words: moved toward the text's own color only as far as it takes to be read on that background. */
export function legible(color: string, text: string, behind: string): string {
  const [from, to] = [channels(color), channels(text)];
  for (let step = 0; step <= 20; step += 1) {
    const mixed = `#${from.map((value, at) => Math.round(value + ((to[at] - value) * step) / 20).toString(16).padStart(2, "0")).join("")}`;
    if (contrast(mixed, behind) >= 4.5) return mixed;
  }
  return text;
}

/** Everything about the app's looks, as the stylesheet's variables. */
export function lookOf(settings: Settings): { id: string; mode: "dark" | "light"; vars: Record<string, string> } {
  const { id, mode, colors } = settings.theme === "desk" && settings.desk.custom ? customTheme(settings.desk.custom) : deskTheme(settings.theme === "desk" ? settings.desk.theme : settings.theme);
  const accent = settings.accent === "desk" ? settings.desk.accent : settings.accent;
  const paper = PAGES[settings.page];
  const red = mode === "dark" ? "#e8826f" : "#a8321c";
  const font = (id: string) => FONTS.find((item) => item.id === id) ?? FONTS[0];
  return {
    id,
    mode,
    vars: {
      "--bg": colors.bg,
      "--panel": colors.panel,
      "--panel-2": colors.panel2,
      "--raised": colors.raised,
      "--text": colors.text,
      "--muted": legible(colors.muted, colors.text, colors.raised),
      "--line": colors.line,
      "--line-strong": colors.lineStrong,
      "--accent": accent,
      "--accent-ink": readableInk(accent),
      "--accent-text": legible(accent, colors.text, colors.raised),
      "--danger": red,
      "--paper": paper.page,
      "--ink": paper.ink,
      "--paper-muted": paper.faint,
      "--paper-accent": legible(accent, paper.ink, paper.page),
      "--paper-danger": settings.page === "dark" ? "#e8826f" : "#96301c",
      "--ui": font(settings.appFont).stack,
      "--serif": font(settings.textFont).stack,
      "--tab": font(settings.appFont).wide ? "clamp(11px, 3.1vw, 14px)" : "clamp(13px, 3.7vw, 15px)",
    },
  };
}

export function applyLook(settings: Settings): void {
  const { id, mode, vars } = lookOf(settings);
  const root = document.documentElement;
  root.dataset.desk = id;
  root.dataset.chrome = mode;
  root.style.colorScheme = mode;
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", vars["--panel"]);
  if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: mode === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}
