import { useEffect, useMemo, useState, type PointerEvent } from "react";
import { dayKey, parseDay, summarize, verifyLog, type HistorySummary, type LogEntry, type WritingHistory } from "../model/history";
import { useStudio } from "../state/studio";
import { Card, Tile } from "./cards";
import { BarList, Columns, Donut, shortNumber, type Slice } from "./charts";
import { DownloadIcon } from "./Icons";

/* Categorical slots 1–3 of the validated chart palette (blue, orange, aqua). */
const TYPED = "#338ced";
const PASTED = "#e76624";
const IMPORTED = "#00a888";
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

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

  const title = studio.project?.title ?? "Book";
  const started = new Date(summary.startedAt);
  const fresh = summary.daysWritten === 0;

  return (
    <div className="insights-body history">
      <div className="tiles">
        <Tile
          label={studio.project?.createdAt ? "Book started" : "History began"}
          value={started.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
          note={ago(summary.startedAt)}
        />
        <Tile label="Days written" value={summary.daysWritten.toLocaleString()} note={streakNote(summary)} />
        <Tile label="Time writing" value={duration(summary.minutes)} note="minutes with edits, added up" />
        <Tile label="Words written" value={summary.added.toLocaleString()} note={`${summary.removed.toLocaleString()} deleted along the way`} />
        <Tile label="Last 7 days" value={`${summary.last7.toLocaleString()} words`} note={`${summary.last30.toLocaleString()} in the last 30`} />
        {summary.bestMonth && <Tile label="Most productive month" value={monthName(summary.bestMonth.key)} note={`${summary.bestMonth.added.toLocaleString()} words`} />}
        {summary.bestDay && (
          <Tile
            label="Best day"
            value={parseDay(summary.bestDay.key).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
            note={`${summary.bestDay.added.toLocaleString()} words`}
          />
        )}
        {!fresh && <Tile label="Favorite hour" value={hourName(peak(summary.byHour))} note={`${WEEKDAYS[peak(summary.byWeekday)]}s are your busiest day`} />}
      </div>

      {fresh ? (
        <Card title="History starts now" wide>
          <p className="muted">
            From here on, Novel Surgeon notes when you write and how much: words added and deleted each day and hour, and a fingerprint of the manuscript every few minutes.
            It never stores your text anywhere new. Write for a while and come back.
          </p>
        </Card>
      ) : (
        <>
          <Card title="Your book over time" subtitle="Words in the manuscript (not counting Cut Content), from the writing log." wide>
            <GrowthChart log={history.log} />
          </Card>

          <Card title="Writing calendar" subtitle="Each square is a day; darker means more words added." wide>
            <Calendar history={history} />
          </Card>

          <div className="grid-2">
            <Card title="Words by month" subtitle="Words added each month (typed or pasted in Novel Surgeon).">
              <Columns
                items={summary.byMonth.map((month) => ({ key: month.key, label: month.label, value: month.added, color: "var(--accent)", detail: `${duration(month.minutes)} writing` }))}
                format={(value) => `${value.toLocaleString()} words`}
                caption={summary.bestMonth ? `Most productive: ${monthName(summary.bestMonth.key)}` : undefined}
              />
            </Card>
            <Card title="When you write" subtitle="Words added by hour of the day, all days together.">
              <Columns
                items={summary.byHour.map((value, hour) => ({ key: String(hour), label: hourShort(hour), value, color: "var(--accent)", detail: hourName(hour) }))}
                format={(value) => `${value.toLocaleString()} words`}
                labelEvery={3}
              />
              <BarList
                rows={[1, 2, 3, 4, 5, 6, 0].map((day) => ({ key: String(day), label: WEEKDAYS[day], value: summary.byWeekday[day], color: "var(--accent)" }))}
                unit="words"
              />
            </Card>
          </div>
        </>
      )}

      <Card
        title="How the words arrived"
        subtitle="A record of the writing process, to help show this book was written here, a few words at a time."
        wide
        action={
          <button type="button" className="ghost small" onClick={() => downloadLog(history, summary, title)}>
            <DownloadIcon size={15} /> Download writing log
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
    { key: "typed", label: "Typed in Novel Surgeon", value: summary.typed, color: TYPED },
    { key: "pasted", label: "Pasted in large blocks", value: summary.pasted, color: PASTED },
    { key: "imported", label: "Brought in with Import", value: summary.imported, color: IMPORTED },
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
        <p className="muted">No words recorded yet.</p>
      )}
      <ul className="provenance-facts">
        <li>
          <strong>Writing log:</strong> {history.log.length.toLocaleString()} fingerprint{history.log.length === 1 ? "" : "s"} of the manuscript
          {first && last ? `, ${new Date(first.t).toLocaleDateString()} to ${new Date(last.t).toLocaleDateString()}` : ""}.{" "}
          {history.log.length === 0 ? (
            <span className="muted">The first one is taken a few seconds after you start writing.</span>
          ) : chain === null ? (
            <span className="muted">Checking…</span>
          ) : chain === -1 ? (
            <span className="chain-ok">✓ The chain is unbroken.</span>
          ) : (
            <span className="chain-bad">The chain breaks at entry {chain + 1}: the log was edited outside Novel Surgeon.</span>
          )}
        </li>
        <li className="muted small">
          Each fingerprint is a SHA-256 hash of the whole manuscript at that moment, linked to the one before it, so entries cannot be changed or reordered without it showing.
          Novel Surgeon never stores your text in the log. Keep the downloaded log with your drafts: together they show when each version existed. It is strong evidence
          of a gradual writing process, not proof on its own.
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
    return <p className="muted">The line appears once the log has two entries (a few minutes of writing apart).</p>;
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
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Manuscript grew from ${log[0].words} to ${log[log.length - 1].words} words`} onPointerMove={onMove} onPointerLeave={() => setHover(null)}>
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
          <strong>{point.words.toLocaleString()} words</strong>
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
      <div className="calendar-grid" role="img" aria-label="Words added per day over the last six months">
        {columns.map((column, index) => (
          <div key={index} className="calendar-week">
            {column.map((cell) => (
              <span
                key={cell.key}
                className={`calendar-day l${level(cell.added)}`}
                title={`${cell.date.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}: ${cell.added.toLocaleString()} words`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="calendar-key muted small">
        Less
        {[0, 1, 2, 3, 4].map((step) => (
          <span key={step} className={`calendar-day l${step}`} />
        ))}
        More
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
  link.download = `${title.replace(/[<>:"/\\|?*]+/g, "").trim() || "Book"} - writing log.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function peak(values: number[]): number {
  return values.reduce((best, value, index) => (value > values[best] ? index : best), 0);
}

function niceMax(value: number): number {
  if (value <= 0) return 10;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value) return step * power;
  return 10 * power;
}

function hourName(hour: number): string {
  const date = new Date(2000, 0, 1, hour);
  const from = date.toLocaleTimeString(undefined, { hour: "numeric" });
  date.setHours(hour + 1);
  return `${from}–${date.toLocaleTimeString(undefined, { hour: "numeric" })}`;
}

function hourShort(hour: number): string {
  return new Date(2000, 0, 1, hour).toLocaleTimeString(undefined, { hour: "numeric" }).replace(/\s?([AP])M/i, (_, half: string) => half.toLowerCase());
}

function monthName(key: string): string {
  return parseDay(`${key}-01`).toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

function ago(at: number): string {
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days < 1) return "today";
  if (days === 1) return "yesterday";
  if (days < 60) return `${days} days ago`;
  const months = Math.round(days / 30.4);
  if (months < 24) return `about ${months} months ago`;
  return `about ${Math.round(days / 365)} years ago`;
}

function streakNote(summary: HistorySummary): string {
  if (summary.currentStreak > 1) return `${summary.currentStreak}-day streak · best ${summary.longestStreak}`;
  return summary.longestStreak > 1 ? `longest streak ${summary.longestStreak} days` : "a day counts once you edit";
}
