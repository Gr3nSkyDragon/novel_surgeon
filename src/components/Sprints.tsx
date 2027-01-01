import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { manuscriptOrder } from "../model/project";
import { DASH_CARDS, DEFAULT_LAYOUT, MAX_MINUTES, SPRINT_LENGTHS, addSprint, clock, placeCard, removeSprint, sprintPace, summarize, type DashCard, type SprintRecord } from "../model/sprints";
import { cachedWordCount } from "../model/wordcache";
import { setAppearance, useAppearance, type FloatCard } from "../state/appearance";
import {
  cancelSprint,
  clearLastSprint,
  endSprint,
  pauseSprint,
  remainingOf,
  resumeSprint,
  setDeskSprints,
  spentOf,
  sprintState,
  startSprint,
  useSprint,
  type Running,
} from "../state/sprint";
import { placeAt, useDragSlide } from "./dragSlide";
import { useStudio } from "../state/studio";
import { CloseIcon, GripIcon, TimerIcon } from "./Icons";
import { GoalsBox } from "./GoalsDash";

/** Asks the top bar to open the sprint window from anywhere. */
export const SPRINT_EVENT = "novel-surgeon:sprint";
export const openSprintWindow = () => window.dispatchEvent(new Event(SPRINT_EVENT));

/** Words in the manuscript, the same count the sidebar and Goals show. */
function useBookWords(): number {
  const studio = useStudio();
  const { project, texts } = studio;
  return useMemo(() => (project ? manuscriptOrder(project).reduce((sum, id) => sum + cachedWordCount(texts[id] ?? ""), 0) : 0), [project, texts]);
}

/** Start and end sprints, keeping finished ones with the book. */
function useSprintControls() {
  const studio = useStudio();
  const words = useBookWords();
  const latest = useRef({ studio, words });
  latest.current = { studio, words };
  return useMemo(
    () => ({
      start: (minutes: number, target: number) => {
        const { studio: desk, words: now } = latest.current;
        if (!desk.project) return;
        setDeskSprints({ minutes, target });
        startSprint(minutes, target, now, desk.store);
      },
      finish: (ended: SprintRecord["ended"]) => keep(latest.current.studio, endSprint(latest.current.words, ended)),
    }),
    [],
  );
}

function keep(studio: ReturnType<typeof useStudio>, record: SprintRecord | null): void {
  if (!record) return;
  // A sprint stopped at once, with nothing written, was a false start.
  if (record.seconds < 30 && record.words <= 0) {
    studio.notify("Sprint stopped.");
    return;
  }
  studio.changeProject((current) => addSprint(current, record), { label: "a sprint" });
  const pace = sprintPace(record.words, record.seconds);
  const reached = record.target && record.words >= record.target ? " Target reached!" : "";
  studio.notify(`Sprint done: ${record.words.toLocaleString()} words in ${clock(record.seconds * 1000)}${pace ? `, ${pace} a minute` : ""}.${reached}`, {
    action: { label: "See sprints", run: openSprintWindow },
  });
}

/** A soft two-note chime when the time is up, made on the spot: no sound file. */
function chime(): void {
  try {
    const sound = new AudioContext();
    const notes = [659.25, 880];
    notes.forEach((pitch, index) => {
      const at = sound.currentTime + index * 0.22;
      const tone = sound.createOscillator();
      const level = sound.createGain();
      tone.type = "sine";
      tone.frequency.value = pitch;
      level.gain.setValueAtTime(0.0001, at);
      level.gain.exponentialRampToValueAtTime(0.18, at + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, at + 0.9);
      tone.connect(level).connect(sound.destination);
      tone.start(at);
      tone.stop(at + 1);
    });
    window.setTimeout(() => void sound.close(), 1600);
  } catch {
    // No sound on this computer; the message still says the sprint is done.
  }
}

/** Mounted once: ends a sprint when its time is up, and stops one whose book was closed. */
export function SprintKeeper() {
  const studio = useStudio();
  const sprint = useSprint();
  const { finish } = useSprintControls();
  const { running, now } = sprint;
  useEffect(() => {
    if (running?.phase === "running" && remainingOf(running, now) <= 0) {
      chime();
      finish("time");
    }
  }, [running, now, finish]);
  useEffect(() => {
    if (running && running.book !== studio.store) {
      cancelSprint();
      studio.notify("The sprint stopped because its book was closed.");
    }
  }, [running, studio.store, studio]);
  return null;
}

/** In the top bar while a sprint runs: the time left, and the way back to the sprint window. */
export function SprintPill() {
  const { running, now } = useSprint();
  if (!running) return null;
  const left = remainingOf(running, now);
  return (
    <button type="button" className={running.phase === "paused" ? "ghost sprint-pill paused" : "ghost sprint-pill"} title="Sprints" onClick={openSprintWindow}>
      <TimerIcon size={16} /> <span className="sprint-pill-clock">{clock(left)}</span>
      {running.phase === "paused" && <span className="sprint-pill-note">paused</span>}
    </button>
  );
}

/* ---------- Shared pieces ---------- */

/** The timers to pick from. Any can be removed, and any length typed in can be kept. */
function LengthPicker({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const { lengths } = useSprint().desk;
  const row = useRef<HTMLDivElement>(null);
  const usual = lengths.length === SPRINT_LENGTHS.length && lengths.every((length, at) => length === SPRINT_LENGTHS[at]);
  const remove = (length: number) => {
    const at = lengths.indexOf(length);
    setDeskSprints({ lengths: lengths.filter((item) => item !== length) });
    // Its button is gone: carry on from the next one along.
    requestAnimationFrame(() => {
      const left = row.current?.querySelectorAll<HTMLElement>(".sprint-length > [role=radio]");
      (left?.[Math.min(at, left.length - 1)] ?? row.current?.querySelector<HTMLElement>("input"))?.focus();
    });
  };
  return (
    <div className="sprint-lengths" ref={row}>
      <div className="sprint-timers" role="radiogroup" aria-label="Sprint length">
        {lengths.map((length) => (
          <span key={length} className="sprint-length">
            <button
              type="button"
              role="radio"
              aria-checked={minutes === length}
              aria-label={`${length} minutes`}
              className={minutes === length ? "on" : ""}
              onClick={() => onChange(length)}
              onKeyDown={(event) => {
                if (event.key === "Delete") remove(length);
              }}
            >
              {length}
            </button>
            <button type="button" className="sprint-length-remove" aria-label={`Remove the ${length}-minute timer`} title="Remove this timer" onClick={() => remove(length)}>
              <CloseIcon size={10} />
            </button>
          </span>
        ))}
      </div>
      <label className="sprint-custom">
        <input
          type="number"
          min={1}
          max={MAX_MINUTES}
          aria-label="Minutes"
          value={minutes}
          onChange={(event) => {
            const value = Math.round(Number(event.target.value));
            if (value >= 1 && value <= MAX_MINUTES) onChange(value);
          }}
        />{" "}
        min
      </label>
      {!lengths.includes(minutes) && (
        <button type="button" className="ghost small" title={`Keep ${minutes} minutes in this list`} onClick={() => setDeskSprints({ lengths: [...lengths, minutes] })}>
          Save timer
        </button>
      )}
      {!usual && (
        <button type="button" className="link-button small" title={`Back to ${SPRINT_LENGTHS.join(", ")}`} onClick={() => setDeskSprints({ lengths: SPRINT_LENGTHS })}>
          Reset timers
        </button>
      )}
    </div>
  );
}

function Controls({ running, compact }: { running: Running; compact?: boolean }) {
  const { finish } = useSprintControls();
  return (
    <div className={compact ? "sprint-controls compact" : "sprint-controls"}>
      {running.phase === "running" ? (
        <button type="button" onClick={pauseSprint}>
          Pause
        </button>
      ) : (
        <button type="button" className="primary" onClick={resumeSprint}>
          Resume
        </button>
      )}
      <button type="button" onClick={() => finish("early")} title="Stop now and keep what you wrote">
        End now
      </button>
      <button type="button" className="ghost" onClick={cancelSprint} title="Stop without keeping this sprint">
        Discard
      </button>
    </div>
  );
}

/** The words a sprint has added so far, never shown below zero while it runs. */
function liveWords(running: Running | null, bookWords: number): number {
  return running ? Math.max(0, bookWords - running.startWords) : 0;
}

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const share = max > 0 ? Math.min(100, Math.round((Math.max(0, value) / max) * 100)) : 0;
  return (
    <div className="goal-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.max(0, Math.min(value, max))}>
      <div style={{ width: `${share}%` }} />
    </div>
  );
}

function when(at: number): string {
  const date = new Date(at);
  const today = new Date();
  const time = date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return date.toDateString() === today.toDateString() ? `Today, ${time}` : `${date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${time}`;
}

/* ---------- The sprint window ---------- */

export function SprintDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const sprint = useSprint();
  const words = useBookWords();
  const { start } = useSprintControls();
  const { sprintDash } = useAppearance();
  const [minutes, setMinutes] = useState(sprint.desk.minutes);
  const [target, setTarget] = useState(sprint.desk.target ? String(sprint.desk.target) : "");
  const { running, last, now } = sprint;
  const records = studio.project?.sprints ?? [];
  const recent = records.slice(-10).reverse();

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const written = liveWords(running, words);
  const spent = running ? spentOf(running, now) : 0;
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="sprint-title" onClick={onClose}>
      <div className="modal sprint-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="sprint-title">Sprints</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {running ? (
          <>
            <div className={running.phase === "paused" ? "sprint-clock paused" : "sprint-clock"} role="timer" aria-live="off">
              {clock(remainingOf(running, now))}
            </div>
            <Bar value={spent} max={running.length} label="Time used" />
            <div className="stats-nums">
              <div>
                <div className="big">{written.toLocaleString()}</div>
                <div className="lbl">words{running.target ? ` of ${running.target.toLocaleString()}` : ""}</div>
              </div>
              <div>
                <div className="big">{sprintPace(written, spent / 1000) || "—"}</div>
                <div className="lbl">words a minute</div>
              </div>
            </div>
            {running.target > 0 && <Bar value={written} max={running.target} label="Words toward the target" />}
            <Controls running={running} />
            <p className="muted small">Closing this window doesn’t stop the timer.</p>
          </>
        ) : (
          <>
            {last && <LastSprint record={last} />}
            <div className="front-field">
              <span>Length, in minutes</span>
              <LengthPicker minutes={minutes} onChange={setMinutes} />
            </div>
            <label className="front-field">
              <span>Word target</span>
              <input inputMode="numeric" value={target} placeholder="No target" onChange={(event) => setTarget(event.target.value.replace(/[^\d]/g, ""))} />
            </label>
            <div className="row">
              <button
                type="button"
                className="primary"
                disabled={!studio.project}
                onClick={() => {
                  start(minutes, Number(target) || 0);
                  onClose();
                }}
              >
                Start the sprint
              </button>
            </div>
          </>
        )}
        {records.length > 0 && (
          <>
            <h3 className="sprint-subhead">Best sprints</h3>
            <BestSprints records={records} />
          </>
        )}
        <h3 className="sprint-subhead">Recent sprints</h3>
        {recent.length === 0 ? (
          <p className="muted small">Finished sprints are kept with this book.</p>
        ) : (
          <table className="sprint-table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Time</th>
                <th scope="col">Words</th>
                <th scope="col">A minute</th>
                <th aria-label="Remove" />
              </tr>
            </thead>
            <tbody>
              {recent.map((record) => (
                <tr key={record.id}>
                  <td>{when(record.at)}</td>
                  <td>
                    {clock(record.seconds * 1000)}
                    {record.ended === "early" && <span className="muted"> of {record.minutes}:00</span>}
                  </td>
                  <td>
                    {record.words.toLocaleString()}
                    {record.target && record.words >= record.target ? <span className="sprint-hit" title={`Target of ${record.target.toLocaleString()} reached`}> ✓</span> : null}
                  </td>
                  <td>{sprintPace(record.words, record.seconds) || "—"}</td>
                  <td>
                    <button
                      type="button"
                      className="icon-button sprint-remove"
                      aria-label={`Remove the sprint from ${when(record.at)}`}
                      title="Remove this sprint"
                      onClick={() => {
                        studio.changeProject((current) => removeSprint(current, record.id), { label: "sprint removed" });
                        if (last?.id === record.id) clearLastSprint();
                      }}
                    >
                      <CloseIcon size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <label className="toggle-line small-toggle">
          <input type="checkbox" checked={sprintDash} onChange={(event) => setAppearance({ sprintDash: event.target.checked })} />
          <span className="switch" aria-hidden="true" />
          Dashboard mode: the sprint timer, words, and pace at the top of the notes panel
        </label>
        <FloatToggle part="sprints" label="Float the sprint timer over the page in minimal mode" />
      </div>
    </div>
  );
}

/** Keeps a card on screen in minimal mode, as Settings does. */
export function FloatToggle({ part, label }: { part: FloatCard; label: string }) {
  const { minimalKeep } = useAppearance();
  return (
    <label className="toggle-line small-toggle">
      <input type="checkbox" checked={minimalKeep.includes(part)} onChange={(event) => setAppearance({ minimalKeep: event.target.checked ? [...minimalKeep, part] : minimalKeep.filter((item) => item !== part) })} />
      <span className="switch" aria-hidden="true" />
      {label}
    </label>
  );
}

function LastSprint({ record }: { record: SprintRecord }) {
  const pace = sprintPace(record.words, record.seconds);
  return (
    <div className="sprint-last">
      <strong>Last sprint:</strong> {record.words.toLocaleString()} words in {clock(record.seconds * 1000)}
      {pace ? `, ${pace} a minute` : ""}.{record.target ? (record.words >= record.target ? " Target reached." : ` Target was ${record.target.toLocaleString()}.`) : ""}
    </div>
  );
}

/* ---------- The dashboard in the notes panel ---------- */

/**
 * Dashboard mode: the goals box and the sprint cards at the top of the notes
 * panel, each switched on in Settings or in its own window. A card moves by
 * dragging its handle, or with the arrow keys on the handle.
 */
export function Dashboard() {
  const { goalsDash, sprintDash } = useAppearance();
  const { desk } = useSprint();
  const layout = desk.layout;
  const shown = layout.filter((id) => (DASH_CARDS.find((card) => card.id === id)!.sprint ? sprintDash : goalsDash));
  const armed = useRef<DashCard | null>(null);
  const slots = useRef(new Map<DashCard, HTMLElement>());

  const place = (id: DashCard, before: DashCard | null) => setDeskSprints({ layout: placeCard(sprintState().desk.layout, id, before, shown) });
  const scope = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<number>(scope, (id, at) => place(id as DashCard, shown.filter((card) => card !== id)[at] ?? null));

  if (shown.length === 0) return null;

  const keys = (id: DashCard) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const at = shown.indexOf(id);
    if (event.key === "ArrowUp" && at > 0) place(id, shown[at - 1]);
    else if (event.key === "ArrowDown" && at < shown.length - 1) place(id, shown[at + 2] ?? null);
    else return;
    event.preventDefault();
    // Keep the handle in focus as its card moves.
    requestAnimationFrame(() => slots.current.get(id)?.querySelector<HTMLButtonElement>(".dash-grip")?.focus());
  };
  const moved = layout.some((id, at) => id !== DEFAULT_LAYOUT[at]);

  return (
    <div
      className="dash-cards"
      role="region"
      aria-label="Dashboard"
      ref={scope}
      {...slide.area}
      onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, ".dash-slot", event))}
    >
      {slide.fill(shown, (id) => id, slide.drag?.spot, (id, index) => {
        const label = DASH_CARDS.find((card) => card.id === id)!.label;
        // One card alone has nowhere to move.
        const grip = shown.length > 1 && (
          <button
            type="button"
            className="dash-grip"
            aria-label={`Move ${label}. Drag, or use the up and down arrow keys.`}
            title="Drag to move"
            onPointerDown={() => (armed.current = id)}
            onPointerUp={() => (armed.current = null)}
            onKeyDown={keys(id)}
          >
            <GripIcon size={14} />
          </button>
        );
        return (
          <div
            key={id}
            ref={(element) => {
              if (element) slots.current.set(id, element);
              else slots.current.delete(id);
            }}
            className={`dash-slot${slide.away(id)}`}
            data-slide=""
            draggable
            onDragStart={(event) => {
              // Only the handle picks a card up, so its buttons and text still work.
              if (armed.current !== id) {
                event.preventDefault();
                return;
              }
              event.dataTransfer.setData("text/plain", label);
              slide.start(event, id, index);
            }}
            onDragEnd={() => {
              armed.current = null;
              slide.cancel();
            }}
          >
            {id === "goals" ? (
              <GoalsBox grip={grip} />
            ) : (
              <section className="dash-card" aria-label={label}>
                <header className="dash-head">
                  {grip}
                  <h3>{label}</h3>
                  {id === "timer" && (
                    <button type="button" className="ghost small dash-more" onClick={openSprintWindow}>
                      Sprints
                    </button>
                  )}
                </header>
                <SprintCardBody id={id} />
              </section>
            )}
          </div>
        );
      })}
      {moved && shown.length > 1 && (
        <button type="button" className="link-button small dash-reset" onClick={() => setDeskSprints({ layout: DEFAULT_LAYOUT })}>
          Reset the card order
        </button>
      )}
    </div>
  );
}

/** Sprints in one card, for minimal mode: the timer, and the words and pace once there are some. */
export function SprintFloat({ grip }: { grip: ReactNode }) {
  const { running, last } = useSprint();
  return (
    <section className="dash-card" aria-label="Sprints">
      <header className="dash-head">
        {grip}
        <h3>Sprints</h3>
        <button type="button" className="ghost small dash-more" onClick={openSprintWindow}>
          All sprints
        </button>
      </header>
      <SprintCardBody id="timer" />
      {(running || last) && (
        <>
          <SprintCardBody id="words" />
          <SprintCardBody id="pace" />
        </>
      )}
    </section>
  );
}

function SprintCardBody({ id }: { id: Exclude<DashCard, "goals"> }) {
  const studio = useStudio();
  const sprint = useSprint();
  const words = useBookWords();
  const { start } = useSprintControls();
  const { running, last, now, desk } = sprint;
  const records = studio.project?.sprints ?? [];
  const summary = useMemo(() => summarize(records), [records]);
  const written = liveWords(running, words);
  const spentSeconds = running ? spentOf(running, now) / 1000 : 0;

  if (id === "timer") {
    if (running) {
      return (
        <div className="dash-body">
          <div className={running.phase === "paused" ? "sprint-clock small paused" : "sprint-clock small"} role="timer" aria-live="off">
            {clock(remainingOf(running, now))}
          </div>
          <Bar value={spentOf(running, now)} max={running.length} label="Time used" />
          <Controls running={running} compact />
        </div>
      );
    }
    return (
      <div className="dash-body">
        <LengthPicker minutes={desk.minutes} onChange={(minutes) => setDeskSprints({ minutes })} />
        <button type="button" className="primary" disabled={!studio.project} onClick={() => start(desk.minutes, desk.target)}>
          Start a {desk.minutes}-minute sprint
        </button>
      </div>
    );
  }
  if (id === "words") {
    const shown = running ? written : (last?.words ?? 0);
    const target = running ? running.target : (last?.target ?? 0);
    return (
      <div className="dash-body">
        <div className="dash-number">
          {shown.toLocaleString()}
          <span className="lbl">{running ? "words so far" : last ? "words last sprint" : "words"}</span>
        </div>
        {target > 0 && (
          <>
            <Bar value={shown} max={target} label="Words toward the target" />
            <span className="muted small">Target {target.toLocaleString()}</span>
          </>
        )}
        {!running && !last && <span className="muted small">Start a sprint to count its words.</span>}
      </div>
    );
  }
  if (id === "pace") {
    const pace = running ? sprintPace(written, spentSeconds) : last ? sprintPace(last.words, last.seconds) : 0;
    return (
      <div className="dash-body dash-pair">
        <div className="dash-number">
          {pace || "—"}
          <span className="lbl">a minute {running ? "now" : "last sprint"}</span>
        </div>
        <div className="dash-number">
          {summary.averagePace || "—"}
          <span className="lbl">your average</span>
        </div>
      </div>
    );
  }
  return null;
}

/** The book's best sprints and totals, in the sprint window. */
function BestSprints({ records }: { records: SprintRecord[] }) {
  const summary = useMemo(() => summarize(records), [records]);
  return (
    <div className="sprint-best">
      <div className="dash-number">
        {summary.bestWords.toLocaleString()}
        <span className="lbl">most words</span>
      </div>
      <div className="dash-number" title="Your fastest sprint of five minutes or more">
        {summary.bestPace || "—"}
        <span className="lbl">best pace, 5+ minutes</span>
      </div>
      <div className="dash-number">
        {summary.count.toLocaleString()}
        <span className="lbl">sprints</span>
      </div>
      <div className="dash-number">
        {summary.words.toLocaleString()}
        <span className="lbl">words in sprints</span>
      </div>
    </div>
  );
}
