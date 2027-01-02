import { t } from "../i18n";
/** The buttons above the writing page, and the order the writer keeps them in. */
export const TOOLS = [
  { id: "bold", label: t("Bold"), keys: "Ctrl+B" },
  { id: "italic", label: t("Italic"), keys: "Ctrl+I" },
  { id: "underline", label: t("Underline"), keys: "Ctrl+U" },
  { id: "strike", label: t("Strikethrough"), keys: "Ctrl+Shift+S" },
  { id: "scene", label: t("Scene break") },
  { id: "symbols", label: t("Symbols") },
  { id: "image", label: t("Picture") },
  { id: "boxes", label: t("Bubbles and boxes") },
  { id: "table", label: t("Table") },
  { id: "verse", label: t("Poetry"), keys: t("Ctrl+Shift+Enter starts a line") },
  { id: "footnote", label: t("Footnote"), keys: "Ctrl+Alt+F" },
  { id: "thesaurus", label: t("Thesaurus"), keys: "Shift+F7" },
  { id: "placeholder", label: t("[DERF] placeholder"), keys: "Ctrl+Shift+P" },
  { id: "cut", label: t("Move to Cut Content"), keys: "Ctrl+Shift+X" },
] as const satisfies { id: string; label: string; keys?: string }[];

export type ToolId = (typeof TOOLS)[number]["id"];
/** The ones used most, the special ones past the divider, and those taken off the bar. */
export type Toolbar = { main: ToolId[]; more: ToolId[]; off: ToolId[] };
export type ToolGroup = keyof Toolbar;
export const TOOL_GROUPS: { id: ToolGroup; label: string }[] = [
  { id: "main", label: t("Most used") },
  { id: "more", label: t("Special") },
  { id: "off", label: t("Not on the bar") },
];

export const DEFAULT_TOOLBAR: Toolbar = {
  main: ["bold", "italic", "underline", "scene"],
  more: ["strike", "symbols", "image", "boxes", "table", "verse", "footnote", "thesaurus", "placeholder", "cut"],
  off: [],
};

export const toolOf = (id: ToolId): { id: ToolId; label: string; keys?: string } => TOOLS.find((tool) => tool.id === id)!;

/** Each button once. One this copy of the choices has never heard of goes at the end of the special ones. */
export function parseToolbar(value: unknown): Toolbar {
  if (!value || typeof value !== "object") return DEFAULT_TOOLBAR;
  const left = new Set<ToolId>(TOOLS.map((tool) => tool.id));
  const read = (list: unknown) => (Array.isArray(list) ? list : []).filter((id): id is ToolId => left.delete(id as ToolId));
  const raw = value as Record<string, unknown>;
  const [main, more, off] = [read(raw.main), read(raw.more), read(raw.off)];
  return { main, more: [...more, ...left], off };
}

/** Puts a button in a group, before the one now at `at`. */
export function placeTool(bar: Toolbar, id: ToolId, group: ToolGroup, at: number): Toolbar {
  const from = bar[group].indexOf(id);
  const next = { main: bar.main.filter((item) => item !== id), more: bar.more.filter((item) => item !== id), off: bar.off.filter((item) => item !== id) };
  next[group].splice(from >= 0 && from < at ? at - 1 : at, 0, id);
  return next;
}

/** One place along, from the end of a group into the next one. */
export function stepTool(bar: Toolbar, id: ToolId, step: 1 | -1): Toolbar {
  const groups = TOOL_GROUPS.map((group) => group.id);
  const group = groups.find((item) => bar[item].includes(id))!;
  const at = bar[group].indexOf(id) + step;
  if (at >= 0 && at < bar[group].length) return placeTool(bar, id, group, step > 0 ? at + 1 : at);
  const next = groups[groups.indexOf(group) + step];
  return next ? placeTool(bar, id, next, step > 0 ? 0 : bar[next].length) : bar;
}
