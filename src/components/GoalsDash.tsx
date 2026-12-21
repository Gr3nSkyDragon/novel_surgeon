import { useEffect, useMemo, useState } from "react";
import { dayWords, hourLabel, lastWritingDays, writingDay } from "../model/goals";
import { dayKey } from "../model/history";
import { manuscriptOrder } from "../model/project";
import { cachedWordCount } from "../model/wordcache";
import { setDeskGoals, useDeskGoals } from "../state/deskGoals";
import { useStudio } from "../state/studio";
import { GoalsDialog } from "./GoalsDialog";
import { PanelHead } from "./NotesPanelParts";

const END_HOURS = [0, 1, 2, 3, 4, 5, 6];

/** A compact goals dashboard in the notes panel: pace, words left, and progress. */
export function GoalsDash() {
  const studio = useStudio();
  const desk = useDeskGoals();
  const project = studio.project;
  const [fullOpen, setFullOpen] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setHistoryTick((value) => value + 1), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const bookWords = useMemo(
    () => (project ? manuscriptOrder(project).reduce((sum, id) => sum + cachedWordCount(studio.texts[id] ?? ""), 0) : 0),
    [project, studio.texts],
  );
  const day = writingDay(new Date(), desk.dayEndsAt);
  const today = dayWords(project?.goals?.days?.[day]);
  const bookGoal = project?.goals?.wordGoal ?? 0;
  const dailyLeft = desk.dailyGoal ? Math.max(0, desk.dailyGoal - today) : 0;
  const bookLeft = bookGoal ? Math.max(0, bookGoal - bookWords) : 0;
  const dailyPct = desk.dailyGoal ? Math.min(100, Math.round((today / desk.dailyGoal) * 100)) : 0;
  const bookPct = bookGoal ? Math.min(100, Math.round((bookWords / bookGoal) * 100)) : 0;
  const history = studio.getHistory();
  void historyTick;
  const log = history?.days[dayKey(Date.now())] ?? history?.days[day];
  const minutes = log?.minutes ?? 0;
  const added = (log?.typed ?? 0) + (log?.pasted ?? 0);
  const speed = minutes > 0 ? Math.round(added / (minutes / 60)) : 0;
  const [daily, setDaily] = useState(String(desk.dailyGoal || ""));
  const [book, setBook] = useState(String(bookGoal || ""));
  useEffect(() => setDaily(String(desk.dailyGoal || "")), [desk.dailyGoal]);
  useEffect(() => setBook(String(bookGoal || "")), [bookGoal]);

  const saveDaily = () => setDeskGoals({ dailyGoal: Number(daily) || 0 });
  const saveBook = () => {
    const wordGoal = Number(book) || 0;
    studio.changeProject((current) => ({ ...current, goals: { ...current.goals, wordGoal: wordGoal || undefined } }), { label: "book goal" });
  };

  return (
    <aside className="notes-sidebar" aria-label="Goals">
      <PanelHead />
      <div className="goals-dash">
        <div className="goals-dash-speed">
          <div className="big">{speed ? speed.toLocaleString() : "—"}</div>
          <div className="lbl">words an hour today</div>
        </div>
        <div className="stats-nums">
          <div>
            <div className="big">{today.toLocaleString()}</div>
            <div className="lbl">today</div>
          </div>
          <div>
            <div className="big">{desk.dailyGoal ? dailyLeft.toLocaleString() : "—"}</div>
            <div className="lbl">left today</div>
          </div>
          <div>
            <div className="big">{bookGoal ? bookLeft.toLocaleString() : "—"}</div>
            <div className="lbl">left in the book</div>
          </div>
        </div>
        {desk.dailyGoal > 0 && (
          <div className="goal-bar" aria-hidden="true">
            <div style={{ width: `${dailyPct}%` }} />
          </div>
        )}
        <p className="muted small">
          {desk.dailyGoal ? `${today.toLocaleString()} of ${desk.dailyGoal.toLocaleString()} words today` : "No daily goal yet."}
          {bookGoal ? ` · ${bookWords.toLocaleString()} of ${bookGoal.toLocaleString()} in the book` : ""}
        </p>
        {bookGoal > 0 && (
          <div className="goal-bar" aria-hidden="true">
            <div style={{ width: `${bookPct}%` }} />
          </div>
        )}
        <DashChart days={project?.goals?.days} dayEndsAt={desk.dayEndsAt} dailyGoal={desk.dailyGoal} />
        <label className="front-field">
          <span>Daily goal</span>
          <input inputMode="numeric" value={daily} placeholder="No daily goal" onChange={(event) => setDaily(event.target.value)} onBlur={saveDaily} />
        </label>
        <label className="front-field">
          <span>Book goal</span>
          <input inputMode="numeric" value={book} placeholder="No book goal" onChange={(event) => setBook(event.target.value)} onBlur={saveBook} />
        </label>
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
        <button type="button" className="ghost small" onClick={() => setFullOpen(true)}>
          Open the full goals page
        </button>
      </div>
      {fullOpen && <GoalsDialog onClose={() => setFullOpen(false)} />}
    </aside>
  );
}

function DashChart({
  days,
  dayEndsAt,
  dailyGoal,
}: {
  days?: Record<string, { start: number; end: number }>;
  dayEndsAt: number;
  dailyGoal: number;
}) {
  const labels = lastWritingDays(dayEndsAt, 14);
  const counts = days ?? {};
  const daily = labels.map((label) => dayWords(counts[label]));
  const maxD = Math.max(...daily, dailyGoal, 1);
  return (
    <div className="goals-dash-chart" role="img" aria-label="Words written over the last 14 days">
      {daily.map((value, index) => (
        <span key={labels[index]} title={`${labels[index]}: ${value.toLocaleString()} words`} style={{ height: `${Math.max(8, Math.round((value / maxD) * 100))}%` }} />
      ))}
    </div>
  );
}
