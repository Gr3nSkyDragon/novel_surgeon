import { t } from "../i18n";
/** The desk colors a writer can pick from. The phone app uses the same ones. */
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
  { id: "ember", name: t("Ember"), mode: "dark", colors: { bg: "#171513", panel: "#1f1c19", panel2: "#282420", raised: "#302b26", text: "#f1ece3", muted: "#a99d8d", faint: "#7d7365", line: "#352f29", lineStrong: "#4a4239" } },
  { id: "midnight", name: t("Midnight"), mode: "dark", colors: { bg: "#09090a", panel: "#111113", panel2: "#18181b", raised: "#202024", text: "#ededef", muted: "#9a9aa2", faint: "#6b6b73", line: "#232327", lineStrong: "#36363c" } },
  { id: "graphite", name: t("Graphite"), mode: "dark", colors: { bg: "#1e1f22", panel: "#26272b", panel2: "#2e3035", raised: "#36383e", text: "#e8e9ec", muted: "#a3a6ad", faint: "#7a7d85", line: "#3a3c42", lineStrong: "#4d5058" } },
  { id: "slate", name: t("Slate"), mode: "dark", colors: { bg: "#141a21", panel: "#1a222b", panel2: "#212b36", raised: "#283442", text: "#e6edf3", muted: "#9aa8b6", faint: "#6e7d8c", line: "#2a3643", lineStrong: "#3b4a5a" } },
  { id: "forest", name: t("Forest"), mode: "dark", colors: { bg: "#121813", panel: "#182019", panel2: "#1f2a21", raised: "#263328", text: "#e8efe6", muted: "#9fb09d", faint: "#728270", line: "#283529", lineStrong: "#3a4a3b" } },
  { id: "plum", name: t("Plum"), mode: "dark", colors: { bg: "#1a1420", panel: "#211a28", panel2: "#2a2133", raised: "#33283d", text: "#f0e9f3", muted: "#ad9fb7", faint: "#7f718a", line: "#352b40", lineStrong: "#4a3d57" } },
  { id: "ink", name: t("Ink"), mode: "dark", colors: { bg: "#0c1322", panel: "#121b2e", panel2: "#19243b", raised: "#202d48", text: "#e4eaf5", muted: "#95a3bd", faint: "#69778f", line: "#22304a", lineStrong: "#334463" } },
  { id: "abyss", name: t("Abyss"), mode: "dark", colors: { bg: "#0b1819", panel: "#112123", panel2: "#182b2d", raised: "#1f3639", text: "#e2efee", muted: "#93adac", faint: "#677f7e", line: "#223a3c", lineStrong: "#335154" } },
  { id: "wine", name: t("Wine"), mode: "dark", colors: { bg: "#1b1114", panel: "#24171b", panel2: "#2f1e23", raised: "#39252b", text: "#f4e8e9", muted: "#b69aa0", faint: "#87707a", line: "#3d282e", lineStrong: "#573a42" } },
  { id: "mocha", name: t("Mocha"), mode: "dark", colors: { bg: "#1d1612", panel: "#271e18", panel2: "#322720", raised: "#3d3027", text: "#f3e9df", muted: "#b5a08e", faint: "#88776a", line: "#43352b", lineStrong: "#5d4b3e" } },
  { id: "moss", name: t("Moss"), mode: "dark", colors: { bg: "#17180f", panel: "#1f2115", panel2: "#292b1c", raised: "#323523", text: "#efefdf", muted: "#a9aa8e", faint: "#7d7e66", line: "#363926", lineStrong: "#4e5238" } },
  { id: "aubergine", name: t("Aubergine"), mode: "dark", colors: { bg: "#13101f", panel: "#1b172b", panel2: "#241f38", raised: "#2d2745", text: "#ebe8f6", muted: "#a49dbd", faint: "#776f92", line: "#302a49", lineStrong: "#463e66" } },
  { id: "daylight", name: t("Daylight"), mode: "light", colors: { bg: "#efe9df", panel: "#f7f3ec", panel2: "#fffcf6", raised: "#ffffff", text: "#2a241a", muted: "#6e6352", faint: "#978b78", line: "#e0d6c6", lineStrong: "#cbbfab" } },
  { id: "eggshell", name: t("Eggshell"), mode: "light", colors: { bg: "#f2ead5", panel: "#f8f1df", panel2: "#fcf7e9", raised: "#fffbf0", text: "#2f2717", muted: "#75684e", faint: "#9c8f73", line: "#e4d8bc", lineStrong: "#d1c2a0" } },
  { id: "fog", name: t("Fog"), mode: "light", colors: { bg: "#e8e9eb", panel: "#f1f2f4", panel2: "#f8f9fa", raised: "#ffffff", text: "#1f2328", muted: "#5f6670", faint: "#8a919b", line: "#d8dbe0", lineStrong: "#c2c7ce" } },
  { id: "sage", name: t("Sage"), mode: "light", colors: { bg: "#e5ede7", panel: "#eef5f0", panel2: "#f7fbf8", raised: "#ffffff", text: "#1d2a23", muted: "#5a6d62", faint: "#87998e", line: "#d1dfd6", lineStrong: "#b9cbc0" } },
  { id: "snow", name: t("Snow"), mode: "light", colors: { bg: "#f4f4f5", panel: "#fafafa", panel2: "#ffffff", raised: "#ffffff", text: "#18181b", muted: "#5b5b63", faint: "#8b8b94", line: "#e2e2e6", lineStrong: "#cacad0" } },
  { id: "sky", name: t("Sky"), mode: "light", colors: { bg: "#e2ecf4", panel: "#ecf3f9", panel2: "#f6fafd", raised: "#ffffff", text: "#1a2733", muted: "#53687a", faint: "#8296a7", line: "#cddce8", lineStrong: "#b2c7d8" } },
  { id: "lavender", name: t("Lavender"), mode: "light", colors: { bg: "#eae6f3", panel: "#f2effa", panel2: "#f9f7fd", raised: "#ffffff", text: "#272033", muted: "#685d7c", faint: "#9389a6", line: "#dbd4ea", lineStrong: "#c4badb" } },
  { id: "blush", name: t("Blush"), mode: "light", colors: { bg: "#f5e6e6", panel: "#faf0ef", panel2: "#fdf8f7", raised: "#ffffff", text: "#332022", muted: "#7b5d60", faint: "#a5888b", line: "#ead5d5", lineStrong: "#d8bbbc" } },
  { id: "apricot", name: t("Apricot"), mode: "light", colors: { bg: "#f8e7d6", panel: "#fcf0e4", panel2: "#fef8f1", raised: "#ffffff", text: "#35251a", muted: "#7c604b", faint: "#a78a74", line: "#edd8c3", lineStrong: "#dbbfa4" } },
  { id: "stone", name: t("Stone"), mode: "light", colors: { bg: "#d9d7d2", panel: "#e4e2de", panel2: "#edebe8", raised: "#f6f5f3", text: "#24221f", muted: "#5a5650", faint: "#837e76", line: "#c9c6c0", lineStrong: "#b0aca4" } },
];

/** The writer's own scheme: three colors they pick, and the rest worked out from them. */
export type CustomDesk = { bg: string; panel: string; text: string };
export const CUSTOM_DESK = "custom";
export const DEFAULT_CUSTOM: CustomDesk = { bg: "#dfe9ea", panel: "#eef4f4", text: "#1f2b2d" };

export const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: t("Amber"), hex: "#c4842d" },
  { name: t("Gold"), hex: "#a68532" },
  { name: t("Copper"), hex: "#b56a3c" },
  { name: t("Rose"), hex: "#b85c6e" },
  { name: t("Violet"), hex: "#8d74a8" },
  { name: t("Indigo"), hex: "#6d7eb0" },
  { name: t("Blue"), hex: "#3d7ea6" },
  { name: t("Teal"), hex: "#458a84" },
  { name: t("Green"), hex: "#4f8f6a" },
  { name: t("Slate"), hex: "#73808c" },
];

/** A saved custom scheme, or null if any of its colors is missing or malformed. */
export function parseCustomDesk(value: unknown): CustomDesk | null {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const { bg, panel, text } = raw;
  const isHex = (hex: unknown): hex is string => typeof hex === "string" && /^#[0-9a-f]{6}$/i.test(hex);
  return isHex(bg) && isHex(panel) && isHex(text) ? { bg, panel, text } : null;
}

const channels = (hex: string) => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
/** `share` of the way from one color to another. */
function blend(from: string, to: string, share: number): string {
  const end = channels(to);
  return `#${channels(from).map((value, at) => Math.round(value + (end[at] - value) * share).toString(16).padStart(2, "0")).join("")}`;
}

export function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** How far apart two colors are, from 1 to 21. Words need about 4.5 to be read with ease. */
export function contrastOf(a: string, b: string): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

export function customTheme({ bg, panel, text }: CustomDesk): DeskTheme {
  const mode = luminance(bg) > 0.22 ? "light" : "dark";
  const lift = (share: number) => blend(panel, "#ffffff", mode === "light" ? share : share / 8);
  return {
    id: CUSTOM_DESK,
    name: t("Custom"),
    mode,
    colors: { bg, panel, panel2: lift(0.45), raised: lift(0.9), text, muted: blend(text, panel, 0.3), faint: blend(text, panel, 0.5), line: blend(panel, text, 0.13), lineStrong: blend(panel, text, 0.26) },
  };
}

export function deskTheme(id: string, custom?: CustomDesk | null): DeskTheme {
  if (id === CUSTOM_DESK && custom) return customTheme(custom);
  return DESK_THEMES.find((theme) => theme.id === id) ?? DESK_THEMES[0];
}

/** Dark text on light accents, white on dark ones. */
export function readableInk(hex: string): string {
  const raw = hex.replace("#", "");
  const [red, green, blue] = [0, 2, 4].map((at) => Number.parseInt(raw.slice(at, at + 2), 16) / 255);
  const linear = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  return luminance > 0.22 ? "#1c140a" : "#ffffff";
}
