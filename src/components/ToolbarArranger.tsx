import { t } from "../i18n";
import { useState, type DragEvent } from "react";
import { DEFAULT_TOOLBAR, TOOL_GROUPS, placeTool, stepTool, toolOf, type ToolGroup, type ToolId } from "../model/toolbar";
import { setAppearance, useAppearance } from "../state/appearance";
import { TOOL_FACES, toolClass } from "./EditorToolbar";

/** The formatting bar as it will be: its buttons are dragged into place, or moved with the arrow keys. */
export function ToolbarArranger() {
  const { toolbar } = useAppearance();
  const [held, setHeld] = useState<ToolId | null>(null);
  const [over, setOver] = useState<{ group: ToolGroup; at: number } | null>(null);
  const place = (id: ToolId, group: ToolGroup, at: number) => setAppearance({ toolbar: placeTool(toolbar, id, group, at) });
  const drop = () => (setHeld(null), setOver(null));
  /** The gap nearest the pointer, by the middle of each button. */
  const gapAt = (event: DragEvent<HTMLElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll("button")].map((button) => button.getBoundingClientRect());
    const at = buttons.findIndex((box) => event.clientY < box.top || (event.clientY <= box.bottom && event.clientX < box.left + box.width / 2));
    return at < 0 ? buttons.length : at;
  };
  const changed = JSON.stringify(toolbar) !== JSON.stringify(DEFAULT_TOOLBAR);
  return (
    <div className="toolbar-arranger">
      {TOOL_GROUPS.map((group) => (
        <div key={group.id} className="arranger-row">
          <span className="muted small">{group.label}</span>
          <div
            className={`arranger-tools in-${group.id}${over?.group === group.id ? " over" : ""}`}
            role="group"
            aria-label={group.label}
            onDragOver={(event) => {
              if (!held) return;
              event.preventDefault();
              const at = gapAt(event);
              if (over?.group !== group.id || over.at !== at) setOver({ group: group.id, at });
            }}
            onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(null)}
            onDrop={(event) => {
              event.preventDefault();
              if (held) place(held, group.id, gapAt(event));
              drop();
            }}
          >
            {toolbar[group.id].map((id, index) => (
              <button
                key={id}
                type="button"
                draggable
                data-tool={id}
                className={[toolClass(id), held === id ? "held" : "", over?.group === group.id && over.at === index ? "gap" : "", over?.group === group.id && over.at === index + 1 && index === toolbar[group.id].length - 1 ? "gap-after" : ""].filter(Boolean).join(" ")}
                aria-label={toolOf(id).label}
                title={toolOf(id).label}
                aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Delete"
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  event.dataTransfer.setData("text/plain", toolOf(id).label);
                  setHeld(id);
                }}
                onDragEnd={drop}
                onKeyDown={(event) => {
                  const groups = TOOL_GROUPS.map((item) => item.id);
                  const beside = groups[groups.indexOf(group.id) + (event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0)];
                  if (event.key === "ArrowLeft" || event.key === "ArrowRight") setAppearance({ toolbar: stepTool(toolbar, id, event.key === "ArrowRight" ? 1 : -1) });
                  else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && beside) place(id, beside, Math.min(index, toolbar[beside].length));
                  else if (event.key === "Delete" || event.key === "Backspace") place(id, "off", group.id === "off" ? index : toolbar.off.length);
                  else return;
                  event.preventDefault();
                  requestAnimationFrame(() => document.querySelector<HTMLElement>(`.toolbar-arranger [data-tool="${id}"]`)?.focus());
                }}
              >
                {TOOL_FACES[id]}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="arranger-foot">
        <span className="muted small">{t("Drag to rearrange, or use the arrow keys.")}</span>
        {changed && (
          <button type="button" className="ghost small" onClick={() => setAppearance({ toolbar: DEFAULT_TOOLBAR })}>
            {t("Reset")}
          </button>
        )}
      </div>
    </div>
  );
}
