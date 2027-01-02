import { t, tnx, tx } from "../i18n";
import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { WEEKDAYS, dayKey, duration, hourName, hourShort, monthName, parseDay, peak, summarize, verifyLog, type HistorySummary, type LogEntry, type WritingHistory } from "../model/history";
import { useStudio } from "../state/studio";
import { Card, Tile } from "./cards";
import { BarList, Columns, Donut, shortNumber, type Slice } from "./charts";
import { DownloadIcon } from "./Icons";

/* Categorical slots 1–3 of the validated chart palette (blue, orange, aqua). */
const TYPED = "#338ced";
const PASTED = "#e76624";
const IMPORTED = "#00a888";

/**
 * History: when and how this book was written. Shows progress (words over
 * time, best months and hours, streaks) and a record of the writing process
 * that helps show the words were written here, a few at a time.
 */
export function HistoryView() {
  const studio = useStudio();
  const [history, setHistory] = useState<WritingHistory | null>(() => studio.getHistory());
  useEffect(() => {
    const refresh = () => setHistory(studio.getHistory());
    refresh();
    const timer = window.setInterval(refresh, 15_000);
    return () => window.clearInterval(timer);
  }, [studio.getHistory]);

  const summary = useMemo(() => (history ? summarize(history) : null), [history]);
  const [chain, setChain] = useState<number | null>(null);
  useEffect(() => {
    if (!history) return;
    let canceled = false;
    void verifyLog(history.log).then((broken) => {
      if (!canceled) setChain(broken);
    });
    return () => {
      canceled = true;
    };
  }, [history]);

  if (!history || !summary) {
    return (
      <div className="insights-loading">
        <div className="skeleton" />
        <div className="skeleton short" />
      </div>
    );
  }

  const title = studio.project?.title ?? t("Book");
  const started = new Date(summary.startedAt);
  const fresh = summary.daysWritten === 0;

  return (
    <div className="insights-body history">
      <div className="tiles">
        <Tile
          label={studio.project?.createdAt ? t("Book Started") : t("History Began")}
          value={started.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
          note={ago(summary.startedAt)}
        />
        <Tile label={t("Days Written")} value={summary.daysWritten.toLocaleString()} note={streakNote(summary)} />
        <Tile label={t("Time Writing")} value={duration(summary.minutes)} note={t("minutes with edits, added up")} />
        <Tile label={t("Words Written")} value={summary.added.toLocaleString()} note={t("{removed} deleted along the way", { removed: summary.removed.toLocaleString() })} />
        <Tile label={t("Last 7 Days")} value={t("{last7} words", { last7: summary.last7.toLocaleString() })} note={t("{last30} in the last 30", { last30: summary.last30.toLocaleString() })} />
        {summary.bestMonth && <Tile label={t("Most Productive Month")} value={monthName(summary.bestMonth.key)} note={t("{added} words", { added: summary.bestMonth.added.toLocaleString() })} />}
        {summary.bestDay && (
          <Tile
            label={t("Best Day")}
            value={parseDay(summary.bestDay.key).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            note={t("{added} words", { added: summary.bestDay.added.toLocaleString() })}
          />
        )}
        {!fresh && <Tile label={t("Favorite Hour")} value={hourName(peak(summary.byHour))} note={t("{x}s are your busiest day", { x: WEEKDAYS[peak(summary.byWeekday)] })} />}
      </div>

      {fresh ? (
        <Card title={t("History starts now")} wide>
          <p className="muted">{t("History starts after you write for a while.")}</p>
        </Card>
      ) : (
        <>
          <Card title={t("Your Book Over Time")} subtitle={t("Words in the manuscript, without Cut Content.")} wide>
            <GrowthChart log={history.log} />
          </Card>

          <Card title={t("Writing Calendar")} subtitle={t("Darker days have more words added.")} wide>
            <Calendar history={history} />
          </Card>

          <div className="grid-2">
            <Card title={t("Words by Month")} subtitle={t("Words typed or pasted each month.")}>
              <Columns
                items={summary.byMonth.map((month) => ({ key: month.key, label: month.label, value: month.added, color: "var(--accent)", detail: t("{duration} writing", { duration: duration(month.minutes) }) }))}
                format={(value) => t("{value} words", { value: value.toLocaleString() })}
                caption={summary.bestMonth ? t("Most productive: {monthName}", { monthName: monthName(summary.bestMonth.key) }) : undefined}
              />
            </Card>
            <Card title={t("When You Write")} subtitle={t("Words added by hour of the day.")}>
              <Columns
                items={summary.byHour.map((value, hour) => ({ key: String(hour), label: hourShort(hour), value, color: "var(--accent)", detail: hourName(hour) }))}
                format={(value) => t("{value} words", { value: value.toLocaleString() })}
                labelEvery={3}
              />
              <BarList
                rows={[1, 2, 3, 4, 5, 6, 0].map((day) => ({ key: String(day), label: WEEKDAYS[day], value: summary.byWeekday[day], color: "var(--accent)" }))}
                unit={t("words")}
              />
            </Card>
          </div>
        </>
      )}

      <Card
        title={t("How the Words Arrived")}
        subtitle={t("Typed, pasted, or imported.")}
        wide
        action={
          <button type="button" className="ghost small" onClick={() => downloadLog(history, summary, title)}>
            <DownloadIcon size={15} />{" "}{t("Download Writing Log")}
          </button>
        }
      >
        <Provenance summary={summary} history={history} chain={chain} />
      </Card>
    </div>
  );
}

function Provenance({ summary, history, chain }: { summary: HistorySummary; history: WritingHistory; chain: number | null }) {
  const slices: Slice[] = [
    { key: "typed", label: t("Typed in Novel Surgeon"), value: summary.typed, color: TYPED },
    { key: "pasted", label: t("Pasted in Large Blocks"), value: summary.pasted, color: PASTED },
    { key: "imported", label: t("Brought in with Import"), value: summary.imported, color: IMPORTED },
  ];
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const typedShare = total ? Math.round((summary.typed / total) * 100) : 0;
  const first = history.log[0];
  const last = history.log[history.log.length - 1];
  return (
    <div className="provenance">
      {total > 0 ? (
        <div className="provenance-split">
          <Donut slices={slices.filter((slice) => slice.value > 0)} size={150} centerValue={`${typedShare}%`} centerLabel="typed" />
          <ul className="legend-list">
            {slices.map((slice) => (
              <li key={slice.key}>
                <span className="legend-swatch" style={{ background: slice.color }} />
                <span>{slice.label}</span>
                <strong>{slice.value.toLocaleString()}</strong>
                <span className="muted small">{total ? `${Math.round((slice.value / total) * 100)}%` : ""}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="muted">{t("No words recorded yet.")}</p>
      )}
      <ul className="provenance-facts">
        <li>
          <strong>{t("Writing log:")}</strong> {tnx(history.log.length, "{log} fingerprint of the manuscript{x}.", "{log} fingerprints of the manuscript{x}.", { log: history.log.length.toLocaleString(), x: first && last ? t(", {x} to {x2}", { x: new Date(first.t).toLocaleDateString(), x2: new Date(last.t).toLocaleDateString() }) : "" })}{" "}
          {history.log.length === 0 ? (
            <span className="muted">{t("The first comes a few seconds after you start writing.")}</span>
          ) : chain === null ? (
            <span className="muted">{t("Checking…")}</span>
          ) : chain === -1 ? (
            <span className="chain-ok">{t("✓ The chain is unbroken.")}</span>
          ) : (
            <span className="chain-bad">{tx("The chain breaks at entry {chain}: the log was edited outside Novel Surgeon.", { chain: chain + 1 })}</span>
          )}
        </li>
        <li className="muted small">
          {t("Each is a SHA-256 hash of the manuscript, chained to the last. No text is stored.")}
        </li>
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Charts                                                              */
/* ------------------------------------------------------------------ */

function GrowthChart({ log }: { log: LogEntry[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (log.length < 2) {
    return <p className="muted">{t("Appears after a few minutes of writing.")}</p>;
  }
  const width = 720;
  const height = 200;
  const pad = { left: 44, right: 12, top: 12, bottom: 24 };
  const t0 = log[0].t;
  const t1 = log[log.length - 1].t;
  const top = niceMax(Math.max(...log.map((entry) => entry.words)));
  const x = (t: number) => pad.left + ((t - t0) / Math.max(1, t1 - t0)) * (width - pad.left - pad.right);
  const y = (words: number) => pad.top + (1 - words / top) * (height - pad.top - pad.bottom);
  const line = log.map((entry, index) => `${index ? "L" : "M"}${x(entry.t).toFixed(1)},${y(entry.words).toFixed(1)}`).join(" ");
  const area = `${line} L${x(t1).toFixed(1)},${y(0)} L${x(t0).toFixed(1)},${y(0)} Z`;
  const ticks = [0, top / 2, top];
  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const at = t0 + (((event.clientX - rect.left) / rect.width) * width - pad.left) / (width - pad.left - pad.right) * (t1 - t0);
    let best = 0;
    log.forEach((entry, index) => {
      if (Math.abs(entry.t - at) < Math.abs(log[best].t - at)) best = index;
    });
    setHover(best);
  };
  const point = hover !== null ? log[hover] : null;
  return (
    <div className="growth">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t("Manuscript grew from {words} to {words2} words", { words: log[0].words, words2: log[log.length - 1].words })} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className="growth-grid" />
            <text x={pad.left - 6} y={y(tick) + 4} textAnchor="end" className="growth-axis">
              {shortNumber(tick)}
            </text>
          </g>
        ))}
        <text x={pad.left} y={height - 6} className="growth-axis">
          {new Date(t0).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
        </text>
        <text x={width - pad.right} y={height - 6} textAnchor="end" className="growth-axis">
          {new Date(t1).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
        </text>
        <path d={area} className="growth-area" />
        <path d={line} className="growth-line" />
        {point && (
          <g>
            <line x1={x(point.t)} x2={x(point.t)} y1={pad.top} y2={y(0)} className="growth-cross" />
            <circle cx={x(point.t)} cy={y(point.words)} r={5} className="growth-dot" />
          </g>
        )}
      </svg>
      {point && (
        <div className="growth-tip" style={{ left: `${(x(point.t) / width) * 100}%` }}>
          <strong>{t("{words} words", { words: point.words.toLocaleString() })}</strong>
          <span className="muted">{new Date(point.t).toLocaleString(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" })}</span>
        </div>
      )}
    </div>
  );
}

function Calendar({ history }: { history: WritingHistory }) {
  const weeks = 26;
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(end);
  start.setDate(start.getDate() - (weeks * 7 - 1) - end.getDay());
  const cells: { key: string; date: Date; added: number }[] = [];
  for (const cursor = new Date(start); cursor <= end; cursor.setDate(cursor.getDate() + 1)) {
    const key = dayKey(cursor.getTime());
    const day = history.days[key];
    cells.push({ key, date: new Date(cursor), added: day ? day.typed + day.pasted : 0 });
  }
  const top = Math.max(1, ...cells.map((cell) => cell.added));
  const level = (added: number) => (added <= 0 ? 0 : Math.min(4, Math.ceil((added / top) * 4)));
  const columns: (typeof cells)[] = [];
  cells.forEach((cell, index) => {
    const column = Math.floor(index / 7);
    (columns[column] ??= []).push(cell);
  });
  return (
    <div className="calendar">
      <div className="calendar-grid" role="img" aria-label={t("Words added per day over the last six months")}>
        {columns.map((column, index) => (
          <div key={index} className="calendar-week">
            {column.map((cell) => (
              <span
                key={cell.key}
                className={`calendar-day l${level(cell.added)}`}
                title={t("{date}: {added} words", { date: cell.date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }), added: cell.added.toLocaleString() })}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="calendar-key muted small">
        {tx("Less{map}More", { map: [0, 1, 2, 3, 4].map((step) => (
          <span key={step} className={`calendar-day l${step}`} />
        )) })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function downloadLog(history: WritingHistory, summary: HistorySummary, title: string) {
  const data = {
    about:
      "Novel Surgeon writing log. 'days' holds words added and deleted per day and hour; 'log' holds SHA-256 fingerprints of the manuscript, each chained to the previous one (hash = SHA-256 of previous hash|time|words|text fingerprint). No prose is stored.",
    book: title,
    exportedAt: new Date().toISOString(),
    summary: {
      startedAt: new Date(summary.startedAt).toISOString(),
      daysWritten: summary.daysWritten,
      minutesWriting: summary.minutes,
      wordsTyped: summary.typed,
      wordsPasted: summary.pasted,
      wordsImported: summary.imported,
      wordsDeleted: summary.removed,
    },
    days: history.days,
    log: history.log.map((entry) => ({ ...entry, time: new Date(entry.t).toISOString() })),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${title.replace(/[<>:"/\\|?*]+/g, "").trim() || t("Book")} - writing log.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function niceMax(value: number): number {
  if (value <= 0) return 10;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}

function ago(at: number): string {
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 60) return t("{days} days ago", { days });
  const months = Math.round(days / 30.4);
  if (months < 24) return t("about {months} months ago", { months });
  return t("about {days} years ago", { days: Math.round(days / 365) });
}

function streakNote(summary: HistorySummary): string {
  if (summary.currentStreak > 1) return t("{currentStreak}-day streak · best {longestStreak}", { currentStreak: summary.currentStreak, longestStreak: summary.longestStreak });
  return summary.longestStreak > 1 ? t("longest streak {longestStreak} days", { longestStreak: summary.longestStreak }) : t("a day counts once you edit");
}
