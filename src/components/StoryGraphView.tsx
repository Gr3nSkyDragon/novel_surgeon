import { useState } from "react";
import { pacingStructure, turningPoints, type TurningPoint } from "../model/pacing";
import { manuscriptOrder } from "../model/project";
import { graphPath, graphPoints, graphSummary, RATINGS, ratingOf, setRating, setTurn, TURNS, type GraphPoint, type Rating, type Turn } from "../model/storyGraph";
import type { Project } from "../model/types";
import { cachedWordCount } from "../model/wordcache";
import { useStudio } from "../state/studio";
import { StructurePick } from "./StructurePick";

/** "+2", "−1", "0": the running total as it reads on the graph. */
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

const TONE: Record<Rating, string> = { 1: "terrible", 2: "bad", 3: "mixed", 4: "good", 5: "amazing" };

/**
 * Idea Garden > Story Graph: each chapter rated from Terrible to Amazing, and
 * marked Ascending or Descending, drawn as the running rise and fall of good
 * and bad through the whole novel.
 */
export function StoryGraphView() {
  const studio = useStudio();
  const [hover, setHover] = useState<string | null>(null);
  const project = studio.project;
  if (!project) return null;
  const points = graphPoints(project);
  const summary = graphSummary(points);
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title.trim() || "Untitled chapter"]));
  const change = (recipe: (current: Project) => Project, label: string) => studio.changeProject(recipe, { label });
  const number = new Map(points.map((point, index) => [point.chapterId, index + 1]));
  const reading = manuscriptOrder(project);
  const acts = project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => reading.includes(id)) })).filter((act) => act.chapterIds.length);
  const structure = pacingStructure(project);
  const turns = structure ? turningPoints(structure, project, reading.map((id) => ({ id, words: cachedWordCount(studio.texts[id] ?? "") }))) : [];
  const byId = new Map(points.map((point) => [point.chapterId, point]));

  const show = (chapterId: string) => {
    document.querySelector(`[data-graph-row="${chapterId}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    setHover(chapterId);
  };

  return (
    <div className="story-graph-page">
      <header className="garden-head">
        <h2>Story Graph</h2>
        <p className="muted">
          Rate how each chapter ends, from Terrible (−2) to Amazing (+2), and whether things are looking up or down. The line adds them up.
        </p>
      </header>

      {!points.length ? (
        <p className="muted bible-hint">The manuscript has no chapters yet.</p>
      ) : (
        <>
          <div className="story-graph-tools">
            <StructurePick project={project} />
            {structure && <span className="muted small">{turns.length ? "Placed by share of the words. Rules of thumb, not targets." : "They show once there are words to measure."}</span>}
          </div>
          <GraphChart turns={turns} points={points} acts={acts} titles={titles} hover={hover} onHover={setHover} onPick={show} />
          <p className="story-graph-sum muted small">
            {summary.rated === 0
              ? "Rate a chapter below to start the line."
              : `${summary.rated} of ${points.length} ${points.length === 1 ? "chapter" : "chapters"} rated. Ends at ${signed(summary.end)}.`}
            {summary.rated > 1 && summary.high && summary.low && summary.high !== summary.low && (
              <>
                {" "}
                Highest {signed(summary.high.after)} after{" "}
                <button type="button" className="link-button" onClick={() => show(summary.high!.chapterId)}>
                  {titles.get(summary.high.chapterId)}
                </button>
                ; lowest {signed(summary.low.after)} after{" "}
                <button type="button" className="link-button" onClick={() => show(summary.low!.chapterId)}>
                  {titles.get(summary.low.chapterId)}
                </button>
                .
              </>
            )}
          </p>

          <table className="story-graph-table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>Chapter</th>
                <th>How it leaves things</th>
                <th>Heading</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            {acts.map((act) => (
              <tbody key={act.id}>
                {acts.length > 1 && (
                  <tr className="story-graph-act">
                    <th colSpan={5}>{act.title.trim() || "Untitled section"}</th>
                  </tr>
                )}
                {act.chapterIds.map((id) => {
                  const point = byId.get(id)!;
                  return (
                    <tr key={id} data-graph-row={id} className={hover === id ? "on" : undefined} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}>
                      <td className="num muted">{number.get(id)}</td>
                      <td>
                        <button type="button" className="story-graph-title" title="Open in Write" onClick={() => studio.selectChapter(id, { scroll: true })}>
                          {titles.get(id)}
                        </button>
                      </td>
                      <td>
                        <div className="segmented story-graph-rating" role="group" aria-label={`How ${titles.get(id)} leaves things`}>
                          {RATINGS.map((rating) => (
                            <button
                              key={rating.value}
                              type="button"
                              className={point.rating === rating.value ? `on ${TONE[rating.value]}` : undefined}
                              aria-pressed={point.rating === rating.value}
                              title={`${rating.label}: ${signed(rating.delta)} to the total${point.rating === rating.value ? ". Click again to clear." : ""}`}
                              onClick={() => change((current) => setRating(current, id, point.rating === rating.value ? undefined : rating.value), "a chapter's rating")}
                            >
                              {rating.label} <span className="story-graph-delta">{signed(rating.delta)}</span>
                            </button>
                          ))}
                        </div>
                      </td>
                      <td>
                        <div className="segmented story-graph-turn" role="group" aria-label={`Which way ${titles.get(id)} is heading`}>
                          {TURNS.map((turn) => (
                            <button
                              key={turn.value}
                              type="button"
                              className={point.turn === turn.value ? "on" : undefined}
                              aria-pressed={point.turn === turn.value}
                              title={`${turn.label}: things are getting ${turn.value === "up" ? "better" : "worse"} as the chapter ends${point.turn === turn.value ? ". Click again to clear." : ""}`}
                              onClick={() => change((current) => setTurn(current, id, point.turn === turn.value ? undefined : (turn.value as Turn)), "which way a chapter is heading")}
                            >
                              {turn.value === "up" ? "↗" : "↘"} {turn.label}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className={`num story-graph-total ${point.after > 0 ? "up" : point.after < 0 ? "down" : ""}`}>{point.rating ? signed(point.after) : <span className="muted">{signed(point.after)}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </>
      )}
    </div>
  );
}

const WIDTH = 1000;
const HEIGHT = 300;
const PAD = { left: 44, right: 16, top: 26, bottom: 30 };

function GraphChart({
  turns,
  points,
  acts,
  titles,
  hover,
  onHover,
  onPick,
}: {
  turns: TurningPoint[];
  points: GraphPoint[];
  acts: { id: string; title: string; chapterIds: string[] }[];
  titles: Map<string, string>;
  hover: string | null;
  onHover: (id: string | null) => void;
  onPick: (id: string) => void;
}) {
  const totals = points.flatMap((point) => [point.before, point.after]);
  // Room for the bends, and always the zero line.
  const top = Math.max(2, ...totals) + 1;
  const bottom = Math.min(-2, ...totals) - 1;
  const span = top - bottom;
  const x = (index: number) => PAD.left + (index / points.length) * (WIDTH - PAD.left - PAD.right);
  const y = (total: number) => PAD.top + ((top - total) / span) * (HEIGHT - PAD.top - PAD.bottom);
  const step = span <= 10 ? 1 : span <= 24 ? 2 : span <= 60 ? 5 : 10;
  const ticks: number[] = [];
  for (let value = Math.ceil(bottom / step) * step; value <= top; value += step) ticks.push(value);
  const path = graphPath(points, x, y);
  const index = new Map(points.map((point, at) => [point.chapterId, at]));
  const labelEvery = Math.max(1, Math.ceil(points.length / 30));

  return (
    <svg className="story-graph-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="The running total of good and bad, chapter by chapter">
      <rect className="story-graph-good" x={PAD.left} y={PAD.top} width={WIDTH - PAD.left - PAD.right} height={Math.max(0, y(0) - PAD.top)} />
      <rect className="story-graph-bad" x={PAD.left} y={y(0)} width={WIDTH - PAD.left - PAD.right} height={Math.max(0, HEIGHT - PAD.bottom - y(0))} />
      {ticks.map((value) => (
        <g key={value}>
          <line className={value === 0 ? "story-graph-zero" : "story-graph-grid"} x1={PAD.left} x2={WIDTH - PAD.right} y1={y(value)} y2={y(value)} />
          <text className="story-graph-tick" x={PAD.left - 8} y={y(value)} textAnchor="end" dominantBaseline="middle">
            {signed(value)}
          </text>
        </g>
      ))}
      {acts.length > 1 &&
        acts.map((act) => {
          const first = index.get(act.chapterIds[0]) ?? 0;
          return (
            <g key={act.id}>
              {first > 0 && <line className="story-graph-act-line" x1={x(first)} x2={x(first)} y1={PAD.top - 8} y2={HEIGHT - PAD.bottom} />}
              <text className="story-graph-act-label" x={x(first) + 6} y={PAD.top - 10}>
                {act.title.trim() || "Untitled section"}
              </text>
            </g>
          );
        })}
      {turns.map((turn, at) => {
        const left = turn.index + turn.into > points.length * 0.85;
        const across = x(turn.index + turn.into);
        return (
          <g key={turn.name}>
            <line className="story-graph-turn-line" x1={across} x2={across} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
            <text className="story-graph-turn-label" x={across + (left ? -5 : 5)} y={HEIGHT - PAD.bottom - (at % 2 ? 20 : 6)} textAnchor={left ? "end" : "start"}>
              {turn.name}
              <title>{`About ${turn.at}% of the way through`}</title>
            </text>
          </g>
        );
      })}
      {hover && index.has(hover) && <rect className="story-graph-hover" x={x(index.get(hover)!)} y={PAD.top} width={x(1) - x(0)} height={HEIGHT - PAD.top - PAD.bottom} />}
      <path className="story-graph-line" d={path} />
      {points.map((point, at) => (
        <g key={point.chapterId}>
          {(at % labelEvery === 0 || at === points.length - 1) && (
            <text className="story-graph-chapter" x={x(at + 1)} y={HEIGHT - PAD.bottom + 18} textAnchor="middle">
              {at + 1}
            </text>
          )}
          <circle
            className={`story-graph-dot ${point.rating ? TONE[point.rating] : "unrated"}${hover === point.chapterId ? " on" : ""}`}
            cx={x(at + 1)}
            cy={y(point.after)}
            r={hover === point.chapterId ? 7 : 5}
            onMouseEnter={() => onHover(point.chapterId)}
            onMouseLeave={() => onHover(null)}
            onClick={() => onPick(point.chapterId)}
          >
            <title>
              {`${at + 1}. ${titles.get(point.chapterId)}: ${point.rating ? ratingOf(point.rating)!.label : "not rated"}${point.turn ? `, ${point.turn === "up" ? "ascending" : "descending"}` : ""}. Total ${signed(point.after)}.`}
            </title>
          </circle>
        </g>
      ))}
    </svg>
  );
}
