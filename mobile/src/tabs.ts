import { t } from "../../src/i18n";
import type { IconName } from "./Icon";
import type { Mode } from "./store";

/** The modes, in their usual order. Settings can hide some, or put them in another. */
export const TABS: { id: Mode; name: string; /** What one of its pages is called. */ page: string; icon: IconName }[] = [
  { id: "scratch", name: t("Scratchpad"), page: "page", icon: "edit" },
  { id: "notes", name: t("Notes"), page: "notebook", icon: "note" },
  { id: "write", name: t("Write"), page: "book", icon: "chapter" },
  { id: "outline", name: t("Outline"), page: "outline", icon: "outline" },
  { id: "board", name: t("Board"), page: "board", icon: "ideas" },
  { id: "bible", name: t("Story Bible"), page: t("Story Bible"), icon: "bible" },
];
export const tabOf = (mode: Mode) => TABS.find((tab) => tab.id === mode)!;

/** Every mode once, those missing or unknown put right. */
export function readTabs(found: unknown): Mode[] {
  const known = (Array.isArray(found) ? found : []).filter((id, at, all): id is Mode => TABS.some((tab) => tab.id === id) && all.indexOf(id) === at);
  return [...known, ...TABS.map((tab) => tab.id).filter((id) => !known.includes(id))];
}

/** The hidden ones. Something always shows. */
export function readHidden(found: unknown): Mode[] {
  const hidden = TABS.map((tab) => tab.id).filter((id) => Array.isArray(found) && found.includes(id));
  return hidden.length < TABS.length ? hidden : [];
}

export function moved<T>(list: T[], from: number, to: number): T[] {
  const next = list.filter((_, at) => at !== from);
  next.splice(to, 0, list[from]);
  return next;
}
