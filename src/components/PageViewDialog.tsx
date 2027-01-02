import { t } from "../i18n";
import { manuscriptOrder } from "../model/project";
import { setAppearance, useAppearance } from "../state/appearance";
import { chaptersIn, setPageRange, usePageRange } from "../state/pageRange";
import { useStudio } from "../state/studio";
import { Toggle } from "./controls";
import { Dialog } from "./Dialog";

/** Tools > Page View. The chapters always follow one another down the page; continuous, they are all open for writing at once, and only some need show. */
export function PageViewDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const { continuous } = useAppearance();
  const range = usePageRange();
  const { project } = studio;
  if (!project) return null;
  const order = manuscriptOrder(project);
  const shown = chaptersIn(order, range);
  const some = shown.length < order.length;
  const title = (id: string) => project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled chapter");
  const show = (from: string, to: string) => {
    const next = from === order[0] && to === order[order.length - 1] ? null : { from, to };
    const part = chaptersIn(order, next);
    if (!part.includes(studio.activeChapterId ?? "")) studio.selectChapter(part[0], { scroll: true });
    setPageRange(next);
  };
  const acts = project.acts.filter((act) => act.chapterIds.length);
  return (
    <Dialog title={t("Page View")} className="page-view" onClose={onClose}>
      <Toggle
        checked={continuous}
        onChange={(on) => setAppearance({ continuous: on })}
        label={t("Write across chapters")}
        hint={t("The arrow keys carry on into the next chapter, and you can choose which chapters show.")}
      />
      {continuous && order.length > 1 && (
        <>
          {acts.length > 1 && (
            <select
              aria-label={t("Show")}
              value={some ? (acts.find((act) => act.chapterIds.join() === shown.join())?.id ?? "some") : "all"}
              onChange={(event) => {
                const act = acts.find((item) => item.id === event.target.value);
                if (act) show(act.chapterIds[0], act.chapterIds[act.chapterIds.length - 1]);
                else if (event.target.value === "all") show(order[0], order[order.length - 1]);
              }}
            >
              <option value="all">{t("The whole book")}</option>
              {acts.map((act) => (
                <option key={act.id} value={act.id}>
                  {act.title || t("Untitled act")}
                </option>
              ))}
              <option value="some" disabled>
                {t("Chosen chapters")}
              </option>
            </select>
          )}
          <label>
            <span>{t("From")}</span>
            <select value={shown[0]} onChange={(event) => show(event.target.value, order.indexOf(event.target.value) > order.indexOf(shown[shown.length - 1]) ? event.target.value : shown[shown.length - 1])}>
              {order.map((id) => (
                <option key={id} value={id}>
                  {title(id)}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t("To")}</span>
            <select value={shown[shown.length - 1]} onChange={(event) => show(order.indexOf(event.target.value) < order.indexOf(shown[0]) ? event.target.value : shown[0], event.target.value)}>
              {order.map((id) => (
                <option key={id} value={id}>
                  {title(id)}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
    </Dialog>
  );
}
