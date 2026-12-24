import { useRef, useState } from "react";
import { manuscriptOrder } from "../model/project";
import { setAppearance, useAppearance } from "../state/appearance";
import { chaptersIn, setPageRange, usePageRange } from "../state/pageRange";
import { useStudio } from "../state/studio";
import { Toggle } from "./controls";
import { ChevronDownIcon } from "./Icons";
import { useDismiss } from "./useDismiss";

/** How the manuscript is laid out: chapter by chapter, or all of it (or a part) as one long page. */
export function PageMenu() {
  const studio = useStudio();
  const { continuous } = useAppearance();
  const range = usePageRange();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), wrap);
  const { project } = studio;
  if (!project) return null;
  const order = manuscriptOrder(project);
  const shown = chaptersIn(order, range);
  const some = shown.length < order.length;
  const title = (id: string) => project.chapters.find((chapter) => chapter.id === id)?.title || "Untitled chapter";
  const show = (from: string, to: string) => {
    const next = from === order[0] && to === order[order.length - 1] ? null : { from, to };
    const part = chaptersIn(order, next);
    if (!part.includes(studio.activeChapterId ?? "")) studio.selectChapter(part[0], { scroll: true });
    setPageRange(next);
  };
  const acts = project.acts.filter((act) => act.chapterIds.length);
  return (
    <div className="popover-wrap" ref={wrap}>
      <button type="button" className={continuous ? "ghost notes-toggle on" : "ghost"} aria-expanded={open} title="Write chapter by chapter, or in one continuous page" onClick={() => setOpen(!open)}>
        {!continuous ? "By chapter" : some ? `${shown.length} of ${order.length} chapters` : "Whole book"} <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="popover-menu right page-menu" role="dialog" aria-label="How the page is laid out">
          <Toggle checked={continuous} onChange={(on) => setAppearance({ continuous: on })} label="Continuous page" hint="Every chapter open at once. The arrow keys go from one into the next." />
          {continuous && order.length > 1 && (
            <>
              {acts.length > 1 && (
                <select
                  aria-label="Show"
                  value={some ? (acts.find((act) => act.chapterIds.join() === shown.join())?.id ?? "some") : "all"}
                  onChange={(event) => {
                    const act = acts.find((item) => item.id === event.target.value);
                    if (act) show(act.chapterIds[0], act.chapterIds[act.chapterIds.length - 1]);
                    else if (event.target.value === "all") show(order[0], order[order.length - 1]);
                  }}
                >
                  <option value="all">The whole book</option>
                  {acts.map((act) => (
                    <option key={act.id} value={act.id}>
                      {act.title || "Untitled act"}
                    </option>
                  ))}
                  <option value="some" disabled>
                    Chosen chapters
                  </option>
                </select>
              )}
              <label>
                <span>From</span>
                <select value={shown[0]} onChange={(event) => show(event.target.value, order.indexOf(event.target.value) > order.indexOf(shown[shown.length - 1]) ? event.target.value : shown[shown.length - 1])}>
                  {order.map((id) => (
                    <option key={id} value={id}>
                      {title(id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>To</span>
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
        </div>
      )}
    </div>
  );
}
