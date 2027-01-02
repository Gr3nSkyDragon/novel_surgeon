import { t } from "../../src/i18n";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Icon } from "./Icon";
import { setSettings, useSettings } from "./settings";
import { moved, tabOf } from "./tabs";

/** Which tabs show, and in what order. */
export function TabsSetting() {
  const { tabs, hidden, tabStyle } = useSettings();
  const [drag, setDrag] = useState<{ from: number; to: number; by: number } | null>(null);
  const start = useRef({ y: 0, row: 1 });
  const drop = () => {
    if (drag && drag.from !== drag.to) setSettings({ tabs: moved(tabs, drag.from, drag.to) });
    setDrag(null);
  };
  /** Rows between where it came from and where it is held make room. */
  const shift = (at: number) => {
    if (!drag) return 0;
    if (at === drag.from) return drag.by;
    if (at > drag.from && at <= drag.to) return -start.current.row;
    return at < drag.from && at >= drag.to ? start.current.row : 0;
  };
  return (
    <div className="tabs-setting" role="group" aria-label={t("Tabs")}>
      <h3>{t("Tabs")}</h3>
      <div className="choice" role="group" aria-label={t("Show Tabs As")}>
        <button type="button" aria-pressed={tabStyle === "icons"} onClick={() => setSettings({ tabStyle: "icons" })}>{t("Icons")}</button>
        <button type="button" aria-pressed={tabStyle === "text"} onClick={() => setSettings({ tabStyle: "text" })}>{t("Text")}</button>
      </div>
      <ul className={drag ? "dragging" : ""}>
        {tabs.map((id, at) => {
          const { name, icon } = tabOf(id);
          const on = !hidden.includes(id);
          return (
            <li key={id} className={drag?.from === at ? "held" : ""} style={{ transform: `translateY(${shift(at)}px)` }}>
              <button
                type="button"
                id={`move-${id}`}
                className="icon grip"
                aria-label={t("Move {name}", { name })}
                onPointerDown={(event) => {
                  if (event.button || drag) return;
                  event.currentTarget.setPointerCapture(event.pointerId);
                  start.current = { y: event.clientY, row: event.currentTarget.closest("li")!.offsetHeight };
                  setDrag({ from: at, to: at, by: 0 });
                }}
                onPointerMove={(event) => {
                  if (drag?.from !== at) return;
                  const { y, row } = start.current;
                  const by = Math.max(-at * row, Math.min((tabs.length - 1 - at) * row, event.clientY - y));
                  setDrag({ from: at, to: at + Math.round(by / row), by });
                }}
                onPointerUp={drop}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(event) => {
                  const to = at + (event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0);
                  if (to === at || !tabs[to]) return;
                  event.preventDefault();
                  flushSync(() => setSettings({ tabs: moved(tabs, at, to) }));
                  document.getElementById(`move-${id}`)?.focus();
                }}
              >
                <Icon name="grip" />
              </button>
              <label className="switch">
                <Icon name={icon} />
                <span>{name}</span>
                <input type="checkbox" role="switch" checked={on} disabled={on && hidden.length === tabs.length - 1} onChange={() => setSettings({ hidden: on ? [...hidden, id] : hidden.filter((item) => item !== id) })} />
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
