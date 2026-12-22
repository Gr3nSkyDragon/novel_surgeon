import { useSyncExternalStore } from "react";
import { settleTyping } from "./caret";
import { keepSettings } from "./keptSettings";
import { parseMoves, type OrnamentMoves } from "../model/ornaments";

/**
 * How the desk itself looks (theme, accent, sidebar). This is an app-wide
 * preference, kept on this computer, so every book and the home page match.
 */

export type DeskTheme = {
  id: string;
  name: string;
  mode: "dark" | "light";
  colors: {
    bg: string;
    panel: string;
    panel2: string;
    raised: string;
    text: string;
    muted: string;
    faint: string;
    line: string;
    lineStrong: string;
  };
};

export const DESK_THEMES: DeskTheme[] = [
  { id: "ember", name: "Ember", mode: "dark", colors: { bg: "#171513", panel: "#1f1c19", panel2: "#282420", raised: "#302b26", text: "#f1ece3", muted: "#a99d8d", faint: "#7d7365", line: "#352f29", lineStrong: "#4a4239" } },
  { id: "midnight", name: "Midnight", mode: "dark", colors: { bg: "#09090a", panel: "#111113", panel2: "#18181b", raised: "#202024", text: "#ededef", muted: "#9a9aa2", faint: "#6b6b73", line: "#232327", lineStrong: "#36363c" } },
  { id: "graphite", name: "Graphite", mode: "dark", colors: { bg: "#1e1f22", panel: "#26272b", panel2: "#2e3035", raised: "#36383e", text: "#e8e9ec", muted: "#a3a6ad", faint: "#7a7d85", line: "#3a3c42", lineStrong: "#4d5058" } },
  { id: "slate", name: "Slate", mode: "dark", colors: { bg: "#141a21", panel: "#1a222b", panel2: "#212b36", raised: "#283442", text: "#e6edf3", muted: "#9aa8b6", faint: "#6e7d8c", line: "#2a3643", lineStrong: "#3b4a5a" } },
  { id: "forest", name: "Forest", mode: "dark", colors: { bg: "#121813", panel: "#182019", panel2: "#1f2a21", raised: "#263328", text: "#e8efe6", muted: "#9fb09d", faint: "#728270", line: "#283529", lineStrong: "#3a4a3b" } },
  { id: "plum", name: "Plum", mode: "dark", colors: { bg: "#1a1420", panel: "#211a28", panel2: "#2a2133", raised: "#33283d", text: "#f0e9f3", muted: "#ad9fb7", faint: "#7f718a", line: "#352b40", lineStrong: "#4a3d57" } },
  { id: "daylight", name: "Daylight", mode: "light", colors: { bg: "#efe9df", panel: "#f7f3ec", panel2: "#fffcf6", raised: "#ffffff", text: "#2a241a", muted: "#6e6352", faint: "#978b78", line: "#e0d6c6", lineStrong: "#cbbfab" } },
  { id: "eggshell", name: "Eggshell", mode: "light", colors: { bg: "#f2ead5", panel: "#f8f1df", panel2: "#fcf7e9", raised: "#fffbf0", text: "#2f2717", muted: "#75684e", faint: "#9c8f73", line: "#e4d8bc", lineStrong: "#d1c2a0" } },
  { id: "fog", name: "Fog", mode: "light", colors: { bg: "#e8e9eb", panel: "#f1f2f4", panel2: "#f8f9fa", raised: "#ffffff", text: "#1f2328", muted: "#5f6670", faint: "#8a919b", line: "#d8dbe0", lineStrong: "#c2c7ce" } },
  { id: "sage", name: "Sage", mode: "light", colors: { bg: "#e5ede7", panel: "#eef5f0", panel2: "#f7fbf8", raised: "#ffffff", text: "#1d2a23", muted: "#5a6d62", faint: "#87998e", line: "#d1dfd6", lineStrong: "#b9cbc0" } },
];

export const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: "Amber", hex: "#c4842d" },
  { name: "Gold", hex: "#a68532" },
  { name: "Copper", hex: "#b56a3c" },
  { name: "Rose", hex: "#b85c6e" },
  { name: "Violet", hex: "#8d74a8" },
  { name: "Indigo", hex: "#6d7eb0" },
  { name: "Blue", hex: "#3d7ea6" },
  { name: "Teal", hex: "#458a84" },
  { name: "Green", hex: "#4f8f6a" },
  { name: "Slate", hex: "#73808c" },
];

/** Things minimal mode can be told to keep on screen. Minimal mode hides all of them by default. */
export type MinimalPart = "sidebar" | "topbar" | "titles" | "counts" | "save" | "toolbar" | "notes" | "spelling";

export const MINIMAL_PARTS: { id: MinimalPart; label: string }[] = [
  { id: "titles", label: "Chapter titles" },
  { id: "counts", label: "Word counts" },
  { id: "save", label: "Save status" },
  { id: "toolbar", label: "Formatting buttons" },
  { id: "notes", label: "Line note highlights" },
  { id: "spelling", label: "Spellcheck" },
  { id: "sidebar", label: "Sidebar" },
  { id: "topbar", label: "Top bar" },
];

export type Appearance = {
  desk: string;
  accent: string;
  sidebar: "open" | "collapsed";
  /** The Front Pages section of the sidebar is unfolded. */
  frontOpen: boolean;
  /** The Back Pages section is unfolded. */
  backOpen: boolean;
  /** The Cut Content section is unfolded. */
  cutOpen: boolean;
  /** Set once the collapsed-by-default sidebar sections have been applied. */
  sidebarFold: boolean;
  /** Minimal mode is on right now. Not remembered between launches. */
  minimal: boolean;
  /** What minimal mode keeps; empty is the barest. */
  minimalKeep: MinimalPart[];
  /** Minimal mode also fills the whole screen. */
  minimalFullscreen: boolean;
  /** Set once the old per-book Dark/Light and accent choice has been carried over. */
  migrated: boolean;
  /** Enter once for a paragraph, twice for a scene break, three times for a new chapter. */
  enterFlow: boolean;
  /** Curly quotes, em dashes and ellipses as they are typed. */
  smartPunctuation: boolean;
  /** Markdown symbols turn into formatting as they are typed or pasted. Off, they are ordinary characters. */
  markdownMode: boolean;
  /** Underline misspelled words. Minimal mode has its own choice, in `minimalKeep`. */
  spellcheck: boolean;
  /** The page shows the chapter's Markdown instead of bold and italics. */
  showMarkdown: boolean;
  /** Keep the line being written at the middle of the page. */
  typewriter: boolean;
  /** Ask about the writer's mood the first time a book is opened each day. */
  moodLog: boolean;
  tempUnit: "F" | "C";
  /** Show word count, chapters and last edited on the projects page. */
  bookInfo: boolean;
  /** Dashboard mode: a goals box at the top of the notes panel, above the notes. */
  goalsDash: boolean;
  /** Sprint dashboard mode: the sprint timer and its cards at the top of the notes panel. */
  sprintDash: boolean;
  /** In the sidebar's chapter list, each chapter's tag as a named bubble that changes it; off, a small colored dot that only shows it. */
  chapterTagNames: boolean;
  /** How large the writing page is drawn, 1 being its usual size. */
  pageZoom: number;
  /** The same in minimal mode, kept apart so a full-screen page can be larger. */
  minimalZoom: number;
  /** Ornaments moved to another group in Settings, such as a headpiece listed with the tailpieces. */
  ornamentMoves: OrnamentMoves;
};

const KEY = "novel-surgeon.appearance";
/** Where choices were kept before the app was renamed. */
const OLD_KEY = "bookplate.appearance";
const DEFAULTS: Appearance = { desk: "ember", accent: "#c4842d", sidebar: "open", frontOpen: false, backOpen: false, cutOpen: false, sidebarFold: true, minimal: false, minimalKeep: [], minimalFullscreen: true, migrated: false, enterFlow: false, smartPunctuation: false, markdownMode: true, spellcheck: true, showMarkdown: false, typewriter: false, moodLog: false, tempUnit: "F", bookInfo: true, goalsDash: false, sprintDash: false, chapterTagNames: false, pageZoom: 1, minimalZoom: 1, ornamentMoves: {} };

function load(): Appearance {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Appearance>;
    return {
      desk: DESK_THEMES.some((theme) => theme.id === parsed.desk) ? parsed.desk! : DEFAULTS.desk,
      accent: typeof parsed.accent === "string" && /^#[0-9a-f]{6}$/i.test(parsed.accent) ? parsed.accent : DEFAULTS.accent,
      sidebar: parsed.sidebar === "collapsed" ? "collapsed" : "open",
      frontOpen: parsed.sidebarFold === true && parsed.frontOpen === true,
      backOpen: parsed.sidebarFold === true && parsed.backOpen === true,
      cutOpen: parsed.sidebarFold === true && parsed.cutOpen === true,
      sidebarFold: true,
      minimal: false,
      minimalKeep: Array.isArray(parsed.minimalKeep) ? MINIMAL_PARTS.map((part) => part.id).filter((id) => parsed.minimalKeep!.includes(id)) : [],
      minimalFullscreen: parsed.minimalFullscreen !== false,
      migrated: parsed.migrated === true,
      enterFlow: parsed.enterFlow === true,
      smartPunctuation: parsed.smartPunctuation === true,
      markdownMode: parsed.markdownMode !== false,
      spellcheck: parsed.spellcheck !== false,
      showMarkdown: parsed.showMarkdown === true,
      typewriter: parsed.typewriter === true,
      moodLog: parsed.moodLog === true,
      tempUnit: parsed.tempUnit === "C" ? "C" : "F",
      bookInfo: parsed.bookInfo !== false,
      goalsDash: parsed.goalsDash === true,
      sprintDash: parsed.sprintDash === true,
      chapterTagNames: parsed.chapterTagNames === true,
      pageZoom: zoomOf(parsed.pageZoom),
      minimalZoom: zoomOf(parsed.minimalZoom),
      ornamentMoves: parseMoves(parsed.ornamentMoves),
    };
  } catch {
    return DEFAULTS;
  }
}

let current = load();
const listeners = new Set<() => void>();

export function setAppearance(patch: Partial<Appearance>): void {
  current = { ...current, ...patch };
  try {
    const { minimal: _session, ...stored } = current;
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Private windows can refuse storage; the choice still applies until reload.
  }
  keepSettings();
  applyAppearance(current);
  for (const listener of listeners) listener();
}

/** Shows or hides the Markdown itself. The open chapter's editor starts over, so it hands in its last words first. */
export function setShowMarkdown(showMarkdown: boolean): void {
  settleTyping();
  setAppearance({ showMarkdown });
}

/** The current appearance, outside React. */
export function currentAppearance(): Appearance {
  return current;
}

export function useAppearance(): Appearance {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}

/** Carry an older book's Dark/Light and accent choice over once. */
export function adoptLegacyTheme(chrome: string | undefined, accent: string | undefined): void {
  if (current.migrated) return;
  const legacyAccent: Record<string, string> = { amber: "#c4842d", blue: "#3d7ea6", green: "#4f8f6a", rose: "#b85c6e" };
  setAppearance({
    migrated: true,
    desk: chrome === "light" ? "daylight" : current.desk,
    accent: (accent && legacyAccent[accent]) ?? current.accent,
  });
}

export function deskTheme(id: string): DeskTheme {
  return DESK_THEMES.find((theme) => theme.id === id) ?? DESK_THEMES[0];
}

export function applyAppearance(appearance: Appearance = current): void {
  const theme = deskTheme(appearance.desk);
  const root = document.documentElement;
  root.dataset.chrome = theme.mode;
  root.dataset.desk = theme.id;
  // Everything the writer types in takes this from the root.
  root.spellcheck = appearance.minimal ? appearance.minimalKeep.includes("spelling") : appearance.spellcheck;
  const style = root.style;
  style.setProperty("--bg", theme.colors.bg);
  style.setProperty("--panel", theme.colors.panel);
  style.setProperty("--panel-2", theme.colors.panel2);
  style.setProperty("--raised", theme.colors.raised);
  style.setProperty("--text", theme.colors.text);
  style.setProperty("--muted", theme.colors.muted);
  style.setProperty("--faint", theme.colors.faint);
  style.setProperty("--line", theme.colors.line);
  style.setProperty("--line-strong", theme.colors.lineStrong);
  style.setProperty("--accent", appearance.accent);
  style.setProperty("--accent-ink", readableInk(appearance.accent));
  style.setProperty("--page-zoom", String(appearance.minimal ? appearance.minimalZoom : appearance.pageZoom));
}

/** The writing page's zoom levels, smallest to largest. */
export const PAGE_ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2, 2.25, 2.5];

function zoomOf(value: unknown): number {
  return typeof value === "number" && PAGE_ZOOMS.includes(value) ? value : 1;
}

/** Dark text on light accents, white on dark ones. */
export function readableInk(hex: string): string {
  const raw = hex.replace("#", "");
  const [red, green, blue] = [0, 2, 4].map((at) => Number.parseInt(raw.slice(at, at + 2), 16) / 255);
  const linear = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  return luminance > 0.22 ? "#1c140a" : "#ffffff";
}
