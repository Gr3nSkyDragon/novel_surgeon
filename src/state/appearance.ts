import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import { settleTyping } from "./caret";
import { keepSettings } from "./keptSettings";
import { ACCENT_PRESETS, CUSTOM_DESK, DEFAULT_CUSTOM, DESK_THEMES, deskTheme, parseCustomDesk, readableInk, type CustomDesk, type DeskTheme } from "../model/deskThemes";
import { RECENT_SYMBOLS } from "../model/symbols";
import { DEFAULT_TOOLBAR, parseToolbar, type Toolbar } from "../model/toolbar";
import { parseGarden, type GardenPage } from "../model/garden";
import { parseMoves, type OrnamentMoves } from "../model/ornaments";

/**
 * How the desk itself looks (theme, accent, sidebar). This is an app-wide
 * preference, kept on this computer, so every book and the home page match.
 */

export { ACCENT_PRESETS, DESK_THEMES, deskTheme, readableInk, type DeskTheme };

/** Things minimal mode can be told to keep on screen. Minimal mode hides all of them by default. */
export type MinimalPart = "sidebar" | "topbar" | "titles" | "subtitles" | "epigraphs" | "ornaments" | "counts" | "toolbar" | "notes" | "spelling" | "goals" | "sprints";

/** The cards minimal mode can float over the page. */
export type FloatCard = "goals" | "sprints";
/** Where a floating card is, as shares of the room it has: 0 is the left or top, 1 the right or bottom. */
export type FloatSpot = { x: number; y: number };
export const FLOAT_SPOTS: Record<FloatCard, FloatSpot> = { goals: { x: 1, y: 0.25 }, sprints: { x: 1, y: 0.95 } };

export const MINIMAL_PARTS: { id: MinimalPart; label: string }[] = [
  { id: "titles", label: t("Chapter Titles") },
  { id: "subtitles", label: t("Chapter Subtitles") },
  { id: "epigraphs", label: t("Epigraphs") },
  { id: "ornaments", label: t("Headpieces and Tailpieces") },
  { id: "counts", label: t("Word Counts") },
  { id: "toolbar", label: t("Formatting Buttons") },
  { id: "notes", label: t("Line Note Highlights") },
  { id: "spelling", label: t("Spellcheck") },
  { id: "goals", label: t("Goals") },
  { id: "sprints", label: t("Sprints") },
  { id: "sidebar", label: t("Sidebar") },
  { id: "topbar", label: t("Top Bar") },
];

export type Appearance = {
  desk: string;
  /** The writer's own scheme, kept while another is in use. */
  customDesk: CustomDesk;
  accent: string;
  sidebar: "open" | "collapsed";
  /** The Front Pages section of the sidebar is unfolded. */
  frontOpen: boolean;
  /** The Back Pages section is unfolded. */
  backOpen: boolean;
  /** The Cut Content section is unfolded. */
  cutOpen: boolean;
  /** The panel beside the page: the notes, or the side-by-side window. */
  panel: "closed" | "notes" | "reference";
  /** How wide the notes are, in pixels. */
  notesWidth: number;
  /** How much of the window, less the sidebar, the side-by-side window takes. */
  besideShare: number;
  /** The side-by-side window is on the left, and the writing and its sidebar on the right. */
  besideSwapped: boolean;
  /** The sidebar while the side-by-side window is open, apart from its usual state. */
  besideSidebar: "open" | "collapsed";
  /** The chapters' sidebar and the loose pages' while the writing and the scratchpad are side by side. */
  padSidebar: "open" | "collapsed";
  looseSidebar: "open" | "collapsed";
  /** Side by side, these sidebars are not shown at all. */
  hideChapters: boolean;
  hideLoose: boolean;
  /** Where the writer left minimal mode's floating cards. */
  floats: Record<FloatCard, FloatSpot>;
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
  /** Dictated words show as they are said, not only at each pause. */
  liveWords: boolean;
  /** Each chapter's footnotes are listed under its text. */
  footnotes: boolean;
  /** Offer Story Bible names as they are being typed. */
  suggestNames: boolean;
  /** Dims the page around the paragraph or sentence being written. */
  focusOn: "off" | "paragraph" | "sentence";
  /** Curly quotes, em dashes and ellipses as they are typed. */
  smartPunctuation: boolean;
  /** Markdown symbols turn into formatting as they are typed or pasted. Off, they are ordinary characters. */
  markdownMode: boolean;
  /** Underline misspelled words. Minimal mode has its own choice, in `minimalKeep`. */
  spellcheck: boolean;
  /** The page shows the chapter's Markdown instead of bold and italics. */
  showMarkdown: boolean;
  /** Vim-style keys on the writing page: Esc to move about, i to write. */
  vimKeys: boolean;
  /** Keep the line being written at the middle of the page. */
  typewriter: boolean;
  /** Every chapter near the screen is open for writing at once, and the cursor walks from one into the next. */
  continuous: boolean;
  /** Ask about the writer's mood the first time a book is opened each day. */
  moodLog: boolean;
  tempUnit: "F" | "C";
  /** Show word count, chapters and last edited on the projects page. */
  bookInfo: boolean;
  /** The picture behind the projects page: one of HOME_ART, "own" or "none". */
  homeArt: string;
  /** How plainly it shows, in percent. */
  homeArtStrength: number;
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
  /** The formatting buttons above the page: their order, and which are off it. */
  toolbar: Toolbar;
  /** The Idea Garden's pages, in the order the sidebar lists them. */
  garden: GardenPage[];
  /** The formatting bar is unfolded. */
  toolbarOpen: boolean;
  /** Symbols put on the page lately, the newest first. */
  recentSymbols: string[];
};

const KEY = "novel-surgeon.appearance";
/** Where choices were kept before the app was renamed. */
const OLD_KEY = "bookplate.appearance";
const DEFAULTS: Appearance = { desk: "ember", customDesk: DEFAULT_CUSTOM, accent: "#c4842d", sidebar: "open", frontOpen: false, backOpen: false, cutOpen: false, panel: "closed", notesWidth: 340, besideShare: 0.5, besideSwapped: false, besideSidebar: "collapsed", padSidebar: "open", looseSidebar: "open", hideChapters: false, hideLoose: false, floats: FLOAT_SPOTS, sidebarFold: true, minimal: false, minimalKeep: [], minimalFullscreen: true, migrated: false, enterFlow: false, liveWords: true, footnotes: true, suggestNames: false, focusOn: "off", smartPunctuation: false, markdownMode: true, spellcheck: true, showMarkdown: false, vimKeys: false, typewriter: false, continuous: false, moodLog: false, tempUnit: "F", bookInfo: true, homeArt: "library", homeArtStrength: 30, goalsDash: false, sprintDash: false, chapterTagNames: false, pageZoom: 1, minimalZoom: 1, ornamentMoves: {}, toolbar: DEFAULT_TOOLBAR, garden: parseGarden(null), toolbarOpen: true, recentSymbols: [] };

/** The writing page's zoom levels, smallest to largest. Above `load`, which needs them as this file starts. */
export const PAGE_ZOOMS = [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.75, 2, 2.25, 2.5];

function zoomOf(value: unknown): number {
  return typeof value === "number" && PAGE_ZOOMS.includes(value) ? value : 1;
}

const between = (value: unknown, low: number, high: number, usual: number): number => (typeof value === "number" && Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : usual);
const spotOf = (value: FloatSpot | undefined, usual: FloatSpot): FloatSpot => ({ x: between(value?.x, 0, 1, usual.x), y: between(value?.y, 0, 1, usual.y) });

function load(): Appearance {
  try {
    const raw = localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Appearance>;
    return {
      desk: parsed.desk === CUSTOM_DESK || DESK_THEMES.some((theme) => theme.id === parsed.desk) ? parsed.desk! : DEFAULTS.desk,
      customDesk: parseCustomDesk(parsed.customDesk) ?? DEFAULT_CUSTOM,
      accent: typeof parsed.accent === "string" && /^#[0-9a-f]{6}$/i.test(parsed.accent) ? parsed.accent : DEFAULTS.accent,
      sidebar: parsed.sidebar === "collapsed" ? "collapsed" : "open",
      frontOpen: parsed.sidebarFold === true && parsed.frontOpen === true,
      backOpen: parsed.sidebarFold === true && parsed.backOpen === true,
      cutOpen: parsed.sidebarFold === true && parsed.cutOpen === true,
      panel: parsed.panel === "notes" || parsed.panel === "reference" ? parsed.panel : "closed",
      notesWidth: between(parsed.notesWidth, 300, 900, DEFAULTS.notesWidth),
      besideShare: between(parsed.besideShare, 0.15, 0.85, DEFAULTS.besideShare),
      besideSwapped: parsed.besideSwapped === true,
      besideSidebar: parsed.besideSidebar === "open" ? "open" : "collapsed",
      padSidebar: parsed.padSidebar === "collapsed" ? "collapsed" : "open",
      looseSidebar: parsed.looseSidebar === "collapsed" ? "collapsed" : "open",
      hideChapters: parsed.hideChapters === true,
      hideLoose: parsed.hideLoose === true,
      floats: { goals: spotOf(parsed.floats?.goals, FLOAT_SPOTS.goals), sprints: spotOf(parsed.floats?.sprints, FLOAT_SPOTS.sprints) },
      sidebarFold: true,
      minimal: false,
      minimalKeep: Array.isArray(parsed.minimalKeep) ? MINIMAL_PARTS.map((part) => part.id).filter((id) => parsed.minimalKeep!.includes(id)) : [],
      minimalFullscreen: parsed.minimalFullscreen !== false,
      migrated: parsed.migrated === true,
      enterFlow: parsed.enterFlow === true,
      liveWords: parsed.liveWords !== false,
      footnotes: parsed.footnotes !== false,
      suggestNames: parsed.suggestNames === true,
      focusOn: parsed.focusOn === "paragraph" || parsed.focusOn === "sentence" ? parsed.focusOn : "off",
      smartPunctuation: parsed.smartPunctuation === true,
      markdownMode: parsed.markdownMode !== false,
      spellcheck: parsed.spellcheck !== false,
      showMarkdown: parsed.showMarkdown === true,
      vimKeys: parsed.vimKeys === true,
      typewriter: parsed.typewriter === true,
      continuous: parsed.continuous === true,
      moodLog: parsed.moodLog === true,
      tempUnit: parsed.tempUnit === "C" ? "C" : "F",
      bookInfo: parsed.bookInfo !== false,
      homeArt: typeof parsed.homeArt === "string" ? parsed.homeArt : DEFAULTS.homeArt,
      homeArtStrength: typeof parsed.homeArtStrength === "number" ? Math.min(100, Math.max(5, parsed.homeArtStrength)) : DEFAULTS.homeArtStrength,
      goalsDash: parsed.goalsDash === true,
      sprintDash: parsed.sprintDash === true,
      chapterTagNames: parsed.chapterTagNames === true,
      pageZoom: zoomOf(parsed.pageZoom),
      minimalZoom: zoomOf(parsed.minimalZoom),
      ornamentMoves: parseMoves(parsed.ornamentMoves),
      toolbar: parseToolbar(parsed.toolbar),
      garden: parseGarden(parsed.garden),
      toolbarOpen: parsed.toolbarOpen !== false,
      recentSymbols: (Array.isArray(parsed.recentSymbols) ? parsed.recentSymbols : []).filter((item): item is string => typeof item === "string" && item.length < 40).slice(0, RECENT_SYMBOLS),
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

export function applyAppearance(appearance: Appearance = current): void {
  const theme = deskTheme(appearance.desk, appearance.customDesk);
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
  style.setProperty("--notes-px", `${appearance.notesWidth}px`);
  style.setProperty("--beside-share", String(appearance.besideShare));
  style.setProperty("--page-zoom", String(appearance.minimal ? appearance.minimalZoom : appearance.pageZoom));
}
