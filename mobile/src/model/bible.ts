import { t } from "../../../src/i18n";
import { ENTRY_KINDS, OVERVIEW_FIELDS, byName, visibleFields, type Entry, type StoryBible } from "../../../src/model/bible";
import type { Project } from "../../../src/model/types";

/** The desktop's Story Bible code works on a whole book. A page here is only its Bible, so it is dressed as one with nothing else in it. */
export const asBook = (bible: StoryBible) => ({ bible, chapters: [], acts: [], boards: [], colorTags: [] }) as unknown as Project;
export const edited = (bible: StoryBible, recipe: (book: Project) => Project): StoryBible => recipe(asBook(bible)).bible ?? bible;

/** The page's words on their own, to copy. */
export function bibleMarkdown(bible: StoryBible): string {
  const part = (title: string, text: string | undefined) => (text?.trim() ? [`**${title}:** ${text.trim()}`] : []);
  const entry = (item: Entry) =>
    [`### ${item.name.trim() || t("Unnamed")}`, ...part("Role", item.role), ...part(t("Other Names"), item.aliases.map((name) => name.trim()).filter(Boolean).join(", ")), item.summary.trim(), ...visibleFields(asBook(bible), item).flatMap((field) => part(field.label, field.value)), item.page.trim()].filter(Boolean).join("\n\n");
  const overview = OVERVIEW_FIELDS.flatMap(({ key, label }) => part(label, bible.overview[key]));
  const themes = bible.themes.filter((theme) => theme.statement.trim() || theme.shows.trim()).map((theme) => `- ${[theme.statement.trim(), theme.shows.trim()].filter(Boolean).join(" ")}`);
  return [
    ...(overview.length ? ["## Overview", ...overview] : []),
    ...(themes.length ? ["## Themes", themes.join("\n")] : []),
    ...ENTRY_KINDS.flatMap(({ id, plural }) => {
      const found = bible.entries.filter((item) => item.kind === id).sort(byName);
      return found.length ? [`## ${plural}`, ...found.map(entry)] : [];
    }),
  ].join("\n\n");
}
