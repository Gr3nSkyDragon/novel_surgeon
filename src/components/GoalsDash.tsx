import { t, tx } from "../i18n";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { dayWords, lastWritingDays, milestoneNote, milestoneRows, writingDay } from "../model/goals";
import { dayKey } from "../model/history";
import { manuscriptOrder } from "../model/project";
import { finishedChapters } from "../model/serial";
import { cachedWordCount } from "../model/wordcache";
import { useDeskGoals } from "../state/deskGoals";
import { useStudio } from "../state/studio";
import { GoalsDialog } from "./GoalsDialog";

/**
 * Dashboard mode: a small goals box at the top of the notes panel, with the
 * notes still below it. Goals themselves are set in the full Goals window.
 */
export function GoalsBox({ grip }: { grip?: ReactNode }) {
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
  const next = project?.goals?.milestones ? milestoneRows(project.goals, { words: bookWords, chapters: finishedChapters(project) }, day).find((row) => !row.reached) : undefined;
  const history = studio.getHistory();
  void historyTick;
  const log = history?.days[dayKey(Date.now())] ?? history?.days[day];
  const minutes = log?.minutes ?? 0;
  const added = (log?.typed ?? 0) + (log?.pasted ?? 0);
  const speed = minutes > 0 ? Math.round(added / (minutes / 60)) : 0;

  return (
    <section className="goals-box" aria-label={t("Goals")}>
      <div className="goals-box-head">
        {grip}
        <h3>{t("Goals")}</h3>
        <span className="muted small">{speed ? t("{speed} words an hour", { speed: speed.toLocaleString() }) : t("No pace yet today")}</span>
      </div>
      <div className="stats-nums">
        <div>
          <div className="big">{today.toLocaleString()}</div>
          <div className="lbl">{t("today")}</div>
        </div>
        <div>
          <div className="big">{desk.dailyGoal ? dailyLeft.toLocaleString() : "—"}</div>
          <div className="lbl">{t("left today")}</div>
        </div>
        <div>
          <div className="big">{bookGoal ? bookLeft.toLocaleString() : "—"}</div>
          <div className="lbl">{t("left in the book")}</div>
        </div>
      </div>
      {desk.dailyGoal > 0 && (
        <div className="goal-bar" title={`${dailyPct}% of today's goal`} aria-hidden="true">
          <div style={{ width: `${dailyPct}%` }} />
        </div>
      )}
      {bookGoal > 0 && (
        <div className="goal-bar" title={`${bookPct}% of the book goal`} aria-hidden="true">
          <div style={{ width: `${bookPct}%` }} />
        </div>
      )}
      {next && (
        <div className="next-milestone">
          <span>{tx("Next: {name}", { name: next.milestone.name || t("Milestone") })}</span>
          <span className={(next.daysLeft ?? 0) < 0 ? "late" : "muted"}>{[next.percent === undefined ? "" : `${next.percent}%`, milestoneNote(next)].filter(Boolean).join(" · ")}</span>
        </div>
      )}
      <DashChart days={project?.goals?.days} dayEndsAt={desk.dayEndsAt} dailyGoal={desk.dailyGoal} />
      <button type="button" className="ghost small" onClick={() => setFullOpen(true)}>
        {desk.dailyGoal || bookGoal || project?.goals?.milestones?.length ? t("Goals") : t("Set a goal")}
      </button>
      {/* In the body: a card that floats or moves would hold the window inside it. */}
      {fullOpen && createPortal(<GoalsDialog onClose={() => setFullOpen(false)} />, document.body)}
    </section>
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
    <div className="goals-dash-chart" role="img" aria-label={t("Words written over the last 14 days")}>
      {daily.map((value, index) => (
        <span key={labels[index]} title={t("{x}: {value} words", { x: labels[index], value: value.toLocaleString() })} style={{ height: `${Math.max(8, Math.round((value / maxD) * 100))}%` }} />
      ))}
    </div>
  );
}
