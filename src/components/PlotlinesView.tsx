import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { addLine, cellKey, isMoment, lineStops, linesFromTags, onLine, plotting, setCell, setMoment, setStop, updateLine, type Plotline } from "../model/plotting";
import { manuscriptOrder } from "../model/project";
import type { Project } from "../model/types";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { CloseIcon, PlusIcon } from "./Icons";

type Mode = "map" | "list";
const MODE_KEY = "novel-surgeon.plotlinesMode";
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
  const [hidden, setHiddenState] = useState<string[]>(() => read<string[]>(HIDDEN_KEY, []));
  const [notes, setNotesState] = useState<boolean>(() => read<boolean>(NOTES_KEY, true) !== false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const project = studio.project;
  if (!project) return null;
  const current = plotting(project);
  const reading = manuscriptOrder(project);
  const change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  const setMode = (next: Mode) => {
    setModeState(next);
    write(MODE_KEY, next);
  };
  const setHidden = (next: string[]) => {
    setHiddenState(next);
    write(HIDDEN_KEY, next);
  };
  const setNotes = (next: boolean) => {
    setNotesState(next);
    write(NOTES_KEY, next);
  };
  const shown = current.lines.filter((line) => !hidden.includes(line.id));
  const tagsLeft = linesFromTags(project) !== project;
  const add = () => {
    let id = "";
    change((draft) => {
      const added = addLine(draft);
      id = added.id;
      return added.project;
    }, "a plotline");
    if (hidden.length) setHidden(hidden.filter((item) => current.lines.some((line) => line.id === item)));
    focusSoon(`[data-plotline-name="${id}"]`, { select: true });
  };
  const pickedLine = picked && current.lines.find((line) => line.id === picked.lineId);
  const pickedChapter = picked && project.chapters.find((chapter) => chapter.id === picked.chapterId);

  return (
    <div className="plotlines-page">
      <div className="outline-top">
        <div className="outline-tools">
          <button type="button" onClick={add}>
            <PlusIcon size={15} /> Add plotline
          </button>
          <button type="button" disabled={!tagsLeft} onClick={() => change(linesFromTags, "plotlines from tags")} title={tagsLeft ? "A plotline for each chapter tag, named and colored like it" : "Every tag already has a plotline"}>
            One for each tag
          </button>
          {mode === "map" && current.lines.length > 0 && (
            <div className="popover-wrap">
              <button type="button" className={hidden.length ? "on" : undefined} aria-haspopup="menu" aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
                {hidden.length ? `${hidden.length} hidden` : "Show or hide"}
              </button>
              {filterOpen && (
                <div className="popover-menu plotlines-filter" role="menu" onMouseLeave={() => setFilterOpen(false)}>
                  <button type="button" role="menuitem" disabled={!hidden.length} onClick={() => setHidden([])}>
                    Show all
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
                        {line.name.trim() || "Untitled"}
                        {!off && <span className="menu-check">✓</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
          {mode === "map" && (
            <button type="button" className={notes ? "on" : undefined} aria-pressed={notes} title="What each plotline does there, from the Plot Grid, under its stops" onClick={() => setNotes(!notes)}>
              Notes under stops
            </button>
          )}
          <div className="segmented" role="group" aria-label="View">
            <button type="button" className={mode === "map" ? "on" : ""} aria-pressed={mode === "map"} onClick={() => setMode("map")}>
              Subway map
            </button>
            <button type="button" className={mode === "list" ? "on" : ""} aria-pressed={mode === "list"} onClick={() => setMode("list")}>
              List
            </button>
          </div>
          <span>
            {current.lines.length} {current.lines.length === 1 ? "plotline" : "plotlines"} · {reading.length} {reading.length === 1 ? "chapter" : "chapters"}
          </span>
        </div>
      </div>

      {!current.lines.length ? (
        <div className="plot-empty">
          <p>
            A plotline is a thread through the book: the mystery, the romance, a character’s arc. Here each one runs like a subway line across the chapters, with a stop wherever a chapter takes it further, so you can see where
            threads meet and where one goes quiet. They are the same plotlines as the Plot Grid and the Story Bible’s subplots.
          </p>
          <div className="plot-empty-actions">
            <button type="button" className="primary" onClick={add}>
              <PlusIcon size={15} /> Add plotline
            </button>
            {tagsLeft && (
              <button type="button" onClick={() => change(linesFromTags, "plotlines from tags")}>
                One for each tag
              </button>
            )}
          </div>
        </div>
      ) : !reading.length ? (
        <p className="muted bible-hint">The manuscript has no chapters yet.</p>
      ) : mode === "map" ? (
        <>
          <SubwayMap project={project} lines={shown} notes={notes} picked={picked} onPick={setPicked} change={change} />
          {picked && pickedLine && pickedChapter && <StopCard project={project} line={pickedLine} chapterId={pickedChapter.id} onClose={() => setPicked(null)} change={change} />}
        </>
      ) : (
        <PlotlineList project={project} change={change} />
      )}
    </div>
  );
}

const COLUMN = 150;
const LABELS = 170;
const LANE = 78;
const TOP = 92;
const NODE = 9;

/** The map: a lane for each plotline, a column for each chapter, and the line drawn from its first stop to its last. */
function SubwayMap({
  project,
  lines,
  notes,
  picked,
  onPick,
  change,
}: {
  project: Project;
  lines: Plotline[];
  notes: boolean;
  picked: Picked | null;
  onPick: (picked: Picked | null) => void;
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
  const column = new Map(reading.map((id, index) => [id, index]));
  const x = (index: number) => index * COLUMN + COLUMN / 2;
  const y = (lane: number) => TOP + lane * LANE + 16;
  const width = reading.length * COLUMN + 30;
  const height = TOP + lines.length * LANE + 10;
  const stops = lines.map((line) => lineStops(project, line.id));
  const title = (id: string) => chapters.get(id)?.title.trim() || "Untitled";
  const clip = (text: string, max = 46) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

  // Drag the background to pan, like a map.
  const down = (event: ReactPointerEvent) => {
    if (event.button !== 0 || !scroller.current || (event.target as Element).closest("[data-stop], button, input, label, .subway-chapter")) return;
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
  const up = () => {
    if (drag.current && !drag.current.moved) onPick(null);
    drag.current = null;
  };

  return (
    <div className="subway" ref={scroller} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={() => (drag.current = null)}>
      <div className="subway-inner">
      <div className="subway-labels" style={{ height, width: LABELS }}>
        {lines.map((line, lane) => (
          <div key={line.id} className="subway-label" style={{ top: y(lane) - 14, "--plot": line.hex } as CSSProperties}>
            <label className="plot-swatch" title="Color">
              <input type="color" value={line.hex} onChange={(event) => change((draft) => updateLine(draft, line.id, { hex: event.target.value }), "the plotline color")} />
            </label>
            <input
              data-plotline-name={line.id}
              value={line.name}
              placeholder="Untitled"
              aria-label="Plotline name"
              onChange={(event) => studio.changeProject((draft) => updateLine(draft, line.id, { name: event.target.value }), { label: "the plotline name", coalesce: `line-name:${line.id}` })}
            />
            <span className="subway-count">{stops[lane].length}</span>
          </div>
        ))}
      </div>
      <svg className="subway-map" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {/* Acts above, with a dashed divider between them. */}
        {acts.map((act, index) => {
          const first = column.get(act.chapterIds[0]) ?? 0;
          const last = column.get(act.chapterIds[act.chapterIds.length - 1]) ?? first;
          return (
            <g key={act.id}>
              {acts.length > 1 && (
                <text className="subway-act" x={(x(first) + x(last)) / 2} y={18} textAnchor="middle">
                  {(act.title.trim() || "Untitled act").toUpperCase()}
                </text>
              )}
              {index > 0 && <line className="subway-act-divider" x1={first * COLUMN} x2={first * COLUMN} y1={8} y2={height} />}
            </g>
          );
        })}
        {/* Chapter heads. */}
        {reading.map((id, index) => (
          <g key={id} className="subway-chapter" onClick={() => studio.selectChapter(id, { scroll: true })}>
            <title>{`${index + 1}. ${title(id)}${chapters.get(id)?.synopsis ? `\n${chapters.get(id)!.synopsis}` : ""}\nClick to open in Write`}</title>
            <text className="subway-chapter-number" x={x(index)} y={acts.length > 1 ? 44 : 30} textAnchor="middle">
              {index + 1}
            </text>
            <text className="subway-chapter-title" x={x(index)} y={acts.length > 1 ? 62 : 48} textAnchor="middle">
              {clip(title(id), 22)}
            </text>
            {current.when[id] && (
              <text className="subway-when" x={x(index)} y={acts.length > 1 ? 76 : 62} textAnchor="middle">
                {clip(current.when[id], 24)}
              </text>
            )}
          </g>
        ))}
        {/* Faint rails, where a stop could go. */}
        {lines.map((line, lane) => (
          <line key={line.id} className="subway-rail" x1={0} x2={width - 30} y1={y(lane)} y2={y(lane)} style={{ "--plot": line.hex } as CSSProperties} />
        ))}
        {/* Each line, from its first stop to its last. */}
        {lines.map((line, lane) => {
          const list = stops[lane];
          if (!list.length) return null;
          const from = x(column.get(list[0])!) - 22;
          const to = x(column.get(list[list.length - 1])!) + 22;
          return <line key={line.id} className="subway-line" x1={from} x2={to} y1={y(lane)} y2={y(lane)} stroke={line.hex} />;
        })}
        {/* Where a chapter is on several lines, a bar joins its stops. */}
        <defs>
          {reading.map((id) => {
            const lanes = lines.flatMap((line, lane) => (onLine(current, id, line.id) ? [lane] : []));
            if (lanes.length < 2) return null;
            const top = y(lanes[0]);
            const span = y(lanes[lanes.length - 1]) - top || 1;
            return (
              <linearGradient key={id} id={`subway-join-${id}`} x1="0" y1="0" x2="0" y2="1">
                {lanes.map((lane) => (
                  <stop key={lane} offset={`${(((y(lane) - top) / span) * 100).toFixed(1)}%`} stopColor={lines[lane].hex} />
                ))}
              </linearGradient>
            );
          })}
        </defs>
        {reading.map((id) => {
          const lanes = lines.flatMap((line, lane) => (onLine(current, id, line.id) ? [lane] : []));
          if (lanes.length < 2) return null;
          const top = y(lanes[0]) - NODE;
          const bottom = y(lanes[lanes.length - 1]) + NODE;
          return <rect key={id} className="subway-join" x={x(column.get(id)!) - 3} y={top} width={6} height={bottom - top} rx={3} fill={`url(#subway-join-${id})`} />;
        })}
        {/* Stops, and the empty places a click puts one. */}
        {lines.map((line, lane) =>
          reading.map((id, index) => {
            const on = onLine(current, id, line.id);
            const cx = x(index);
            const cy = y(lane);
            const isPicked = picked?.chapterId === id && picked.lineId === line.id;
            const isHover = hover?.chapterId === id && hover.lineId === line.id;
            const note = current.cells[cellKey(id, line.id)]?.trim();
            const moment = on && isMoment(current, id, line.id);
            const label = `${line.name.trim() || "Untitled"} in ${title(id)}`;
            return (
              <g
                key={`${line.id}|${id}`}
                data-stop
                className={on ? "subway-stop" : "subway-spot"}
                role="button"
                tabIndex={0}
                aria-label={on ? `${label}: open` : `Put ${title(id)} on ${line.name.trim() || "this plotline"}`}
                onMouseEnter={() => setHover({ chapterId: id, lineId: line.id })}
                onMouseLeave={() => setHover(null)}
                onClick={() => {
                  if (!on) change((draft) => setStop(draft, id, line.id, true), "a stop on a plotline");
                  onPick({ chapterId: id, lineId: line.id });
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter" && event.key !== " ") return;
                  event.preventDefault();
                  if (!on) change((draft) => setStop(draft, id, line.id, true), "a stop on a plotline");
                  onPick({ chapterId: id, lineId: line.id });
                }}
              >
                <title>{on ? `${label}${moment ? " (key moment)" : ""}${note ? `\n${note}` : ""}\nClick to open` : `Click to put ${title(id)} on ${line.name.trim() || "this plotline"}`}</title>
                <rect x={cx - COLUMN / 2 + 4} y={cy - 16} width={COLUMN - 8} height={32} fill="transparent" />
                {on ? (
                  moment ? (
                    <polygon className={isPicked ? "subway-node picked" : "subway-node"} points={`${cx},${cy - 12} ${cx + 12},${cy} ${cx},${cy + 12} ${cx - 12},${cy}`} fill={line.hex} stroke={line.hex} />
                  ) : (
                    <circle className={isPicked ? "subway-node picked" : "subway-node"} cx={cx} cy={cy} r={isPicked || isHover ? NODE + 2 : NODE} stroke={line.hex} />
                  )
                ) : (
                  isHover && <circle className="subway-ghost" cx={cx} cy={cy} r={NODE} stroke={line.hex} />
                )}
                {on && notes && note && (
                  <text className="subway-note" x={cx} y={cy + NODE + 16} textAnchor="middle">
                    {clip(note.split("\n")[0], 26)}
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
    <aside className="subway-card" style={{ "--plot": line.hex } as CSSProperties} aria-label="The picked stop">
      <header>
        <span className="plotlines-swatch" style={{ background: line.hex }} />
        <strong>{line.name.trim() || "Untitled"}</strong>
        <span className="muted">in</span>
        <button type="button" className="link-button" title="Open in Write" onClick={() => studio.selectChapter(chapterId, { scroll: true })}>
          {chapter.title.trim() || "Untitled"}
        </button>
        <span className="spacer" />
        <button type="button" className="ghost icon-button" aria-label="Close" onClick={onClose}>
          <CloseIcon size={14} />
        </button>
      </header>
      {on ? (
        <>
          <textarea
            data-stop-note={key}
            rows={3}
            value={current.cells[key] ?? ""}
            placeholder="What this plotline does here. It is the Plot Grid’s cell for this chapter."
            onChange={(event) => change((draft) => setCell(setStop(draft, chapterId, line.id, true), chapterId, line.id, event.target.value), "a plot grid cell", `cell:${key}`)}
          />
          <div className="subway-card-actions">
            <label className="toggle-line small-toggle" title="Drawn as a diamond: a turning point for this plotline">
              <input type="checkbox" checked={moment} onChange={(event) => change((draft) => setMoment(draft, chapterId, line.id, event.target.checked), "a key moment")} />
              <span className="switch" aria-hidden="true" />
              <span>Key moment</span>
            </label>
            <span className="spacer" />
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                const said = !!current.cells[key]?.trim();
                change((draft) => setStop(draft, chapterId, line.id, false), "a stop on a plotline");
                if (said) studio.notify(`Took ${chapter.title.trim() || "the chapter"} off ${line.name.trim() || "the plotline"}, with what the Plot Grid said for it`, { action: { label: "Undo", run: studio.undo } });
                onClose();
              }}
            >
              Take off this plotline
            </button>
          </div>
        </>
      ) : (
        <p className="muted small">Not on this plotline.</p>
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
              <input data-plotline-name={line.id} value={line.name} placeholder="Untitled" aria-label="Plotline name" onChange={(event) => change((draft) => updateLine(draft, line.id, { name: event.target.value }), "the plotline name", `line-name:${line.id}`)} />
              <span className="muted small">
                {list.length} {list.length === 1 ? "chapter" : "chapters"}
              </span>
            </h3>
            {line.note && <p className="muted small plotlines-list-about">{line.note}</p>}
            {!list.length ? (
              <p className="muted small">No chapters on it yet. Click a place on the subway map, or write in its Plot Grid column.</p>
            ) : (
              <ol>
                {list.map((id) => (
                  <li key={id} className={isMoment(current, id, line.id) ? "moment" : undefined}>
                    <span className="plotlines-list-number">{reading.indexOf(id) + 1}</span>
                    <button type="button" className="link-button plotlines-list-title" title="Open in Write" onClick={() => studio.selectChapter(id, { scroll: true })}>
                      {chapters.get(id)?.title.trim() || "Untitled"}
                    </button>
                    <span className="plotlines-list-note">{current.cells[cellKey(id, line.id)]?.trim() || <span className="muted">Nothing written yet.</span>}</span>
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
