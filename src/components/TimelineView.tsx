import { useRef, useState, type CSSProperties, type DragEvent } from "react";
import { useDragScroll } from "./dragScroll";
import { placeAt, useDragSlide } from "./dragSlide";
import { manuscriptOrder, placeInReading } from "../model/project";
import { addEvent, chapterLines, chapterPlaces, placeInStory, plotting, removeEvent, resetStoryOrder, setLabel, setWhen, storyOrder, updateEvent, type Plotline } from "../model/plotting";
import { setScene } from "../model/scenes";
import type { Beat, Project } from "../model/types";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CalendarIcon, ChevronUpIcon, CloseIcon, PlusIcon } from "./Icons";
import { CalendarDialog } from "./CalendarDialog";
import { TimeLabelPick } from "./TimeLabelPick";
import { WhenInput } from "./WhenInput";

const ORDER_KEY = "novel-surgeon.timelineOrder";
const LANES_KEY = "novel-surgeon.timelineLanes";
const LAYOUT_KEY = "novel-surgeon.timelineLayout";

function remembered(key: string, on: string): boolean {
  try {
    return localStorage.getItem(key) === on;
  } catch {
    return false;
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage refused: the choice still holds until the app closes.
  }
  keepSettings();
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${["th", "st", "nd", "rd"][n % 10] ?? "th"}`;
}

/** The items with one of them put at a place, counted without it. */
export function moved(items: string[], id: string, place: number): string[] {
  const next = items.filter((item) => item !== id);
  next.splice(place, 0, id);
  return next;
}

/** Where no plotline is set: a lane of its own at the foot. */
const OTHER: Plotline = { id: "", name: "No plotline", hex: "#8a8178" };

/**
 * Idea Garden > Timeline: the chapters in the order things happen in the story,
 * beside the order they are read, with backstory events between them and a lane
 * for each plotline from the Plot Grid.
 */
export function TimelineView() {
  const studio = useStudio();
  const [reading, setReading] = useState(() => remembered(ORDER_KEY, "reading"));
  const [byLine, setByLine] = useState(() => remembered(LANES_KEY, "lines"));
  const [down, setDown] = useState(() => remembered(LAYOUT_KEY, "down"));
  const scroller = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<number>(grid, (id, column) => move(id, column));
  useDragScroll(scroller, !!slide.drag, { axis: down ? "y" : "x" });
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [calendar, setCalendar] = useState(false);
  const project = studio.project;
  if (!project) return null;
  const { lines, when, events, labels = {} } = plotting(project);
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const places = chapterPlaces(project);
  const story = storyOrder(project);
  const items = reading ? manuscriptOrder(project) : story;
  // Only worth offering when it would change something.
  const usual = storyOrder(resetStoryOrder(project));
  const reordered = story.some((id, index) => id !== usual[index]);
  /** The order on the page, with a dragged card already where it would land. */
  const placed = slide.drag ? moved(items, slide.drag.id, slide.drag.spot) : items;
  const lanes = byLine && lines.length ? [...lines, OTHER] : [null];
  const change = (recipe: (current: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });

  const linesOf = (id: string): string[] => {
    const event = eventsById.get(id);
    if (event) return [event.lineId ?? ""];
    const ids = chapterLines(project, id).map((line) => line.id);
    return ids.length ? ids : [""];
  };
  // In story order a card moves in time; in reading order it moves in the manuscript itself.
  const move = (id: string, to: number) =>
    reading ? change((current) => placeInReading(current, id, to), "the chapter order") : change((current) => placeInStory(current, id, to), "the story order");
  const newEvent = (before?: string) => {
    let id = "";
    change((current) => {
      const added = addEvent(current, { title: "" }, before);
      id = added.id;
      return added.project;
    }, "an event");
    if (reading) {
      setReading(false);
      remember(ORDER_KEY, "story");
    }
    focusSoon(`[data-event-title="${id}"]`, { scroll: true });
  };
  // A chapter's labelled scenes are always on its card; the rest are there to be labelled when asked for.
  const scenes = (id: string, beats: Beat[]) => {
    if (!beats.length) return null;
    const open = opened.has(id);
    const shown = open ? beats : beats.filter((beat) => beat.scene?.label);
    const rest = beats.length - beats.filter((beat) => beat.scene?.label).length;
    return (
      <div className="story-scenes">
        {shown.map((beat) => (
          <div key={beat.id} className="story-scene">
            <span title={beat.text}>{beat.text.trim() || "Untitled scene"}</span>
            <TimeLabelPick project={project} value={beat.scene?.label} of={beat.text.trim() || "this scene"} onChange={(next) => change((current) => setScene(current, id, beat.id, { label: next }), "the scene’s time label")} />
          </div>
        ))}
        {(rest > 0 || open) && (
          <button
            type="button"
            className="story-scenes-more"
            aria-expanded={open}
            onClick={() => {
              const next = new Set(opened);
              if (!next.delete(id)) next.add(id);
              setOpened(next);
            }}
          >
            {open ? "Hide scenes" : shown.length ? `${rest} more` : `${rest} ${rest === 1 ? "scene" : "scenes"}`}
          </button>
        )}
      </div>
    );
  };

  // Where a cell sits: `step` along time (0 is the plotline names) and `lane` across it (0 is the time line itself).
  const at = (step: number, lane: number): CSSProperties => (down ? { gridRow: step + 1, gridColumn: lane + 1 } : { gridColumn: step + 1, gridRow: lane + 1 });
  const card = (id: string, column: number) => {
    const event = eventsById.get(id);
    const drag = {
          "data-slide": "",
          draggable: true,
          onDragStart: (dragEvent: DragEvent<HTMLElement>) => {
            dragEvent.dataTransfer.setData("text/plain", "");
            slide.start(dragEvent, id, items.indexOf(id));
          },
          onDragEnd: slide.cancel,
        };
    const where = reading ? "in the book" : "in the story";
    const arrows = (
      <span className="story-arrows">
        <button type="button" className="ghost icon-button" disabled={column === 0} aria-label={`Earlier ${where}`} title={`Earlier ${where}`} onClick={() => move(id, column - 1)}>
          {down ? <ChevronUpIcon size={14} /> : <ChevronLeftIcon size={14} />}
        </button>
        <button type="button" className="ghost icon-button" disabled={column === items.length - 1} aria-label={`Later ${where}`} title={`Later ${where}`} onClick={() => move(id, column + 1)}>
          {down ? <ChevronDownIcon size={14} /> : <ChevronRightIcon size={14} />}
        </button>
      </span>
    );
    if (event) {
      const line = lines.find((item) => item.id === event.lineId);
      return (
        <div className={slide.drag?.id === id ? "story-card story-event dragging" : "story-card story-event"} style={{ "--plot": line?.hex ?? OTHER.hex } as CSSProperties} {...drag}>
          <div className="story-card-top">
            <span className="story-badge">Event</span>
            {arrows}
            <button type="button" className="ghost icon-button" aria-label="Remove event" title="Remove event" onClick={() => change((current) => removeEvent(current, id), "an event")}>
              <CloseIcon size={14} />
            </button>
          </div>
          <textarea
            className="story-title-input"
            data-event-title={id}
            value={event.title}
            rows={1}
            placeholder="What happens"
            aria-label="What happens"
            onChange={(input) => change((current) => updateEvent(current, id, { title: input.target.value }), "the event", `event-title:${id}`)}
          />
          <WhenInput
            calendar={project.calendar}
            className="story-when"
            value={event.when ?? ""}
            placeholder="When"
            aria-label="When it happens"
            onChange={(when) => change((current) => updateEvent(current, id, { when: when || undefined }), "when the event happens", `event-when:${id}`)}
          />
          {lines.length > 0 && (
            <select
              className="story-line-select"
              value={event.lineId ?? ""}
              aria-label="Plotline"
              onChange={(input) => change((current) => updateEvent(current, id, { lineId: input.target.value || undefined }), "the event's plotline")}
            >
              <option value="">No plotline</option>
              {lines.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name || "Untitled"}
                </option>
              ))}
            </select>
          )}
        </div>
      );
    }
    const chapter = chapters.get(id);
    if (!chapter) return null;
    const place = places.get(id)!;
    const shifted = place.read !== place.happens;
    const tint = chapterLines(project, id)[0]?.hex;
    const label = labels[id];
    return (
      <div className={["story-card", shifted ? "shifted" : "", slide.drag?.id === id ? "dragging" : ""].filter(Boolean).join(" ")} style={tint ? ({ "--plot": tint } as CSSProperties) : undefined} {...drag}>
        <div className="story-card-top">
          <span className="story-badge" title={`Chapter ${place.read} in reading order`}>
            Ch {place.read}
          </span>
          {shifted && (
            <span className="story-shift" title={`Read ${ordinal(place.read)}, happens ${ordinal(place.happens)} of the chapters`}>
              {place.happens < place.read ? "Happens earlier" : "Happens later"}
            </span>
          )}
          {arrows}
        </div>
        <button type="button" className="story-title" onClick={() => studio.selectChapter(id, { scroll: true })} title={chapter.synopsis || "Open in Write"}>
          {chapter.title || "Untitled"}
        </button>
        <WhenInput
          calendar={project.calendar}
          className="story-when"
          value={when[id] ?? ""}
          placeholder="When"
          aria-label={`When ${chapter.title || "this chapter"} happens`}
          onChange={(when) => change((current) => setWhen(current, id, when), "when the chapter happens", `when:${id}`)}
        />
        <TimeLabelPick project={project} value={label} of={chapter.title || "this chapter"} onChange={(next) => change((current) => setLabel(current, id, next), "the time label")} />
        {scenes(id, chapter.beats)}
      </div>
    );
  };

  return (
    <div className="timeline-page">
      {calendar && <CalendarDialog project={project} onClose={() => setCalendar(false)} />}
      <div className="outline-top">
        <div className="outline-tools">
          <div className="segmented" role="group" aria-label="Order">
            <button
              type="button"
              className={reading ? "" : "on"}
              aria-pressed={!reading}
              title="In the order things happen in the story"
              onClick={() => {
                setReading(false);
                remember(ORDER_KEY, "story");
              }}
            >
              Story order
            </button>
            <button
              type="button"
              className={reading ? "on" : ""}
              aria-pressed={reading}
              title="In the order the chapters are read"
              onClick={() => {
                setReading(true);
                remember(ORDER_KEY, "reading");
              }}
            >
              Reading order
            </button>
          </div>
          <div className="segmented" role="group" aria-label="Lanes">
            <button
              type="button"
              className={byLine && lines.length ? "" : "on"}
              aria-pressed={!(byLine && lines.length)}
              onClick={() => {
                setByLine(false);
                remember(LANES_KEY, "one");
              }}
            >
              One line
            </button>
            <button
              type="button"
              className={byLine && lines.length ? "on" : ""}
              aria-pressed={byLine && !!lines.length}
              disabled={!lines.length}
              title={lines.length ? "A lane for each plotline, from the Plot Grid" : "Add plotlines in the Plot Grid first"}
              onClick={() => {
                setByLine(true);
                remember(LANES_KEY, "lines");
              }}
            >
              By plotline
            </button>
          </div>
          <div className="segmented" role="group" aria-label="Which way time runs">
            <button
              type="button"
              className={down ? "" : "on"}
              aria-pressed={!down}
              title="Time runs left to right"
              onClick={() => {
                setDown(false);
                remember(LAYOUT_KEY, "across");
              }}
            >
              Horizontal
            </button>
            <button
              type="button"
              className={down ? "on" : ""}
              aria-pressed={down}
              title="Time runs top to bottom"
              onClick={() => {
                setDown(true);
                remember(LAYOUT_KEY, "down");
              }}
            >
              Vertical
            </button>
          </div>
          <button type="button" onClick={() => newEvent()} title="A story event without a chapter, such as backstory">
            <PlusIcon size={15} /> Add event
          </button>
          <button type="button" title="The story’s own months, weeks and eras" onClick={() => setCalendar(true)}>
            <CalendarIcon size={15} /> Calendar
          </button>
          {!reading && reordered && (
            <button type="button" onClick={() => change(resetStoryOrder, "the story order")} title="Put chapters back in reading order. Events go to the start.">
              Back to reading order
            </button>
          )}
          {reading && <span>Moving a card moves the chapter in the book</span>}
        </div>
      </div>
      {!items.length ? (
        <div className="plot-empty">
          <h2>No chapters yet</h2>
          <p>No chapters yet. You can add events now.</p>
        </div>
      ) : (
        <div ref={scroller} className="timeline-scroll">
          <div ref={grid} {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, ".timeline-slot[data-step]", event, down ? "down" : "across"))} className={["timeline", lanes[0] ? "" : "one-line", down ? "down" : ""].filter(Boolean).join(" ")} style={{ "--story-columns": items.length, "--story-lanes": lanes.length } as CSSProperties}>
            <div className="timeline-corner" style={at(0, 0)} />
            {items.map((id, column) => (
              <div
                key={id}
                style={at(column + 1, 0)}
                className={["timeline-tick", column === 0 ? "first" : "", column === items.length - 1 ? "last" : ""].filter(Boolean).join(" ")}
              >
                <span className="timeline-dot" />
                <span className="timeline-number">{column + 1}</span>
              </div>
            ))}
            {lanes.map((lane, row) => (
              <div key={lane?.id ?? "all"} className="timeline-lane" style={lane ? ({ "--plot": lane.hex } as CSSProperties) : undefined}>
                {lane && (
                  <div className="timeline-lane-name" style={at(0, row + 1)} title={lane.name || "Untitled"}>
                    {lane.name || "Untitled"}
                  </div>
                )}
                {!lane && <div className="timeline-lane-name blank" style={at(0, row + 1)} />}
                {items.map((id, column) => (
                  <div
                    key={id}
                    style={at(placed.indexOf(id) + 1, row + 1)}
                    className="timeline-slot"
                    data-step={row === 0 && slide.drag?.id !== id ? "" : undefined}
                  >
                    {(!lane || linesOf(id).includes(lane.id)) && card(id, column)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
