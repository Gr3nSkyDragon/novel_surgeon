import { t } from "../i18n";
import { useMemo, useRef, useState, type CSSProperties, type DragEvent, type ReactNode, type RefObject } from "react";
import { bible, byName } from "../model/bible";
import { cardShows, chapterCards, sceneLines, withBeat, type CardFilter, type SceneCard, type SceneSpot } from "../model/corkboard";
import { LINE_COLORS, plotting } from "../model/plotting";
import { updateBeat, type TagGroup } from "../model/project";
import { SCENE_STATUSES, STATUS_HEX, sceneEntries } from "../model/scenes";
import type { Project } from "../model/types";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { useDragScroll } from "./dragScroll";
import { typeWhereClicked } from "./cardText";
import { placeAt, useDragSlide } from "./dragSlide";
import { ScenePanel } from "./SceneDetails";

const COLORS = [
  { id: "status", label: t("Status") },
  { id: "pov", label: t("POV") },
  { id: "line", label: t("Plotline") },
  { id: "tag", label: t("Chapter tag") },
] as const;
type ColorBy = (typeof COLORS)[number]["id"];
const KEY = "novel-surgeon.sceneColors";

const cardId = (card: SceneCard) => `${card.chapterId}:${card.index}`;

/** The Outline's corkboard: a card for every scene, under its chapter, to drag anywhere in the book. */
export function SceneCards({ groups, flow, scroller, topCover, tools }: { groups: TagGroup[]; flow: "across" | "down"; scroller: RefObject<HTMLElement | null>; topCover: RefObject<HTMLElement | null>; tools: ReactNode }) {
  const studio = useStudio();
  const project = studio.project!;
  const [filter, setFilter] = useState<CardFilter>({});
  const [colorBy, setColorBy] = useState<ColorBy>(() => COLORS.find((item) => item.id === localStorage.getItem(KEY))?.id ?? "status");
  const [open, setOpen] = useState<string | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const down = flow === "down";
  const slide = useDragSlide<SceneSpot>(row, (id, spot, home) => {
    const from = shown(home.chapterId)[home.index];
    if (!from) return;
    // Before the card shown there, or after the last one shown: a filter may be hiding others.
    const rest = shown(spot.chapterId).filter((card) => cardId(card) !== id);
    const next = rest[spot.index];
    const last = rest.at(-1);
    studio.moveScene(from, { chapterId: spot.chapterId, index: next ? next.index : last ? last.index + 1 : (cards.get(spot.chapterId)?.length ?? 0) });
  });
  const spot = slide.drag?.spot;
  useDragScroll(scroller, !!slide.drag, { topCover });
  useDragScroll(row, !!slide.drag && down, { axis: "x" });

  const cards = useMemo(() => new Map(groups.flatMap((group) => group.chapterIds).map((id) => [id, chapterCards(project, id, studio.texts[id] ?? "")])), [groups, project, studio.texts]);
  const all = [...cards.values()].flat();
  const { lines } = plotting(project);
  const povs = useMemo(() => {
    const ids = new Set(all.flatMap((card) => card.beat?.scene?.pov ?? []));
    return bible(project).entries.filter((entry) => ids.has(entry.id)).sort(byName);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, project]);
  // A filter whose plotline or person has gone filters nothing.
  const active: CardFilter = { line: lines.find((line) => line.id === filter.line)?.id, pov: povs.find((entry) => entry.id === filter.pov)?.id, status: filter.status };
  const filtering = !!(active.line || active.pov || active.status);
  const shown = (chapterId: string) => (cards.get(chapterId) ?? []).filter((card) => cardShows(project, card, active));
  const count = all.filter((card) => cardShows(project, card, active)).length;

  const colorOf = (card: SceneCard): string | undefined => {
    if (colorBy === "status") return card.beat?.scene?.status && STATUS_HEX[card.beat.scene.status];
    if (colorBy === "line") return sceneLines(project, card.chapterId, card.beat)[0]?.hex;
    if (colorBy === "tag") return project.colorTags.find((tag) => tag.id === project.chapters.find((chapter) => chapter.id === card.chapterId)?.colorTagId)?.hex;
    const at = povs.findIndex((entry) => entry.id === card.beat?.scene?.pov);
    return at < 0 ? undefined : LINE_COLORS[at % LINE_COLORS.length];
  };

  const pick = (label: string, value: string | undefined, options: { id: string; label: string }[], onPick: (id: string | undefined) => void) => (
    <label className="field-inline small">
      {label}
      <select value={value ?? ""} onChange={(event) => onPick(event.target.value || undefined)}>
        <option value="">{t("All")}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="scene-board">
      <div className="scene-board-tools">
        {tools}
        {lines.length > 0 && pick("Plotline", active.line, lines.map((line) => ({ id: line.id, label: line.name || t("Untitled") })), (line) => setFilter((old) => ({ ...old, line })))}
        {povs.length > 0 && pick("POV", active.pov, povs.map((entry) => ({ id: entry.id, label: entry.name.trim() || t("Unnamed") })), (pov) => setFilter((old) => ({ ...old, pov })))}
        {pick("Status", active.status, [...SCENE_STATUSES, { id: "none", label: t("Not set") }], (status) => setFilter((old) => ({ ...old, status })))}
        <label className="field-inline small">
          {t("Color by")}
          <select
            value={colorBy}
            onChange={(event) => {
              setColorBy(event.target.value as ColorBy);
              localStorage.setItem(KEY, event.target.value);
              keepSettings();
            }}
          >
            {COLORS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <span className="muted small">
          {filtering ? t("{count} of {all}", { count, all: all.length }) : all.length} {all.length === 1 ? t("scene") : t("scenes")}
          {filtering && (
            <>
              {" · "}
              <button type="button" className="link-button" onClick={() => setFilter({})}>
                {t("Show all")}
              </button>
            </>
          )}
        </span>
      </div>
      {filtering && !count && <p className="muted scene-board-empty">{t("No scenes match.")}</p>}
      <div ref={row} className={`scene-board-acts ${flow}`} {...slide.area}>
        {groups.map((group) => {
          const chapterIds = filtering ? group.chapterIds.filter((id) => shown(id).length) : group.chapterIds;
          if (!chapterIds.length) return null;
          return (
            <section key={group.id} className="scene-board-act" data-slide="" aria-label={group.title}>
              <h3>{group.title}</h3>
              <div className="scene-board-chapters">
                {chapterIds.map((id) => {
                  const chapter = project.chapters.find((item) => item.id === id);
                  if (!chapter) return null;
                  const here = shown(id);
                  return (
                    <div
                      key={id}
                      className="scene-board-chapter"
                      data-slide=""
                      onDragOver={(event) => slide.over(event, { chapterId: id, index: placeAt(event.currentTarget, ".scene-card", event, down ? "down" : "grid") })}
                    >
                      <button type="button" className="scene-board-title" title={t("Open this chapter")} onClick={() => studio.selectChapter(id, { scroll: true })}>
                        {chapter.title || t("Untitled chapter")}
                      </button>
                      <div className="scene-board-cards">
                        {slide.fill(here, cardId, spot?.chapterId === id ? spot.index : null, (card, at) => (
                            <Card
                              key={card.beat?.id ?? `${id}:${card.index}`}
                              project={project}
                              card={card}
                              color={colorOf(card)}
                              className={slide.away(cardId(card))}
                              open={!!card.beat && open === card.beat.id}
                              onOpen={(beatId) => setOpen((old) => (old === beatId ? null : beatId))}
                              onDragStart={(event) => slide.start(event, cardId(card), { chapterId: id, index: at })}
                              onDragEnd={slide.cancel}
                              groups={groups}
                              last={(chapterId) => (cards.get(chapterId)?.at(-1)?.index ?? -1) + 1}
                            />
                        ))}
                        {!here.length && spot?.chapterId !== id && <p className="muted small scene-board-none">{t("No scenes yet")}</p>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Card({
  project,
  card,
  color,
  className,
  open,
  groups,
  last,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  project: Project;
  card: SceneCard;
  color?: string;
  className: string;
  open: boolean;
  groups: TagGroup[];
  last: (chapterId: string) => number;
  onOpen: (beatId: string) => void;
  onDragStart: (event: DragEvent<HTMLElement>) => void;
  onDragEnd: () => void;
}) {
  const studio = useStudio();
  const { chapterId, index, beat } = card;
  const { pov, place, cast } = beat ? sceneEntries(project, beat) : { pov: undefined, place: undefined, cast: [] };
  const others = cast.filter((entry) => entry.id !== pov?.id).map((entry) => entry.name.trim() || t("Unnamed"));
  const status = SCENE_STATUSES.find((item) => item.id === beat?.scene?.status);
  const lines = sceneLines(project, chapterId, beat);
  const where = [place?.name.trim(), beat?.scene?.when?.trim()].filter(Boolean).join(" · ");
  return (
    <article
      className={`scene-card${open ? " open" : ""}${className}`}
      style={{ "--card": color ?? "color-mix(in srgb, var(--accent) 60%, var(--raised))" } as CSSProperties}
      data-slide=""
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData("text/plain", beat?.text || card.opening);
        onDragStart(event);
      }}
      onDragEnd={onDragEnd}
      onClick={typeWhereClicked}
    >
      <textarea
        className="card-text"
        aria-label={t("Scene {index}", { index: index + 1 })}
        placeholder={card.opening ? `“${card.opening}”` : t("What happens")}
        value={beat?.text ?? ""}
        onChange={(event) => {
          const text = event.target.value;
          studio.changeProject(
            (current) => {
              const made = withBeat(current, chapterId, index);
              return updateBeat(made.project, chapterId, made.beatId, text);
            },
            { label: "beat", coalesce: `scene-card:${chapterId}:${index}` },
          );
        }}
      />
      {(pov || others.length > 0) && (
        <p className="scene-card-people">
          {pov && <strong>{pov.name.trim() || t("Unnamed")}</strong>}
          {others.length > 0 && <span>{pov ? t(" with {others}", { others: others.join(", ") }) : others.join(", ")}</span>}
        </p>
      )}
      {where && <p className="muted small">{where}</p>}
      <footer>
        {status && <span className="scene-card-status">{status.label}</span>}
        {lines.map((line) => (
          <i key={line.id} className="scene-card-line" style={{ background: line.hex }} title={line.name || t("Untitled")} />
        ))}
        <span className="muted small">{card.words ? t("{words} words", { words: card.words.toLocaleString() }) : ""}</span>
        <button
          type="button"
          className="ghost small"
          aria-expanded={open}
          onClick={() => {
            if (beat) return onOpen(beat.id);
            // A scene that has only been written gets its beat when there is something to keep in it.
            const made = withBeat(project, chapterId, index);
            studio.changeProject(() => made.project, { label: t("scene details") });
            onOpen(made.beatId);
          }}
        >
          {t("Details")}
        </button>
      </footer>
      {open && beat && (
        <>
          <ScenePanel project={project} chapterId={chapterId} beat={beat} />
          <label className="scene-field scene-card-move">
            <span>{t("Move to the end of")}</span>
            <select
              value=""
              onChange={(event) => {
                const to = event.target.value;
                if (to) studio.moveScene({ chapterId, index }, { chapterId: to, index: last(to) });
              }}
            >
              <option value="" />
              {groups.map((group) => (
                <optgroup key={group.id} label={group.title}>
                  {group.chapterIds.map((id) => (
                    <option key={id} value={id}>
                      {project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled chapter")}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
        </>
      )}
    </article>
  );
}
