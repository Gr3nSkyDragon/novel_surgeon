import { t } from "../i18n";
import type { Entry } from "../model/bible";
import { addChange, changeFields, inOrder, removeChange, startValue, updateChange } from "../model/changes";
import { storyOrder } from "../model/plotting";
import type { Project } from "../model/types";
import { focusSoon } from "./focusSoon";
import { CloseIcon } from "./Icons";

/** The chapters of the book in the order they happen, for a list to choose from. */
export function ChapterOptions({ project }: { project: Project }) {
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title.trim() || t("Untitled Chapter")]));
  return storyOrder(project).flatMap((id) =>
    titles.has(id) ? (
      <option key={id} value={id}>
        {titles.get(id)}
      </option>
    ) : (
      []
    ),
  );
}

/** On an entry's page: what is different about it from some chapter on. */
export function EntryChanges({ entry, project, change }: { entry: Entry; project: Project; change: (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void }) {
  const fields = changeFields(project, entry);
  const order = new Set(storyOrder(project));
  return (
    <section className="bible-entry-section">
      <h3>{t("As the Story Goes On")}</h3>
      {inOrder(project, entry.changes ?? []).map((item) => (
        <div key={item.id} className="entry-change">
          <select value={order.has(item.chapterId) ? item.chapterId : ""} aria-label={t("From Which Chapter")} onChange={(event) => change((draft) => updateChange(draft, entry.id, item.id, { chapterId: event.target.value }), t("when something changes"))}>
            {!order.has(item.chapterId) && <option value="">{t("Chapter no longer in the book")}</option>}
            <ChapterOptions project={project} />
          </select>
          <select value={item.key} aria-label={t("What Changes")} onChange={(event) => change((draft) => updateChange(draft, entry.id, item.id, { key: event.target.value, ...(item.value === startValue(entry, item.key) ? { value: startValue(entry, event.target.value) } : {}) }), t("what changes"))}>
            {!fields.some((field) => field.key === item.key) && <option value={item.key}>{t("A field not shown here")}</option>}
            {fields.map((field) => (
              <option key={field.key} value={field.key}>
                {field.label}
              </option>
            ))}
          </select>
          <button type="button" className="ghost icon-button" aria-label={t("Remove This Change")} title={t("Remove")} onClick={() => change((draft) => removeChange(draft, entry.id, item.id), t("a change"))}>
            <CloseIcon size={13} />
          </button>
          <textarea rows={1} data-entry-change={item.id} value={item.value} aria-label={t("What It Is from Then On")} placeholder={t("From then on")} onChange={(event) => change((draft) => updateChange(draft, entry.id, item.id, { value: event.target.value }), t("a change"), `change:${item.id}`)} />
        </div>
      ))}
      <select
        className="bible-chip-add"
        value=""
        aria-label={t("Add a Change, from a Chapter On")}
        onChange={(event) => {
          const chapterId = event.target.value;
          if (!chapterId) return;
          let id = "";
          change((draft) => {
            const added = addChange(draft, entry.id, chapterId);
            id = added.id;
            return added.project;
          }, t("a change"));
          focusSoon(`[data-entry-change="${id}"]`, { select: true });
        }}
      >
        <option value="">{t("Changes in…")}</option>
        <ChapterOptions project={project} />
      </select>
    </section>
  );
}
