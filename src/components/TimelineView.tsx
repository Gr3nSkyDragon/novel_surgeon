import { useState, type CSSProperties, type DragEvent } from "react";
import { manuscriptOrder } from "../model/project";
import { addEvent, chapterLines, chapterPlaces, placeInStory, plotting, removeEvent, resetStoryOrder, setWhen, storyOrder, updateEvent, type Plotline } from "../model/plotting";
import type { Project } from "../model/types";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, PlusIcon } from "./Icons";

const ORDER_KEY = "novel-surgeon.timelineOrder";
const LANES_KEY = "novel-surgeon.timelineLanes";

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

/** Where no plotline is set: a lane of its own at the foot. */
const OTHER: Plotline = { id: "", name: "No plotline", hex: "#8a8178" };

/**
 * Idea Garden > Timeline: the chapters in the order things happen in the story,
 * beside the order they are read, with backstory events between them and a lane
 * for each plotline from the plot grid.
 */
export function TimelineView() {
  const studio = useStudio();
  const [reading, setReading] = useState(() => remembered(ORDER_KEY, "reading"));
  const [byLine, setByLine] = useState(() => remembered(LANES_KEY, "lines"));
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const project = studio.project;
  if (!project) return null;
  const { lines, when, events } = plotting(project);
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const places = chapterPlaces(project);
  const story = storyOrder(project);
  const items = reading ? manuscriptOrder(project) : story;
  // Only worth offering when it would change something.
  const usual = storyOrder(resetStoryOrder(project));
  const reordered = story.some((id, index) => id !== usual[index]);
  const lanes = byLine && lines.length ? [...lines, OTHER] : [null];
  const change = (recipe: (current: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });

  const linesOf = (id: string): string[] => {
    const event = eventsById.get(id);
    if (event) return [event.lineId ?? ""];
    const ids = chapterLines(project, id).map((line) => line.id);
    return ids.length ? ids : [""];
  };
  const move = (id: string, to: number) => change((current) => placeInStory(current, id, to), "the story order");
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
    requestAnimationFrame(() => {
      const field = document.querySelector<HTMLTextAreaElement>(`[data-event-title="${id}"]`);
      field?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
      field?.focus();
    });
  };
  const drop = (event: DragEvent, column: number) => {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/x-story-item") || dragging;
    setDragging(null);
    setOver(null);
    if (id && !reading) move(id, column);
  };

  const card = (id: string, column: number) => {
    const event = eventsById.get(id);
    const canMove = !reading;
    const drag = canMove
      ? {
          draggable: true,
          onDragStart: (dragEvent: DragEvent) => {
            dragEvent.dataTransfer.setData("text/x-story-item", id);
            dragEvent.dataTransfer.effectAllowed = "move";
            setDragging(id);
          },
          onDragEnd: () => {
            setDragging(null);
            setOver(null);
          },
        }
      : {};
    const arrows = canMove && (
      <span className="story-arrows">
        <button type="button" className="ghost icon-button" disabled={column === 0} aria-label="Earlier in the story" title="Earlier in the story" onClick={() => move(id, column - 1)}>
          <ChevronLeftIcon size={14} />
        </button>
        <button type="button" className="ghost icon-button" disabled={column === items.length - 1} aria-label="Later in the story" title="Later in the story" onClick={() => move(id, column + 1)}>
          <ChevronRightIcon size={14} />
        </button>
      </span>
    );
    if (event) {
      const line = lines.find((item) => item.id === event.lineId);
      return (
        <div className={dragging === id ? "story-card story-event dragging" : "story-card story-event"} style={{ "--plot": line?.hex ?? OTHER.hex } as CSSProperties} {...drag}>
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
          <input
            className="story-when"
            value={event.when ?? ""}
            placeholder="When"
            aria-label="When it happens"
            onChange={(input) => change((current) => updateEvent(current, id, { when: input.target.value || undefined }), "when the event happens", `event-when:${id}`)}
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
    return (
      <div className={["story-card", shifted ? "shifted" : "", dragging === id ? "dragging" : ""].filter(Boolean).join(" ")} style={tint ? ({ "--plot": tint } as CSSProperties) : undefined} {...drag}>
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
        <input
          className="story-when"
          value={when[id] ?? ""}
          placeholder="When"
          aria-label={`When ${chapter.title || "this chapter"} happens`}
          onChange={(input) => change((current) => setWhen(current, id, input.target.value), "when the chapter happens", `when:${id}`)}
        />
      </div>
    );
  };

  return (
    <div className="timeline-page">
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
              title={lines.length ? "A lane for each plotline, from the plot grid" : "Add plotlines in the plot grid first"}
              onClick={() => {
                setByLine(true);
                remember(LANES_KEY, "lines");
              }}
            >
              By plotline
            </button>
          </div>
          <button type="button" onClick={() => newEvent()} title="Something that happens in the story without a chapter of its own, such as backstory">
            <PlusIcon size={15} /> Add event
          </button>
          {!reading && reordered && (
            <button type="button" onClick={() => change(resetStoryOrder, "the story order")} title="Put the chapters back in reading order. Events stay, at the start.">
              Back to reading order
            </button>
          )}
          <span>{reading ? (events.length ? "Events show in story order" : "As the chapters are read") : "Drag a card, or use its arrows, to move it in time"}</span>
        </div>
      </div>
      {!items.length ? (
        <div className="plot-empty">
          <h2>No chapters yet</h2>
          <p>Chapters show here once the book has some. Events can go in now.</p>
        </div>
      ) : (
        <div className="timeline-scroll">
          <div className={lanes[0] ? "timeline" : "timeline one-line"} style={{ "--story-columns": items.length } as CSSProperties}>
            <div className="timeline-corner" />
            {items.map((id, column) => (
              <div
                key={id}
                className={["timeline-tick", column === items.length - 1 ? "last" : "", over === column ? "drop" : ""].filter(Boolean).join(" ")}
                onDragOver={(event) => {
                  if (!dragging) return;
                  event.preventDefault();
                  setOver(column);
                }}
                onDrop={(event) => drop(event, column)}
              >
                <span className="timeline-dot" />
                <span className="timeline-number">{column + 1}</span>
              </div>
            ))}
            {lanes.map((lane) => (
              <div key={lane?.id ?? "all"} className="timeline-lane" style={lane ? ({ "--plot": lane.hex } as CSSProperties) : undefined}>
                {lane && (
                  <div className="timeline-lane-name" title={lane.name || "Untitled"}>
                    {lane.name || "Untitled"}
                  </div>
                )}
                {!lane && <div className="timeline-lane-name blank" />}
                {items.map((id, column) => (
                  <div
                    key={id}
                    className={over === column ? "timeline-slot drop" : "timeline-slot"}
                    onDragOver={(event) => {
                      if (!dragging) return;
                      event.preventDefault();
                      setOver(column);
                    }}
                    onDrop={(event) => drop(event, column)}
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
