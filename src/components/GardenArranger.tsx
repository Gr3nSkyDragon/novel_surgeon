import { useRef } from "react";
import { t } from "../i18n";
import { GARDEN, parseGarden, placePage, type GardenPage } from "../model/garden";
import { setAppearance, useAppearance } from "../state/appearance";
import { VIEWS } from "../state/studio";
import { Group } from "./controls";
import { placeAt, useDragSlide } from "./dragSlide";
import { VIEW_ICONS } from "./viewIcons";

/** Settings > Desk: the order of the Idea Garden's pages in the sidebar, dragged into place or moved with the arrow keys. */
export function GardenArranger() {
  const { garden } = useAppearance();
  const list = useRef<HTMLDivElement>(null);
  const place = (id: GardenPage, at: number) => setAppearance({ garden: placePage(garden, id, at) });
  const slide = useDragSlide<number>(list, (id, at) => place(id as GardenPage, at));
  const row = (id: GardenPage, index: number) => {
    const Icon = VIEW_ICONS[id];
    return (
      <button
        key={id}
        type="button"
        draggable
        data-slide
        data-page={id}
        className={`garden-row${slide.away(id)}`}
        aria-keyshortcuts="ArrowUp ArrowDown"
        onDragStart={(event) => slide.start(event, id, index)}
        onDragEnd={slide.cancel}
        onKeyDown={(event) => {
          if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
          event.preventDefault();
          place(id, index + (event.key === "ArrowDown" ? 1 : -1));
          requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-page="${id}"]`)?.focus());
        }}
      >
        <Icon size={16} /> {VIEWS.find((view) => view.id === id)!.label}
      </button>
    );
  };
  return (
    <Group title={t("Idea Garden Order")} hint={t("Drag to rearrange, or use the arrow keys.")}>
      <div ref={list} className="garden-order" {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, ".garden-row", event))}>
        {slide.fill(garden, (id) => id, slide.drag?.spot, row)}
      </div>
      {garden.join() !== GARDEN.join() && (
        <button type="button" className="ghost small align-start" onClick={() => setAppearance({ garden: parseGarden(null) })}>
          {t("Reset")}
        </button>
      )}
    </Group>
  );
}
