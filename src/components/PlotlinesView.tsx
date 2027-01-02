import { t } from "../i18n";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import { addLine, cellKey, isMoment, lineStops, linesFromTags, onLine, plotting, removeLine, setCell, setMoment, setStop, updateLine, type Plotline } from "../model/plotting";
import { manuscriptOrder } from "../model/project";
import type { Project } from "../model/types";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { CloseIcon, PlusIcon } from "./Icons";

type Mode = "map" | "list";
/** Which way the lines run: left to right, or down the page. */
type Layout = "across" | "down";
const MODE_KEY = "novel-surgeon.plotlinesMode";
const LAYOUT_KEY = "novel-surgeon.plotlinesLayout";
const HIDDEN_KEY = "novel-surgeon.plotlinesHidden";
const NOTES_KEY = "novel-surgeon.plotlinesNotes";

function read<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(key);
    return saved === null ? fallback : (JSON.parse(saved) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage refused: the choice lasts until the app closes.
  }
  keepSettings();
}

/** Picked on the map: one chapter on one plotline. */
type Picked = { chapterId: string; lineId: string };

/**
 * Idea Garden > Plotlines: every plotline as a line on a subway map, running
 * across the chapters in reading order, with a stop at each chapter it passes
 * through. Chapters on several lines join them, so it shows where threads
 * meet, run side by side, and go quiet. The plotlines are the Plot Grid's.
 */
export function PlotlinesView() {
  const studio = useStudio();
  const [mode, setModeState] = useState<Mode>(() => (read<string>(MODE_KEY, "map") === "list" ? "list" : "map"));
  const [layout, setLayoutState] = useState<Layout>(() => (read<string>(LAYOUT_KEY, "across") === "down" ? "down" : "across"));
  const [hidden, setHiddenState] = useState<string[]>(() => read<string[]>(HIDDEN_KEY, []));
  const [notes, setNotesState] = useState<boolean>(() => read<boolean>(NOTES_KEY, true) !== false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const project = studio.project;
  const remove = () => {
    if (!project || !selected.length) return;
    const lineIds = selected.flatMap((item) => (item.startsWith("line:") ? [item.slice(5)] : []));
    const stops = selected.flatMap((item) => (item.startsWith("stop:") ? [item.slice(5).split("|")] : [])).filter(([, lineId]) => !lineIds.includes(lineId));
    studio.changeProject(
      (draft) => {
        let next = draft;
        for (const [chapterId, lineId] of stops) next = setStop(next, chapterId, lineId, false);
        for (const lineId of lineIds) next = removeLine(next, lineId);
        return next;
      },
      { label: t("deleting from the plotlines") },
    );
    const parts = [lineIds.length ? `${lineIds.length} ${lineIds.length === 1 ? "plotline" : "plotlines"}` : "", stops.length ? `${stops.length} ${stops.length === 1 ? "stop" : "stops"}` : ""].filter(Boolean);
    studio.notify(t("Deleted {parts}", { parts: parts.join(" and ") }), { action: { label: t("Undo"), run: studio.undo } });
    setSelected([]);
    setPicked(null);
  };
  // Delete or Backspace deletes what is selected; Escape lets go of it.
  useEffect(() => {
    if (!selected.length) return;
    const onKey = (event: KeyboardEvent) => {
      const typing = event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable=true]");
      if (typing) return;
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        remove();
      } else if (event.key === "Escape") setSelected([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  if (!project) return null;
  const current = plotting(project);
  const reading = manuscriptOrder(project);
  const change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  const setMode = (next: Mode) => {
    setModeState(next);
    write(MODE_KEY, next);
  };
  const setLayout = (next: Layout) => {
    setLayoutState(next);
    write(LAYOUT_KEY, next);
  };
  const setHidden = (next: string[]) => {
    setHiddenState(next);
    write(HIDDEN_KEY, next);
  };
  const setNotes = (next: boolean) => {
    setNotesState(next);
    write(NOTES_KEY, next);
  };
  const toggleSelected = (key: string) => setSelected(selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key]);
  const shown = current.lines.filter((line) => !hidden.includes(line.id));
  const tagsLeft = linesFromTags(project) !== project;
  const add = () => {
    let id = "";
    change((draft) => {
      const added = addLine(draft);
      id = added.id;
      return added.project;
    }, t("a plotline"));
    if (hidden.length) setHidden(hidden.filter((item) => current.lines.some((line) => line.id === item)));
    focusSoon(`[data-plotline-name="${id}"]`, { select: true });
  };
  const pickedLine = picked && current.lines.find((line) => line.id === picked.lineId);
  const pickedChapter = picked && project.chapters.find((chapter) => chapter.id === picked.chapterId);

  return (
    <div className="plotlines-page">
      <div className="outline-top">
        <div className="outline-tools">
          <button type="button" data-tour="add-plotline" onClick={add}>
            <PlusIcon size={15} />{" "}{t("Add Plotline")}
          </button>
          <button type="button" disabled={!tagsLeft} onClick={() => change(linesFromTags, t("plotlines from tags"))} title={tagsLeft ? t("A plotline for each chapter tag") : t("Every tag already has a plotline")}>
            {t("One for Each Tag")}
          </button>
          {mode === "map" && current.lines.length > 0 && (
            <div className="popover-wrap">
              <button type="button" className={hidden.length ? "on" : undefined} aria-haspopup="menu" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
                {hidden.length ? t("{hidden} hidden", { hidden: hidden.length }) : t("Show or Hide")}
              </button>
              {filterOpen && (
                <div className="popover-menu plotlines-filter" role="menu" onMouseLeave={() => setFilterOpen(false)}>
                  <button type="button" role="menuitem" disabled={!hidden.length} onClick={() => setHidden([])}>
                    {t("Show All")}
                  </button>
                  {current.lines.map((line) => {
                    const off = hidden.includes(line.id);
                    return (
                      <button
                        key={line.id}
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={!off}
                        onClick={() => setHidden(off ? hidden.filter((item) => item !== line.id) : [...hidden, line.id])}
                      >
                        <span className="plotlines-swatch" style={{ background: line.hex }} />
                        {line.name.trim() || t("Untitled")}
                        {!off && <span className="menu-check">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {mode === "map" && (
            <button type="button" className={notes ? "on" : undefined} aria-pressed={notes} title={t("Show Plot Grid notes beside the stops")} onClick={() => setNotes(!notes)}>
              {t("Notes at Stops")}
            </button>
          )}
          {mode === "map" && (
            <div className="segmented" role="group" aria-label={t("Which Way the Lines Run")}>
              <button type="button" className={layout === "across" ? "on" : ""} aria-pressed={layout === "across"} title={t("Plotlines run left to right, chapters across the top")} onClick={() => setLayout("across")}>
                {t("Horizontal")}
              </button>
              <button type="button" className={layout === "down" ? "on" : ""} aria-pressed={layout === "down"} title={t("Plotlines run top to bottom, chapters down the side")} onClick={() => setLayout("down")}>
                {t("Vertical")}
              </button>
            </div>
          )}
          <div className="segmented" role="group" aria-label={t("View")}>
            <button type="button" data-tour="subway-map" className={mode === "map" ? "on" : ""} aria-pressed={mode === "map"} onClick={() => setMode("map")}>
              {t("Subway Map")}
            </button>
            <button type="button" className={mode === "list" ? "on" : ""} aria-pressed={mode === "list"} onClick={() => setMode("list")}>
              {t("List")}
            </button>
          </div>
          {selected.length > 0 ? (
            <span className="plotlines-selection">
              {t("{selected} selected", { selected: selected.length })}
              <button type="button" className="danger small" onClick={remove} title={t("Delete or Backspace")}>
                {t("Delete")}
              </button>
              <button type="button" className="ghost small" onClick={() => setSelected([])} title={t("Escape")}>
                {t("Cancel")}
              </button>
            </span>
          ) : (
            <span title={mode === "map" ? t("Right-click a stop or plotline to select it for deleting") : undefined}>
              {current.lines.length} {current.lines.length === 1 ? t("plotline") : t("plotlines")} · {reading.length} {reading.length === 1 ? t("chapter") : t("chapters")}
            </span>
          )}
        </div>
      </div>

      {!current.lines.length ? (
        <div className="plot-empty">
          <p>
            {t("Each plotline runs like a subway line, with a stop at every chapter that moves it. See where threads meet and where one goes quiet. Shared with the Plot Grid and the Story Bible.")}
          </p>
          <div className="plot-empty-actions">
            <button type="button" className="primary" onClick={add}>
              <PlusIcon size={15} />{" "}{t("Add Plotline")}
            </button>
            {tagsLeft && (
              <button type="button" onClick={() => change(linesFromTags, t("plotlines from tags"))}>
                {t("One for Each Tag")}
              </button>
            )}
          </div>
        </div>
      ) : !reading.length ? (
        <p className="muted bible-hint">{t("The manuscript has no chapters yet.")}</p>
      ) : mode === "map" ? (
        <>
          <SubwayMap project={project} lines={shown} layout={layout} notes={notes} picked={picked} onPick={setPicked} selected={selected} onSelect={toggleSelected} change={change} />
          {picked && pickedLine && pickedChapter && <StopCard project={project} line={pickedLine} chapterId={pickedChapter.id} onClose={() => setPicked(null)} change={change} />}
        </>
      ) : (
        <PlotlineList project={project} change={change} />
      )}
    </div>
  );
}

/** Spacing along the lines (one step a chapter) and across them (one lane a plotline), and room for the chapter names, by layout. */
const SIZES = {
  across: { step: 150, lane: 78, head: 92, labels: 170 },
  down: { step: 64, lane: 140, head: 200, labels: 52 },
};
const NODE = 9;

/**
 * The map: a lane for each plotline, a place along it for each chapter, and
 * the line drawn from its first stop to its last. Horizontal runs the lines
 * left to right under the chapter names; vertical runs them down the page
 * beside the chapter names. Everything is placed by how far along the book
 * and which lane it is, then turned to fit the layout.
 */
function SubwayMap({
  project,
  lines,
  layout,
  notes,
  picked,
  onPick,
  selected,
  onSelect,
  change,
}: {
  project: Project;
  lines: Plotline[];
  layout: Layout;
  notes: boolean;
  picked: Picked | null;
  onPick: (picked: Picked | null) => void;
  selected: string[];
  onSelect: (key: string) => void;
  change: (recipe: (draft: Project) => Project, label: string) => void;
}) {
  const studio = useStudio();
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState<Picked | null>(null);
  const current = plotting(project);
  const reading = manuscriptOrder(project);
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const acts = project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => reading.includes(id)) })).filter((act) => act.chapterIds.length);
  const index = new Map(reading.map((id, at) => [id, at]));
  const down = layout === "down";
  const size = SIZES[layout];
  // Along the book, and across the lanes; pt() turns the pair into x and y.
  const along = (at: number) => (down ? 10 : 0) + at * size.step + size.step / 2;
  const across = (lane: number) => (down ? size.head + lane * size.lane + size.lane / 2 : size.head + lane * size.lane + 16);
  const pt = (alongAt: number, acrossAt: number) => (down ? { x: acrossAt, y: alongAt } : { x: alongAt, y: acrossAt });
  const length = (down ? 20 : 30) + reading.length * size.step;
  const breadth = down ? size.head + lines.length * size.lane + 10 : size.head + lines.length * size.lane + 10;
  const width = down ? breadth : length;
  const height = down ? length : breadth;
  const stops = lines.map((line) => lineStops(project, line.id));
  const title = (id: string) => chapters.get(id)?.title.trim() || t("Untitled");
  const clip = (text: string, max = 46) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
  const segment = (a1: number, a2: number, c: number) => {
    const from = pt(a1, c);
    const to = pt(a2, c);
    return { x1: from.x, y1: from.y, x2: to.x, y2: to.y };
  };

  // Drag the background to pan, like a map.
  const press = (event: ReactPointerEvent) => {
    if (event.button !== 0 || !scroller.current || (event.target as Element).closest("[data-stop], button, input, label, .subway-chapter, .subway-line")) return;
    drag.current = { x: event.clientX, y: event.clientY, left: scroller.current.scrollLeft, top: scroller.current.scrollTop, moved: false };
  };
  const move = (event: ReactPointerEvent) => {
    const start = drag.current;
    if (!start || !scroller.current) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.abs(dx) + Math.abs(dy) < 4) return;
    start.moved = true;
    scroller.current.scrollLeft = start.left - dx;
    scroller.current.scrollTop = start.top - dy;
  };
  const release = () => {
    if (drag.current && !drag.current.moved) onPick(null);
    drag.current = null;
  };
  const selectOnRightClick = (key: string) => (event: ReactMouseEvent) => {
    event.preventDefault();
    onSelect(key);
  };

  return (
    <div className="subway" ref={scroller} onPointerDown={press} onPointerMove={move} onPointerUp={release} onPointerLeave={() => (drag.current = null)}>
      <div className={down ? "subway-inner down" : "subway-inner"}>
        <div className={down ? "subway-labels down" : "subway-labels"} style={down ? { width, height: size.labels } : { width: size.labels, height }}>
          {lines.map((line, lane) => (
            <div
              key={line.id}
              className={selected.includes(`line:${line.id}`) ? "subway-label selected" : "subway-label"}
              style={(down ? { left: across(lane) - size.lane / 2 + 6, width: size.lane - 12, top: 12 } : { top: across(lane) - 14 }) as CSSProperties & Record<string, string | number>}
              onContextMenu={selectOnRightClick(`line:${line.id}`)}
              title={t("Right-click to select the plotline for deleting")}
            >
              <span className="subway-label-inner" style={{ "--plot": line.hex } as CSSProperties}>
                <label className="plot-swatch" title={t("Color")}>
                  <input type="color" value={line.hex} onChange={(event) => change((draft) => updateLine(draft, line.id, { hex: event.target.value }), t("the plotline color"))} />
                </label>
                <input
                  data-plotline-name={line.id}
                  value={line.name}
                  placeholder={t("Untitled")}
                  aria-label={t("Plotline Name")}
                  onChange={(event) => studio.changeProject((draft) => updateLine(draft, line.id, { name: event.target.value }), { label: t("the plotline name"), coalesce: `line-name:${line.id}` })}
                />
                <span className="subway-count">{stops[lane].length}</span>
              </span>
            </div>
          ))}
        </div>
        <svg className="subway-map" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
          {/* Acts, with a dashed divider between them. */}
          {acts.map((act, at) => {
            const first = index.get(act.chapterIds[0]) ?? 0;
            const last = index.get(act.chapterIds[act.chapterIds.length - 1]) ?? first;
            const edge = along(first) - size.step / 2;
            const name = (act.title.trim() || t("Untitled Act")).toUpperCase();
            return (
              <g key={act.id}>
                {acts.length > 1 &&
                  (down ? (
                    <text className="subway-act" x={12} y={edge + 14}>
                      {name}
                    </text>
                  ) : (
                    <text className="subway-act" x={(along(first) + along(last)) / 2} y={18} textAnchor="middle">
                      {name}
                    </text>
                  ))}
                {at > 0 && (down ? <line className="subway-act-divider" x1={8} x2={width} y1={edge} y2={edge} /> : <line className="subway-act-divider" x1={edge} x2={edge} y1={8} y2={height} />)}
              </g>
            );
          })}
          {/* Chapter names: across the top, or down the side. */}
          {reading.map((id, at) => {
            const room = acts.length > 1 && !down ? 14 : 0;
            const actTop = down && acts.length > 1 && acts.some((act) => act.chapterIds[0] === id) ? 10 : 0;
            return (
              <g key={id} className="subway-chapter" onClick={() => studio.selectChapter(id, { scroll: true })}>
                <title>{t("{at}. {title}{x}\nClick to open in Write", { at: at + 1, title: title(id), x: chapters.get(id)?.synopsis ? `\n${chapters.get(id)!.synopsis}` : "" })}</title>
                {down ? (
                  <>
                    <text className="subway-chapter-number" x={14} y={along(at) + 4 + actTop} textAnchor="start">
                      {at + 1}
                    </text>
                    <text className="subway-chapter-title" x={38} y={along(at) + 4 + actTop} textAnchor="start">
                      {clip(title(id), 24)}
                    </text>
                    {current.when[id] && (
                      <text className="subway-when" x={38} y={along(at) + 19 + actTop} textAnchor="start">
                        {clip(current.when[id], 28)}
                      </text>
                    )}
                  </>
                ) : (
                  <>
                    <text className="subway-chapter-number" x={along(at)} y={30 + room} textAnchor="middle">
                      {at + 1}
                    </text>
                    <text className="subway-chapter-title" x={along(at)} y={48 + room} textAnchor="middle">
                      {clip(title(id), 22)}
                    </text>
                    {current.when[id] && (
                      <text className="subway-when" x={along(at)} y={62 + room} textAnchor="middle">
                        {clip(current.when[id], 24)}
                      </text>
                    )}
                  </>
                )}
              </g>
            );
          })}
          {/* Faint rails, where a stop could go. */}
          {lines.map((line, lane) => (
            <line key={line.id} className="subway-rail" {...segment(0, length - (down ? 10 : 30), across(lane))} style={{ "--plot": line.hex } as CSSProperties} />
          ))}
          {/* Each line, from its first stop to its last. Right-click selects the whole plotline. */}
          {lines.map((line, lane) => {
            const list = stops[lane];
            if (!list.length) return null;
            return (
              <line
                key={line.id}
                className={selected.includes(`line:${line.id}`) ? "subway-line selected" : "subway-line"}
                {...segment(along(index.get(list[0])!) - 22, along(index.get(list[list.length - 1])!) + 22, across(lane))}
                stroke={line.hex}
                onContextMenu={selectOnRightClick(`line:${line.id}`)}
              />
            );
          })}
          {/* Where a chapter is on several lines, a bar joins its stops. */}
          <defs>
            {reading.map((id) => {
              const lanes = lines.flatMap((line, lane) => (onLine(current, id, line.id) ? [lane] : []));
              if (lanes.length < 2) return null;
              const first = across(lanes[0]);
              const span = across(lanes[lanes.length - 1]) - first || 1;
              return (
                <linearGradient key={id} id={`subway-join-${id}`} x1="0" y1="0" x2={down ? "1" : "0"} y2={down ? "0" : "1"}>
                  {lanes.map((lane) => (
                    <stop key={lane} offset={`${(((across(lane) - first) / span) * 100).toFixed(1)}%`} stopColor={lines[lane].hex} />
                  ))}
                </linearGradient>
              );
            })}
          </defs>
          {reading.map((id) => {
            const lanes = lines.flatMap((line, lane) => (onLine(current, id, line.id) ? [lane] : []));
            if (lanes.length < 2) return null;
            const from = across(lanes[0]) - NODE;
            const to = across(lanes[lanes.length - 1]) + NODE;
            const mid = along(index.get(id)!);
            return down ? (
              <rect key={id} className="subway-join" x={from} y={mid - 3} width={to - from} height={6} rx={3} fill={`url(#subway-join-${id})`} />
            ) : (
              <rect key={id} className="subway-join" x={mid - 3} y={from} width={6} height={to - from} rx={3} fill={`url(#subway-join-${id})`} />
            );
          })}
          {/* Stops, and the empty places a click puts one. */}
          {lines.map((line, lane) =>
            reading.map((id, at) => {
              const on = onLine(current, id, line.id);
              const { x: cx, y: cy } = pt(along(at), across(lane));
              const isPicked = picked?.chapterId === id && picked.lineId === line.id;
              const isHover = hover?.chapterId === id && hover.lineId === line.id;
              const isSelected = on && (selected.includes(`stop:${id}|${line.id}`) || selected.includes(`line:${line.id}`));
              const note = current.cells[cellKey(id, line.id)]?.trim();
              const moment = on && isMoment(current, id, line.id);
              const label = t("{name} in {title}", { name: line.name.trim() || t("Untitled"), title: title(id) });
              const hitW = down ? size.lane - 8 : size.step - 8;
              const hitH = down ? size.step - 8 : 32;
              const nodeClass = ["subway-node", isPicked ? "picked" : "", isSelected ? "selected" : ""].filter(Boolean).join(" ");
              return (
                <g
                  key={`${line.id}|${id}`}
                  data-stop={`${line.id}|${id}`}
                  className={on ? "subway-stop" : "subway-spot"}
                  role="button"
                  tabIndex={0}
                  aria-label={on ? t("{label}: open", { label }) : t("Put {title} on {name}", { title: title(id), name: line.name.trim() || t("this plotline") })}
                  onMouseEnter={() => setHover({ chapterId: id, lineId: line.id })}
                  onMouseLeave={() => setHover(null)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    if (on) onSelect(`stop:${id}|${line.id}`);
                  }}
                  onClick={() => {
                    if (!on) change((draft) => setStop(draft, id, line.id, true), t("a stop on a plotline"));
                    onPick({ chapterId: id, lineId: line.id });
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    if (!on) change((draft) => setStop(draft, id, line.id, true), t("a stop on a plotline"));
                    onPick({ chapterId: id, lineId: line.id });
                  }}
                >
                  <title>{on ? `${label}${moment ? " (key moment)" : ""}${note ? `\n${note}` : ""}\nClick to open; right-click to select for deleting` : t("Click to put {title} on {name}", { title: title(id), name: line.name.trim() || t("this plotline") })}</title>
                  <rect x={cx - hitW / 2} y={cy - hitH / 2} width={hitW} height={hitH} fill="transparent" />
                  {on ? (
                    moment ? (
                      <polygon className={nodeClass} points={`${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}`} fill={line.hex} stroke={line.hex} />
                    ) : (
                      <circle className={nodeClass} cx={cx} cy={cy} r={isPicked || isHover ? NODE + 2 : NODE} stroke={line.hex} />
                    )
                  ) : (
                    isHover && <circle className="subway-ghost" cx={cx} cy={cy} r={NODE} stroke={line.hex} />
                  )}
                  {isSelected && <circle className="subway-selected-ring" cx={cx} cy={cy} r={NODE + 6} />}
                  {on && notes && note && (
                    <text className="subway-note" x={down ? cx + NODE + 6 : cx} y={down ? cy + 4 : cy + NODE + 16} textAnchor={down ? "start" : "middle"}>
                      {clip(note.split("\n")[0], down ? 15 : 26)}
                    </text>
                  )}
                </g>
              );
            }),
          )}
        </svg>
      </div>
    </div>
  );
}

/** One stop, picked on the map: what the plotline does there (the Plot Grid's cell), and what to do with it. */
function StopCard({ project, line, chapterId, onClose, change }: { project: Project; line: Plotline; chapterId: string; onClose: () => void; change: (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void }) {
  const studio = useStudio();
  const current = plotting(project);
  const chapter = project.chapters.find((item) => item.id === chapterId)!;
  const key = cellKey(chapterId, line.id);
  const on = onLine(current, chapterId, line.id);
  const moment = isMoment(current, chapterId, line.id);
  return (
    <aside className="subway-card" style={{ "--plot": line.hex } as CSSProperties} aria-label={t("The Picked Stop")}>
      <header>
        <span className="plotlines-swatch" style={{ background: line.hex }} />
        <strong>{line.name.trim() || t("Untitled")}</strong>
        <span className="muted">{t("in")}</span>
        <button type="button" className="link-button" title={t("Open in Write")} onClick={() => studio.selectChapter(chapterId, { scroll: true })}>
          {chapter.title.trim() || t("Untitled")}
        </button>
        <span className="spacer" />
        <button type="button" className="ghost icon-button" aria-label={t("Close")} onClick={onClose}>
          <CloseIcon size={14} />
        </button>
      </header>
      {on ? (
        <>
          <textarea
            data-stop-note={key}
            rows={3}
            value={current.cells[key] ?? ""}
            placeholder={t("What this plotline does here. Shared with the Plot Grid.")}
            onChange={(event) => change((draft) => setCell(setStop(draft, chapterId, line.id, true), chapterId, line.id, event.target.value), t("a plot grid cell"), `cell:${key}`)}
          />
          <div className="subway-card-actions">
            <label className="toggle-line small-toggle" title={t("A turning point, drawn as a diamond")}>
              <input type="checkbox" checked={moment} onChange={(event) => change((draft) => setMoment(draft, chapterId, line.id, event.target.checked), t("a key moment"))} />
              <span className="switch" aria-hidden="true" />
              <span>{t("Key Moment")}</span>
            </label>
            <span className="spacer" />
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                const said = !!current.cells[key]?.trim();
                change((draft) => setStop(draft, chapterId, line.id, false), t("a stop on a plotline"));
                if (said) studio.notify(t("Took {title} off {name}, with what the Plot Grid said for it", { title: chapter.title.trim() || t("the chapter"), name: line.name.trim() || t("the plotline") }), { action: { label: t("Undo"), run: studio.undo } });
                onClose();
              }}
            >
              {t("Take Off This Plotline")}
            </button>
          </div>
        </>
      ) : (
        <p className="muted small">{t("Not on this plotline.")}</p>
      )}
    </aside>
  );
}

/** The plotlines one under another, each with its stops in reading order and what happens at each. */
function PlotlineList({ project, change }: { project: Project; change: (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void }) {
  const studio = useStudio();
  const current = plotting(project);
  const reading = manuscriptOrder(project);
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  return (
    <div className="plotlines-list">
      {current.lines.map((line) => {
        const list = lineStops(project, line.id);
        return (
          <section key={line.id} className="plotlines-list-line" style={{ "--plot": line.hex } as CSSProperties}>
            <h3>
              <span className="plotlines-swatch" style={{ background: line.hex }} />
              <input data-plotline-name={line.id} value={line.name} placeholder={t("Untitled")} aria-label={t("Plotline Name")} onChange={(event) => change((draft) => updateLine(draft, line.id, { name: event.target.value }), t("the plotline name"), `line-name:${line.id}`)} />
              <span className="muted small">
                {list.length} {list.length === 1 ? t("chapter") : t("chapters")}
              </span>
            </h3>
            {line.note && <p className="muted small plotlines-list-about">{line.note}</p>}
            {!list.length ? (
              <p className="muted small">{t("No chapters yet. Click the map, or write in the Plot Grid.")}</p>
            ) : (
              <ol>
                {list.map((id) => (
                  <li key={id} className={isMoment(current, id, line.id) ? "moment" : undefined}>
                    <span className="plotlines-list-number">{reading.indexOf(id) + 1}</span>
                    <button type="button" className="link-button plotlines-list-title" title={t("Open in Write")} onClick={() => studio.selectChapter(id, { scroll: true })}>
                      {chapters.get(id)?.title.trim() || t("Untitled")}
                    </button>
                    <span className="plotlines-list-note">{current.cells[cellKey(id, line.id)]?.trim() || <span className="muted">{t("Nothing written yet.")}</span>}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
