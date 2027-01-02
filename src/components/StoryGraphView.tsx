import { t, tn, tx } from "../i18n";
import { useMemo, useState, type ReactNode } from "react";
import { chapterCards, sceneStarts, withBeat, type SceneCard } from "../model/corkboard";
import { pacingStructure, turningPoints, type TurningPoint } from "../model/pacing";
import { manuscriptOrder, updateBeat } from "../model/project";
import { arcPath, chapterArc, graphPath, graphPoints, graphSummary, HEADINGS, PARTS, RATINGS, ratingOf, scenePart, setRating, setSceneMark, setStoryShape, shapePath, STORY_SHAPES, storyGraph, storyShape, type Arc, type GraphPoint, type Part, type Rating, type StoryShape } from "../model/storyGraph";
import type { Project } from "../model/types";
import { cachedWordCount } from "../model/wordcache";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "./Icons";
import { StructurePick } from "./StructurePick";

/** "+2", "−1", "0": the running total as it reads on the graph. */
const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${-value}` : "0");

const TONE: Record<Rating, string> = { 1: "terrible", 2: "bad", 3: "mixed", 4: "good", 5: "amazing" };

/** The chapter whose graph is open, kept while the writer is on another page of the desk. */
let lastChapter: string | null = null;

/**
 * Idea Garden > Story Graph: the running rise and fall of good and bad through
 * the whole novel, and a graph for each chapter and its scenes that it is
 * built from.
 */
export function StoryGraphView() {
  const studio = useStudio();
  const [hover, setHover] = useState<string | null>(null);
  const [opened, setOpenedState] = useState(lastChapter);
  const project = studio.project;
  const chapters = project?.chapters;
  const cards = useMemo(() => new Map(project ? manuscriptOrder(project).map((id) => [id, chapterCards(project, id, studio.texts[id] ?? "")]) : []), [chapters, project?.acts, studio.texts]);
  if (!project) return null;
  const setOpened = (id: string | null) => {
    lastChapter = id;
    setOpenedState(id);
    setHover(null);
  };
  const points = graphPoints(project, (id) => sceneIds(cards.get(id)));
  const chapterId = points.some((point) => point.chapterId === opened) ? opened : null;
  const summary = graphSummary(points);
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title.trim() || t("Untitled chapter")]));
  const change = (recipe: (current: Project) => Project, label: string) => studio.changeProject(recipe, { label });
  const number = new Map(points.map((point, index) => [point.chapterId, index + 1]));
  const reading = manuscriptOrder(project);
  const acts = project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => reading.includes(id)) })).filter((act) => act.chapterIds.length);
  const structure = pacingStructure(project);
  const turns = structure ? turningPoints(structure, project, reading.map((id) => ({ id, words: cachedWordCount(studio.texts[id] ?? "") })), sceneStarts(studio.texts)) : [];
  const shape = storyShape(storyGraph(project).shape);
  const byId = new Map(points.map((point) => [point.chapterId, point]));

  const show = (id: string) => {
    document.querySelector(`[data-graph-row="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    setHover(id);
  };
  const levels = (
    <div className="segmented" role="group" aria-label={t("Graph")}>
      <button type="button" className={chapterId ? "" : "on"} aria-pressed={!chapterId} onClick={() => setOpened(null)}>
        {t("Novel")}
      </button>
      <button type="button" className={chapterId ? "on" : ""} aria-pressed={!!chapterId} onClick={() => setOpened(chapterId ?? reading[0])}>
        {t("Chapters")}
      </button>
    </div>
  );
  if (chapterId) return <ChapterGraph key={chapterId} project={project} chapterId={chapterId} reading={reading} titles={titles} cards={cards.get(chapterId) ?? []} levels={levels} onOpen={setOpened} />;

  return (
    <div className="story-graph-page">
      <header className="garden-head">
        <h2>{t("Story Graph")}</h2>
        <p className="muted">{t("Rate how each chapter ends, from Terrible (−2) to Amazing (+2). The line adds them up.")}</p>
      </header>

      {!points.length ? (
        <p className="muted bible-hint">{t("The manuscript has no chapters yet.")}</p>
      ) : (
        <>
          <div className="story-graph-tools">
            {levels}
            <StructurePick project={project} />
            <label className="field-inline small">
              {t("Shape")}
              <select value={shape?.id ?? ""} onChange={(event) => change((current) => setStoryShape(current, storyShape(event.target.value)?.id), t("the story shape"))}>
                <option value="">{t("None")}</option>
                <optgroup label={t("Kurt Vonnegut")}>
                  {STORY_SHAPES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                </optgroup>
              </select>
            </label>
            {structure && !turns.length && <span className="muted small">{t("No words to measure yet.")}</span>}
          </div>
          <GraphChart shape={shape} turns={turns} points={points} acts={acts} titles={titles} hover={hover} onHover={setHover} onPick={show} />
          <p className="story-graph-sum muted small">
            {summary.rated === 0
              ? t("Rate a chapter below to start the line.")
              : tn(points.length, "{rated} of {points} chapter rated. Ends at {signed}.", "{rated} of {points} chapters rated. Ends at {signed}.", { rated: summary.rated, points: points.length, signed: signed(summary.end) })}
            {summary.rated > 1 && summary.high && summary.low && summary.high !== summary.low && (
              <>
                {tx(" Highest {signed} after ", { signed: signed(summary.high.after) })}
                <button type="button" className="link-button" onClick={() => show(summary.high!.chapterId)}>
                  {titles.get(summary.high.chapterId)}
                </button>
                {tx("; lowest {signed} after ", { signed: signed(summary.low.after) })}
                <button type="button" className="link-button" onClick={() => show(summary.low!.chapterId)}>
                  {titles.get(summary.low.chapterId)}
                </button>
                .
              </>
            )}
          </p>
          {shape && (
            <p className="story-graph-key muted small">
              <svg width="28" height="8" aria-hidden="true"><path className="story-graph-shape" strokeDasharray="6 5" d="M0,4H28" /></svg>
              <span><strong>{shape.name}:</strong> {shape.about}</span>
            </p>
          )}

          <table className="story-graph-table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>{t("Chapter")}</th>
                <th>{t("Graph")}</th>
                <th>{t("How it ends")}</th>
                <th>{t("Heading")}</th>
                <th className="num">{t("Total")}</th>
              </tr>
            </thead>
            {acts.map((act) => (
              <tbody key={act.id}>
                {acts.length > 1 && (
                  <tr className="story-graph-act">
                    <th colSpan={6}>{act.title.trim() || t("Untitled section")}</th>
                  </tr>
                )}
                {act.chapterIds.map((id) => {
                  const point = byId.get(id)!;
                  return (
                    <tr key={id} data-graph-row={id} className={hover === id ? "on" : undefined} onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}>
                      <td className="num muted">{number.get(id)}</td>
                      <td>
                        <button type="button" className="story-graph-title" title={t("Open in Write")} onClick={() => studio.selectChapter(id, { scroll: true })}>
                          {titles.get(id)}
                        </button>
                      </td>
                      <td>
                        <button type="button" className="story-graph-open" aria-label={t("Graph of {get}", { get: titles.get(id) })} title={t("Open this chapter’s graph")} onClick={() => setOpened(id)}>
                          <ArcLine arc={point.arc} />
                        </button>
                      </td>
                      <td>
                        <div className="segmented story-graph-rating" role="group" aria-label={t("How {get} ends", { get: titles.get(id) })} title={point.fromScenes ? t("Set by its scenes") : undefined}>
                          {RATINGS.map((rating) => (
                            <button
                              key={rating.value}
                              type="button"
                              className={point.rating === rating.value ? `on ${TONE[rating.value]}` : undefined}
                              aria-pressed={point.rating === rating.value}
                              disabled={point.fromScenes}
                              title={point.fromScenes ? undefined : t("{label}: {signed} to the total{x}", { label: rating.label, signed: signed(rating.delta), x: point.rating === rating.value ? t(". Click again to clear.") : "" })}
                              onClick={() => change((current) => setRating(current, id, "end", point.rating === rating.value ? undefined : rating.value), t("a chapter's rating"))}
                            >
                              {rating.label} <span className="story-graph-delta">{signed(rating.delta)}</span>
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="story-graph-heading">{point.heading && HEADINGS[point.heading]}</td>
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

const sceneIds = (cards: SceneCard[] = []) => cards.map((card) => card.beat?.id);

/** One chapter's graph, over the graphs of its scenes. */
function ChapterGraph({
  project,
  chapterId,
  reading,
  titles,
  cards,
  levels,
  onOpen,
}: {
  project: Project;
  chapterId: string;
  reading: string[];
  titles: Map<string, string>;
  cards: SceneCard[];
  levels: ReactNode;
  onOpen: (chapterId: string) => void;
}) {
  const studio = useStudio();
  const ids = sceneIds(cards);
  const { arc, from, heading } = chapterArc(project, chapterId, ids);
  const at = reading.indexOf(chapterId);
  const title = titles.get(chapterId)!;
  /** Changes a scene, giving one that is only written its beat first. */
  const changeScene = (index: number, recipe: (current: Project, beatId: string) => Project, label: string, coalesce?: string) =>
    studio.changeProject(
      (current) => {
        const made = withBeat(current, chapterId, index);
        return recipe(made.project, made.beatId);
      },
      { label, coalesce },
    );
  const next = (cards.at(-1)?.index ?? -1) + 1;

  return (
    <div className="story-graph-page">
      <header className="garden-head">
        <h2>{t("Story Graph")}</h2>
      </header>
      <div className="story-graph-tools">
        {levels}
        <div className="story-graph-chapters">
          <button type="button" className="ghost small" aria-label={t("Previous chapter")} disabled={at === 0} onClick={() => onOpen(reading[at - 1])}>
            <ChevronLeftIcon size={16} />
          </button>
          <select aria-label={t("Chapter")} value={chapterId} onChange={(event) => onOpen(event.target.value)}>
            {reading.map((id, index) => (
              <option key={id} value={id}>
                {index + 1}. {titles.get(id)}
              </option>
            ))}
          </select>
          <button type="button" className="ghost small" aria-label={t("Next chapter")} disabled={at === reading.length - 1} onClick={() => onOpen(reading[at + 1])}>
            <ChevronRightIcon size={16} />
          </button>
        </div>
        <button type="button" className="link-button" onClick={() => studio.selectChapter(chapterId, { scroll: true })}>
          {t("Open in Write")}
        </button>
        {heading && <span className="story-graph-heading">{HEADINGS[heading]}</span>}
      </div>
      <ArcGrid
        name={title}
        arc={arc}
        from={from}
        onRate={(part, rating) => studio.changeProject((current) => setRating(current, chapterId, part, rating), { label: t("a chapter's rating") })}
      />

      <div className="story-graph-scenes-head">
        <h3>{t("Scenes")}</h3>
        {cards.length > 0 && <p className="muted small">{t("How a scene ends rates its part of the chapter.")}</p>}
        <button
          type="button"
          className="small"
          onClick={() => {
            studio.changeProject((current) => withBeat(current, chapterId, next).project, { label: t("a scene") });
            focusSoon(`[data-graph-scene="${next}"]`, { scroll: true });
          }}
        >
          <PlusIcon size={14} />{" "}{t("Add scene")}
        </button>
      </div>
      <div className="story-graph-scenes">
        {cards.map((card, order) => {
          const mark = (card.beat && storyGraph(project).scenes?.[card.beat.id]) || {};
          const name = t("Scene {order}", { order: order + 1 });
          return (
            <section key={card.index} className="story-graph-scene" aria-label={name}>
              <header>
                <h4>{name}</h4>
                <select
                  aria-label={t("{name}: part of the chapter", { name })}
                  value={scenePart(project, ids, order)}
                  onChange={(event) => {
                    const part = event.target.value as Part;
                    changeScene(card.index, (current, beatId) => setSceneMark(current, beatId, { part }), t("a scene's part of the chapter"));
                  }}
                >
                  {PARTS.map((part) => (
                    <option key={part.id} value={part.id}>
                      {part.label}
                    </option>
                  ))}
                </select>
              </header>
              <textarea
                rows={2}
                data-graph-scene={card.index}
                aria-label={t("{name}: what happens", { name })}
                placeholder={card.opening ? `“${card.opening}”` : t("What happens")}
                value={card.beat?.text ?? ""}
                onChange={(event) => {
                  const text = event.target.value;
                  changeScene(card.index, (current, beatId) => updateBeat(current, chapterId, beatId, text), "beat", `story-graph:${chapterId}:${card.index}`);
                }}
              />
              <ArcGrid small name={name} arc={mark} onRate={(part, rating) => changeScene(card.index, (current, beatId) => setSceneMark(current, beatId, { [part]: rating }), t("a scene's rating"))} />
            </section>
          );
        })}
      </div>
    </div>
  );
}

/** The line through the rated parts, drawn to fill whatever holds it. */
function ArcLine({ arc }: { arc: Arc }) {
  return (
    <svg className="arc-line" viewBox="0 0 3 5" preserveAspectRatio="none" aria-hidden="true">
      <line x1={0} x2={3} y1={2.5} y2={2.5} />
      <path d={arcPath(arc)} />
      {PARTS.map(({ id }, at) => {
        const rating = arc[id];
        // A line with no length and round ends: a dot that stays round when the box is stretched.
        return rating && <path key={id} className={`arc-dot ${TONE[rating]}`} d={`M${at + 0.5},${5.5 - rating}h0.0001`} />;
      })}
    </svg>
  );
}

/** A graph that is rated by clicking on it: beginning, middle and end across, Terrible to Amazing up. */
function ArcGrid({ name, arc, from, small, onRate }: { name: string; arc: Arc; from?: Record<Part, number>; small?: boolean; onRate: (part: Part, rating: Rating | undefined) => void }) {
  return (
    <div className={small ? "arc small" : "arc"}>
      <div className="arc-scale" aria-hidden="true">
        {[...RATINGS].reverse().map((rating) => (
          <span key={rating.value}>{small ? signed(rating.delta) : `${rating.label} ${signed(rating.delta)}`}</span>
        ))}
      </div>
      <div className="arc-plot">
        <ArcLine arc={arc} />
        {PARTS.map(({ id, label }) => (
          <div key={id} className="arc-part" role="group" aria-label={`${name}, ${label.toLowerCase()}`} title={from?.[id] ? t("Set by its scenes") : undefined}>
            {[...RATINGS].reverse().map((rating) => {
              const on = arc[id] === rating.value;
              return (
                <button
                  key={rating.value}
                  type="button"
                  className={on ? "on" : undefined}
                  aria-label={`${rating.label} ${signed(rating.delta)}`}
                  aria-pressed={on}
                  disabled={!!from?.[id]}
                  title={from?.[id] ? undefined : `${rating.label} ${signed(rating.delta)}${on ? t(". Click again to clear.") : ""}`}
                  onClick={() => onRate(id, on ? undefined : rating.value)}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div className="arc-parts">
        {PARTS.map(({ id, label }) => (
          <span key={id}>
            {label}
            {!!from?.[id] && <small>{tn(from[id], "1 scene", "{x} scenes", { x: from[id] })}</small>}
          </span>
        ))}
      </div>
    </div>
  );
}

const WIDTH = 1000;
const HEIGHT = 300;
const PAD = { left: 44, right: 16, top: 26, bottom: 30 };

function GraphChart({
  shape,
  turns,
  points,
  acts,
  titles,
  hover,
  onHover,
  onPick,
}: {
  shape: StoryShape | undefined;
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
  const least = shape && !points.some((point) => point.rating) ? 3 : 2;
  const top = Math.max(least, ...totals) + 1;
  const bottom = Math.min(-least, ...totals) - 1;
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
    <svg className="story-graph-chart" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={t("The running total of good and bad, chapter by chapter")}>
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
                {act.title.trim() || t("Untitled section")}
              </text>
            </g>
          );
        })}
      {turns.map((turn, at) => {
        const place = turn.own ?? turn;
        const left = place.index + place.into > points.length * 0.85;
        const across = x(place.index + place.into);
        return (
          <g key={turn.name}>
            <line className="story-graph-turn-line" x1={across} x2={across} y1={PAD.top} y2={HEIGHT - PAD.bottom} />
            <text className="story-graph-turn-label" x={across + (left ? -5 : 5)} y={HEIGHT - PAD.bottom - (at % 2 ? 20 : 6)} textAnchor={left ? "end" : "start"}>
              {turn.name}
              <title>{turn.own ? t("{at}% of the way through, usually about {at2}%", { at: Math.round(turn.own.at), at2: turn.at }) : t("Usually about {at}% of the way through", { at: turn.at })}</title>
            </text>
          </g>
        );
      })}
      {hover && index.has(hover) && <rect className="story-graph-hover" x={x(index.get(hover)!)} y={PAD.top} width={x(1) - x(0)} height={HEIGHT - PAD.top - PAD.bottom} />}
      {shape && <path className="story-graph-shape" strokeDasharray="6 5" pointerEvents="none" d={shapePath(shape, x(0), x(points.length), y(top), y(bottom))} />}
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
              {t("{at}. {get}: {x}{x2}. Total {signed}.", { at: at + 1, get: titles.get(point.chapterId), x: point.rating ? ratingOf(point.rating)!.label : t("not rated"), x2: point.heading ? `, ${HEADINGS[point.heading].slice(2).toLowerCase()}` : "", signed: signed(point.after) })}
            </title>
          </circle>
        </g>
      ))}
    </svg>
  );
}
