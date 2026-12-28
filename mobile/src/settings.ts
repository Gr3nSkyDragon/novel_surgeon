import { useSyncExternalStore } from "react";
import { ACCENT_PRESETS, DESK_THEMES, parseCustomDesk } from "../../src/model/deskThemes";
import type { DeskLook } from "../../src/model/link";
import { linesOf, type Lines } from "../../src/scribe/lines";
import { FONTS } from "./look";
import type { Mode } from "./store";
import { readHidden, readTabs } from "./tabs";

/** Choices about the app itself, kept on this phone. */
export type Settings = {
  /** The outline's row of places a new point can go. */
  addRow: boolean;
  /** In Write, Enter twice for a scene break and three times for a new chapter. */
  enters: boolean;
  /** In Write, the line being written stays in the middle of the page. */
  typewriter: boolean;
  /** In Write, only the page shows while typing. */
  minimal: boolean;
  /** The microphone's bar shows in Write. */
  dictation: boolean;
  /** Dictated words show as they are said, not only at each pause. */
  liveWords: boolean;
  /** Words read from a handwritten page run on, or keep the lines they had there. */
  lines: Lines;
  /** Every mode, in the order its tab goes, and the ones that have none. */
  tabs: Mode[];
  hidden: Mode[];
  /** Tabs as icons, with a name on the open one, or as names alone. */
  tabStyle: "icons" | "text";
  /** "desk" follows the desktop. */
  theme: string;
  accent: string;
  page: "paper" | "white" | "dark";
  appFont: string;
  textFont: string;
  /** Work goes to and from the desktop by itself while both apps are open. */
  sync: boolean;
  /** The desktop's own colors, as it last sent them. */
  desk: DeskLook;
};

const KEY = "novel-surgeon-mobile.settings";
const isTheme = (id: unknown): id is string => DESK_THEMES.some((theme) => theme.id === id);
const isColor = (hex: unknown): hex is string => typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex);
const isFont = (id: unknown): id is string => FONTS.some((font) => font.id === id);

/** Anything missing or unknown gets the usual choice. */
export function readSettings(found: Partial<Settings>): Settings {
  return {
    addRow: found.addRow === true,
    enters: found.enters !== false,
    typewriter: found.typewriter === true,
    minimal: found.minimal === true,
    dictation: found.dictation !== false,
    liveWords: found.liveWords !== false,
    lines: linesOf(found.lines),
    sync: found.sync === true,
    tabs: readTabs(found.tabs),
    hidden: readHidden(found.hidden),
    tabStyle: found.tabStyle === "text" ? "text" : "icons",
    theme: isTheme(found.theme) ? found.theme : "desk",
    accent: isColor(found.accent) ? found.accent : "desk",
    page: found.page === "white" || found.page === "dark" ? found.page : "paper",
    appFont: isFont(found.appFont) ? found.appFont : "system",
    textFont: isFont(found.textFont) ? found.textFont : "serif",
    desk: { theme: isTheme(found.desk?.theme) ? found.desk.theme : DESK_THEMES[0].id, accent: isColor(found.desk?.accent) ? found.desk.accent : ACCENT_PRESETS[0].hex, custom: parseCustomDesk(found.desk?.custom) ?? undefined },
  };
}

let settings = readSettings({});
try {
  settings = readSettings((JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}) as Partial<Settings>);
} catch {
  // The usual ones will do.
}
const watchers = new Set<() => void>();
export const watchSettings = (hear: () => void) => (watchers.add(hear), () => void watchers.delete(hear));

export const currentSettings = (): Settings => settings;
export const useSettings = (): Settings => useSyncExternalStore(watchSettings, currentSettings);
export function setSettings(patch: Partial<Settings>): void {
  settings = readSettings({ ...settings, ...patch });
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Only means it is not remembered.
  }
  watchers.forEach((hear) => hear());
}
