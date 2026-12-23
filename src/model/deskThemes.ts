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

export function deskTheme(id: string): DeskTheme {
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
