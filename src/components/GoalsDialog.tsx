import { useMemo, useState } from "react";
import { dayWords, hourLabel, lastWritingDays, writingDay } from "../model/goals";
import { manuscriptOrder } from "../model/project";
import { cachedWordCount } from "../model/wordcache";
import { setAppearance, useAppearance } from "../state/appearance";
import { setDeskGoals, useDeskGoals } from "../state/deskGoals";
import { Milestones } from "./Milestones";
import { useStudio } from "../state/studio";
import { CloseIcon } from "./Icons";

const END_HOURS = [0, 1, 2, 3, 4, 5, 6];

export function GoalsDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const desk = useDeskGoals();
  const { goalsDash } = useAppearance();
  const project = studio.project;
  const bookWords = useMemo(
    () => (project ? manuscriptOrder(project).reduce((sum, id) => sum + cachedWordCount(studio.texts[id] ?? ""), 0) : 0),
    [project, studio.texts],
  );
  const day = writingDay(new Date(), desk.dayEndsAt);
  const today = dayWords(project?.goals?.days?.[day]);
  const bookGoal = project?.goals?.wordGoal ?? 0;
  const [daily, setDaily] = useState(String(desk.dailyGoal || ""));
  const [book, setBook] = useState(String(bookGoal || ""));
  const dailyPct = desk.dailyGoal ? Math.min(100, Math.round((today / desk.dailyGoal) * 100)) : 0;
  const bookPct = bookGoal ? Math.min(100, Math.round((bookWords / bookGoal) * 100)) : 0;

  const saveDaily = () => setDeskGoals({ dailyGoal: Number(daily) || 0 });
  const saveBook = () => {
    const wordGoal = Number(book) || 0;
    studio.changeProject((current) => ({ ...current, goals: { ...current.goals, wordGoal: wordGoal || undefined } }), { label: "book goal" });
  };

  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="goals-title" onClick={onClose}>
      <div className="modal goals-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="goals-title">Goals</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {project && (
          <div className="stats-nums">
            <div>
              <div className="big">{bookWords.toLocaleString()}</div>
              <div className="lbl">total words</div>
            </div>
            <div>
              <div className="big">{today.toLocaleString()}</div>
              <div className="lbl">today</div>
            </div>
            <div>
              <div className="big">{bookGoal ? `${bookPct}%` : "—"}</div>
              <div className="lbl">of book goal</div>
            </div>
          </div>
        )}
        <label className="front-field">
          <span>Daily goal</span>
          <input
            inputMode="numeric"
            value={daily}
            placeholder="No daily goal"
            onChange={(event) => setDaily(event.target.value)}
            onBlur={saveDaily}
          />
        </label>
        {desk.dailyGoal > 0 && (
          <div className="goal-bar" aria-hidden="true">
            <div style={{ width: `${dailyPct}%` }} />
          </div>
        )}
        <label className="front-field">
          <span>Book goal</span>
          <input
            inputMode="numeric"
            value={book}
            placeholder="No book goal"
            onChange={(event) => setBook(event.target.value)}
            onBlur={saveBook}
          />
        </label>
        {bookGoal > 0 && (
          <div className="goal-bar" aria-hidden="true">
            <div style={{ width: `${bookPct}%` }} />
          </div>
        )}
        {project && <Milestones words={bookWords} today={day} />}
        {project && <GoalChart days={project.goals?.days} dayEndsAt={desk.dayEndsAt} dailyGoal={desk.dailyGoal} bookGoal={bookGoal} />}
        <label className="front-field">
          <span>Writing day ends at</span>
          <select value={desk.dayEndsAt} onChange={(event) => setDeskGoals({ dayEndsAt: Number(event.target.value) })}>
            {END_HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {hourLabel(hour)}
                {hour > 0 ? " (after midnight)" : ""}
              </option>
            ))}
          </select>
        </label>
        <p className="muted small">Until this hour, words count toward yesterday.</p>
        <label className="toggle-line small-toggle">
          <input type="checkbox" checked={goalsDash} onChange={(event) => setAppearance({ goalsDash: event.target.checked })} />
          <span className="switch" aria-hidden="true" />
          Dashboard mode: a goals box at the top of the notes panel
        </label>
      </div>
    </div>
  );
}

function GoalChart({
  days,
  dayEndsAt,
  dailyGoal,
  bookGoal,
}: {
  days?: Record<string, { start: number; end: number }>;
  dayEndsAt: number;
  dailyGoal: number;
  bookGoal: number;
}) {
  const W = 520;
  const H = 200;
  const PAD = 6;
  const labels = lastWritingDays(dayEndsAt, 30);
  const counts = days ?? {};
  const daily = labels.map((label) => dayWords(counts[label]));
  let last = 0;
  const firstKnown = labels.find((label) => counts[label]);
  if (firstKnown) last = counts[firstKnown].start;
  const cumulative = labels.map((label) => {
    if (counts[label]) last = counts[label].end;
    return last;
  });
  const maxC = Math.max(...cumulative, bookGoal, 1);
  const maxD = Math.max(...daily, dailyGoal, 1);
  const bw = (W - PAD * 2) / 30;
  const line = cumulative
    .map((value, index) => {
      const x = (PAD + index * bw + bw / 2).toFixed(1);
      const y = (H - PAD - (value / maxC) * (H - PAD * 2 - 20)).toFixed(1);
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
  const goalY = bookGoal ? (H - PAD - (bookGoal / maxC) * (H - PAD * 2 - 20)).toFixed(1) : "";

  return (
    <div className="goal-chart">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Words written over the last 30 days">
        {daily.map((value, index) => {
          const height = Math.round((value / maxD) * (H * 0.45));
          return <rect key={labels[index]} x={PAD + index * bw} y={H - PAD - height} width={bw - 2} height={height} rx={1.5} className="goal-bar-day" />;
        })}
        <path d={line} fill="none" className="goal-line" />
        {bookGoal > 0 && <line x1={PAD} x2={W - PAD} y1={goalY} y2={goalY} className="goal-target" />}
      </svg>
      <div className="stats-legend">
        <span>30 days ago</span>
        <span>Daily words</span>
        <span>Total{bookGoal ? " · goal" : ""}</span>
        <span>Today</span>
      </div>
    </div>
  );
}
