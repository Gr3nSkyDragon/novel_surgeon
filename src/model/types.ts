import type { PageStyle } from "./pageStyle";
export const PROJECT_FILE = "project.json";
export const CHAPTERS_DIR = "chapters";
export const ASSETS_DIR = "assets";
export const BLUEPENCIL_FILE = "bluepencil.toml";

export type ChromeTheme = "dark" | "light";
export type PaperPreset = "white" | "cream" | "sepia" | "custom";
export type Accent = "amber" | "blue" | "green" | "rose";

export type ThemeSettings = {
  /** Older books kept the desk look here; it now lives in the app (see state/appearance). */
  chrome: ChromeTheme;
  accent: Accent;
  paper: PaperPreset;
  paperHex: string;
  /** Typeface, spacing, paragraphs and drop caps for this book. */
  page?: Partial<PageStyle>;
};

export type Beat = {
  id: string;
  text: string;
};

export type Chapter = {
  id: string;
  title: string;
  filename: string;
  colorTagId: string | null;
  synopsis: string;
  beats: Beat[];
};

export type Act = {
  id: string;
  title: string;
  chapterIds: string[];
};

export type ColorTag = {
  id: string;
  name: string;
  hex: string;
};

export type BoardNodeKind = "major" | "sub" | "image";

export type BoardNode = {
  id: string;
  kind: BoardNodeKind;
  label: string;
  text: string;
  tagIds: string[];
  x: number;
  y: number;
  image?: string;
  color?: string;
  w?: number;
  h?: number;
};

export type BoardLink = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  bend?: { x: number; y: number };
};

export type Board = {
  id: string;
  name: string;
  kind: "brainstorm" | "mood";
  nodes: BoardNode[];
  links?: BoardLink[];
  bends?: Record<string, { x: number; y: number }>;
  templateFrom?: string;
};

export type Project = {
  version: 1;
  title: string;
  chapters: Chapter[];
  acts: Act[];
  colorTags: ColorTag[];
  boards: Board[];
  theme: ThemeSettings;
  /** Line notes the writer dismissed, by noteKey(). */
  dismissedNotes?: string[];
  /** Genre the chapter-length chart compares with (an id from the Gutenberg baselines). */
  analysisGenre?: string;
  defaultBoardIds?: {
    brainstorm?: string;
    mood?: string;
  };
};

export type Rename = {
  from: string;
  to: string;
};

export const PAPER_COLORS: Record<Exclude<PaperPreset, "custom">, string> = {
  white: "#fffcf7",
  cream: "#f7f1e3",
  sepia: "#f4ecd8",
};

export const ACCENT_COLORS: Record<Accent, string> = {
  amber: "#c4842d",
  blue: "#3d7ea6",
  green: "#4f8f6a",
  rose: "#b85c6e",
};

export const DEFAULT_TAG_DEFS: { name: string; hex: string }[] = [
  { name: "Rose", hex: "#e11d48" },
  { name: "Red", hex: "#dc2626" },
  { name: "Orange", hex: "#ea580c" },
  { name: "Amber", hex: "#d97706" },
  { name: "Gold", hex: "#ca8a04" },
  { name: "Lime", hex: "#65a30d" },
  { name: "Green", hex: "#16a34a" },
  { name: "Teal", hex: "#0f766e" },
  { name: "Cyan", hex: "#0891b2" },
  { name: "Blue", hex: "#2563eb" },
  { name: "Indigo", hex: "#4f46e5" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Magenta", hex: "#c026d3" },
  { name: "Pink", hex: "#db2777" },
  { name: "Slate", hex: "#475569" },
  { name: "Brown", hex: "#92400e" },
];

export function defaultTheme(): ThemeSettings {
  return {
    chrome: "dark",
    accent: "amber",
    paper: "sepia",
    paperHex: PAPER_COLORS.sepia,
  };
}

export function paperColor(theme: ThemeSettings): string {
  if (theme.paper === "custom") return theme.paperHex || PAPER_COLORS.sepia;
  return PAPER_COLORS[theme.paper];
}

export function inkForPaper(hex: string): string {
  const raw = hex.replace("#", "");
  const value = raw.length === 3 ? raw.split("").map((part) => part + part).join("") : raw;
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
  return luminance > 0.6 ? "#2b2416" : "#f6f1e7";
}
