import { useRef } from "react";
import { clampGoal, milestoneNote, milestoneRows, targetMet, type Milestone, type MilestoneRow } from "../model/goals";
import { createId } from "../model/ids";
import { finishedChapters } from "../model/serial";
import { useStudio } from "../state/studio";
import { PlusIcon, TrashIcon } from "./Icons";

const IDEAS = ["First act done", "Halfway", "First draft done", "Second draft done", "Off to beta readers", "Line edits done", "Sent to agents", "Off to the printer"];

/** The points on the way to a finished book, in the Goals window. */
export function Milestones({ words, today }: { words: number; today: string }) {
  const studio = useStudio();
  const project = studio.project!;
  const progress = { words, chapters: finishedChapters(project) };
  const rows = milestoneRows(project.goals, progress, today);
  /** The one just added, whose name is typed first. */
  const fresh = useRef<string | null>(null);

  const change = (recipe: (list: Milestone[]) => Milestone[], label: string) =>
    studio.changeProject((current) => {
      const milestones = recipe(current.goals?.milestones ?? []);
      return { ...current, goals: { ...current.goals, milestones: milestones.length ? milestones : undefined } };
    }, { label });

  const add = () => {
    const id = createId("milestone");
    fresh.current = id;
    change((list) => [...list, { id, name: "" }], "new milestone");
  };

  return (
    <section className="milestones" aria-labelledby="milestones-title">
      <header>
        <h3 id="milestones-title">Milestones</h3>
        <button type="button" className="ghost small" onClick={add}>
          <PlusIcon /> Add a milestone
        </button>
      </header>
      {rows.some((row) => row.milestone.target?.of === "chapters") && <p className="muted small">A chapter is finished once all its scenes are marked done, or once you say so in Web Serial.</p>}
      {rows.length === 0 && <p className="muted small">Points on the way to a finished book, such as “First draft done”, with a date and a target if you like.</p>}
      <datalist id="milestone-ideas">
        {IDEAS.map((idea) => <option key={idea} value={idea} />)}
      </datalist>
      <ul>
        {rows.map((row) => (
          <Row
            key={row.milestone.id}
            row={row}
            met={targetMet(row.milestone, progress)}
            today={today}
            focus={fresh.current === row.milestone.id}
            onChange={(next) => change((list) => list.map((item) => (item.id === next.id ? next : item)), "milestone")}
            onRemove={() => change((list) => list.filter((item) => item.id !== row.milestone.id), "delete milestone")}
          />
        ))}
      </ul>
    </section>
  );
}

function Row({ row, met, today, focus, onChange, onRemove }: { row: MilestoneRow; met: boolean; today: string; focus: boolean; onChange: (next: Milestone) => void; onRemove: () => void }) {
  const { milestone, reached, percent } = row;
  const { target } = milestone;
  const name = milestone.name || "this milestone";
  const note = milestoneNote(row);
  /** What a box says is kept when it is left, so the list doesn't reorder under someone still typing a date. */
  const keep = (next: Partial<Milestone>) => {
    const changed = { ...milestone, ...next };
    if (JSON.stringify(changed) !== JSON.stringify(milestone)) onChange(changed);
  };
  const enter = (event: React.KeyboardEvent<HTMLInputElement>) => event.key === "Enter" && event.currentTarget.blur();
  return (
    <li className={`milestone ${reached ? "reached" : ""}`}>
      <label className="toggle-line" title={met ? "The book is there" : undefined}>
        <input type="checkbox" checked={reached} disabled={met} aria-label={`Reached ${name}`} onChange={(event) => keep({ done: event.target.checked ? today : undefined })} />
        <span className="switch" aria-hidden="true" />
      </label>
      <input className="milestone-name" key={milestone.name} defaultValue={milestone.name} autoFocus={focus} list="milestone-ideas" placeholder="First draft done" aria-label="Milestone" onKeyDown={enter} onBlur={(event) => keep({ name: event.target.value.trim() })} />
      <button type="button" className="icon-button" aria-label={`Delete ${name}`} onClick={onRemove}>
        <TrashIcon />
      </button>
      <div className="milestone-target">
        <select
          aria-label={`What ${name} takes`}
          value={target?.of ?? ""}
          onChange={(event) => {
            const of = event.target.value;
            keep({ target: of === "words" || of === "chapters" ? { of, count: 0 } : undefined });
          }}
        >
          <option value="">I’ll tick it off</option>
          <option value="words">Words in the book</option>
          <option value="chapters">Chapters finished</option>
        </select>
        {target && (
          <input
            className="milestone-count"
            key={`${target.of}${target.count}`}
            inputMode="numeric"
            defaultValue={target.count ? target.count.toLocaleString() : ""}
            placeholder={target.of === "words" ? "80,000" : "10"}
            aria-label={target.of === "words" ? "Words" : "Chapters"}
            onKeyDown={enter}
            onBlur={(event) => keep({ target: { of: target.of, count: clampGoal(event.target.value.replace(/\D/g, "")) } })}
          />
        )}
        <label>
          By
          <input type="date" key={milestone.due ?? ""} defaultValue={milestone.due ?? ""} onKeyDown={enter} onBlur={(event) => keep({ due: event.target.value || undefined })} />
        </label>
      </div>
      {percent !== undefined && !reached && (
        <div className="goal-bar" title={`${percent}%`} aria-hidden="true">
          <div style={{ width: `${percent}%` }} />
        </div>
      )}
      {(note || (percent !== undefined && !reached)) && (
        <p className={`small ${!reached && (row.daysLeft ?? 0) < 0 ? "late" : "muted"}`}>
          {[percent !== undefined && !reached ? `${percent}%` : "", note].filter(Boolean).join(" · ")}
        </p>
      )}
    </li>
  );
}
