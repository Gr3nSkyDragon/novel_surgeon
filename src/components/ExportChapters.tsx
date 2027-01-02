import { t, tn } from "../i18n";
import { useMemo, useState } from "react";
import { backPages } from "../model/backPages";
import { frontPages } from "../model/frontPages";
import { manuscriptOrder } from "../model/project";
import { cachedWordCount } from "../model/wordcache";
import { useStudio, type ChapterFormat } from "../state/studio";
import { Dialog } from "./Dialog";
import { WordLayoutFields, keepWordLayout, lastWordLayout } from "./WordExport";

const FORMATS: { id: ChapterFormat; name: string }[] = [
  { id: "docx", name: t("Word Document") },
  { id: "epub", name: t("EPUB E-Book") },
  { id: "markdown", name: t("Markdown") },
  { id: "pdf", name: t("Regular PDF") },
];
/** Kept while the app is open, so sending chapter after chapter the same way is quick. */
let lastFormat: ChapterFormat = "docx";

/** One chapter, or several bundled into one file. */
export function ExportChapters({ id, onClose }: { id: string; onClose: () => void }) {
  const studio = useStudio();
  const project = studio.project!;
  const order = useMemo(() => manuscriptOrder(project), [project]);
  const [chosen, setChosen] = useState<Set<string>>(() => new Set(order.includes(id) ? [id] : []));
  const [format, setFormat] = useState(lastFormat);
  const [layout, setLayout] = useState(lastWordLayout);
  const [pages, setPages] = useState(false);
  const [busy, setBusy] = useState(false);
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title]));
  const ids = order.filter((item) => chosen.has(item));
  const words = ids.reduce((sum, item) => sum + cachedWordCount(studio.texts[item] ?? ""), 0);
  const hasPages = useMemo(() => frontPages(project).length + backPages(project).length > 0, [project]);
  const toggle = (group: string[], on: boolean) => {
    const next = new Set(chosen);
    for (const item of group) if (on) next.add(item);
    else next.delete(item);
    setChosen(next);
  };
  const run = async () => {
    setBusy(true);
    lastFormat = format;
    if (format === "docx") keepWordLayout(layout);
    await studio.exportChapters(ids, format === "docx" ? layout : format, pages);
    onClose();
  };
  return (
    <Dialog title={t("Export Chapters")} className="audio-modal" onClose={onClose}>
      <fieldset className="audio-chapters">
        <legend>
          {t("Chapters")}
          <button type="button" className="ghost" onClick={() => toggle(order, ids.length !== order.length)}>
            {ids.length === order.length ? t("None") : t("All")}
          </button>
        </legend>
        <div className="audio-list">
          {project.acts.map((act) => {
            const group = act.chapterIds.filter((item) => order.includes(item));
            if (!group.length) return null;
            const all = group.every((item) => chosen.has(item));
            return (
              <div key={act.id} role="group" aria-label={act.title}>
                {project.acts.length > 1 && (
                  <label className="export-act">
                    <input type="checkbox" checked={all} onChange={(event) => toggle(group, event.target.checked)} />
                    <span>{act.title}</span>
                  </label>
                )}
                {group.map((item) => (
                  <label key={item}>
                    <input type="checkbox" checked={chosen.has(item)} onChange={(event) => toggle([item], event.target.checked)} />
                    <span>{titles.get(item) || t("Untitled Chapter")}</span>
                    <span className="muted small">{t("{cachedWordCount} words", { cachedWordCount: cachedWordCount(studio.texts[item] ?? "").toLocaleString() })}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>
      </fieldset>
      <label className="front-field">
        <span>{t("Format")}</span>
        <select value={format} onChange={(event) => setFormat(event.target.value as ChapterFormat)}>
          {FORMATS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      {format === "docx" && <WordLayoutFields layout={layout} onLayout={setLayout} />}
      {hasPages && !(format === "docx" && layout !== "docx") && (
        <label className="toggle-line small-toggle">
          <input type="checkbox" checked={pages} onChange={(event) => setPages(event.target.checked)} />
          <span className="switch" aria-hidden="true" />
          {t("Include the Front Pages, Back Pages, and Cover")}
        </label>
      )}
      <p className="muted small">
        {ids.length === 0 ? t("Pick at least one chapter.") : tn(ids.length, "{ids} chapter, {words} words, in one file.", "{ids} chapters, {words} words, in one file.", { ids: ids.length, words: words.toLocaleString() })}
      </p>
      <div className="row">
        <button type="button" className="ghost" onClick={onClose}>
          {t("Cancel")}
        </button>
        <button type="button" className="primary" disabled={ids.length === 0 || busy} onClick={() => void run()}>
          {t("Export")}
        </button>
      </div>
    </Dialog>
  );
}
