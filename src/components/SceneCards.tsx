import { useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { bible, byName } from "../model/bible";
import { cardShows, chapterCards, sceneLines, withBeat, type CardFilter, type SceneCard, type SceneSpot } from "../model/corkboard";
import { LINE_COLORS, plotting } from "../model/plotting";
import { updateBeat, type TagGroup } from "../model/project";
import { SCENE_STATUSES, sceneEntries } from "../model/scenes";
import type { Project } from "../model/types";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { useDragScroll } from "./dragScroll";
import { ScenePanel } from "./SceneDetails";

const COLORS = [
  { id: "status", label: "Status" },
  { id: "pov", label: "POV" },
  { id: "line", label: "Plotline" },
  { id: "tag", label: "Chapter tag" },
] as const;
type ColorBy = (typeof COLORS)[number]["id"];
const KEY = "novel-surgeon.sceneColors";

const STATUS_HEX: Record<string, string> = { idea: "#94897a", draft: "#c9a227", revised: "#3d7cc9", done: "#4f9a5a" };

/** The Outline's corkboard: a card for every scene, under its chapter, to drag anywhere in the book. */
export function SceneCards({ groups, flow, scroller, topCover, tools }: { groups: TagGroup[]; flow: "across" | "down"; scroller: RefObject<HTMLElement | null>; topCover: RefObject<HTMLElement | null>; tools: ReactNode }) {
  const studio = useStudio();
  const project = studio.project!;
  const [filter, setFilter] = useState<CardFilter>({});
  const [colorBy, setColorBy] = useState<ColorBy>(() => COLORS.find((item) => item.id === localStorage.getItem(KEY))?.id ?? "status");
  const [open, setOpen] = useState<string | null>(null);
  const [dragging, setDragging] = useState<SceneCard | null>(null);
  const [drop, setDrop] = useState<SceneSpot | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const down = flow === "down";
  useDragScroll(scroller, !!dragging, { topCover });
  useDragScroll(row, !!dragging && down, { axis: "x" });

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
    if (colorBy === "status") return STATUS_HEX[card.beat?.scene?.status ?? ""];
    if (colorBy === "line") return sceneLines(project, card.chapterId, card.beat)[0]?.hex;
    if (colorBy === "tag") return project.colorTags.find((tag) => tag.id === project.chapters.find((chapter) => chapter.id === card.chapterId)?.colorTagId)?.hex;
    const at = povs.findIndex((entry) => entry.id === card.beat?.scene?.pov);
    return at < 0 ? undefined : LINE_COLORS[at % LINE_COLORS.length];
  };

  const finish = () => {
    setDragging(null);
    setDrop(null);
  };
  const point = (spot: SceneSpot) => setDrop((old) => (old?.chapterId === spot.chapterId && old.index === spot.index ? old : spot));
  const land = () => {
    if (dragging && drop) studio.moveScene(dragging, drop);
    finish();
  };
  const pick = (label: string, value: string | undefined, options: { id: string; label: string }[], onPick: (id: string | undefined) => void) => (
    <label className="field-inline small">
      {label}
      <select value={value ?? ""} onChange={(event) => onPick(event.target.value || undefined)}>
        <option value="">All</option>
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
        {lines.length > 0 && pick("Plotline", active.line, lines.map((line) => ({ id: line.id, label: line.name || "Untitled" })), (line) => setFilter((old) => ({ ...old, line })))}
        {povs.length > 0 && pick("POV", active.pov, povs.map((entry) => ({ id: entry.id, label: entry.name.trim() || "Unnamed" })), (pov) => setFilter((old) => ({ ...old, pov })))}
        {pick("Status", active.status, [...SCENE_STATUSES, { id: "none", label: "Not set" }], (status) => setFilter((old) => ({ ...old, status })))}
        <label className="field-inline small">
          Color by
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
          {filtering ? `${count} of ${all.length}` : all.length} {all.length === 1 ? "scene" : "scenes"}
          {filtering && (
            <>
              {" · "}
              <button type="button" className="link-button" onClick={() => setFilter({})}>
                Show all
              </button>
            </>
          )}
        </span>
      </div>
      {filtering && !count && <p className="muted scene-board-empty">No scenes match.</p>}
      <div ref={row} className={`scene-board-acts ${flow}`}>
        {groups.map((group) => {
          const chapterIds = filtering ? group.chapterIds.filter((id) => shown(id).length) : group.chapterIds;
          if (!chapterIds.length) return null;
          return (
            <section key={group.id} className="scene-board-act" aria-label={group.title}>
              <h3>{group.title}</h3>
              <div className="scene-board-chapters">
                {chapterIds.map((id) => {
                  const chapter = project.chapters.find((item) => item.id === id);
                  if (!chapter) return null;
                  const here = shown(id);
                  const end = cards.get(id)?.at(-1);
                  const last = end ? end.index + 1 : 0;
                  return (
                    <div
                      key={id}
                      className={dragging && drop?.chapterId === id ? "scene-board-chapter over" : "scene-board-chapter"}
                      onDragOver={(event) => {
                        if (!dragging) return;
                        event.preventDefault();
                        point({ chapterId: id, index: last });
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        land();
                      }}
                    >
                      <button type="button" className="scene-board-title" title="Open this chapter" onClick={() => studio.selectChapter(id, { scroll: true })}>
                        {chapter.title || "Untitled chapter"}
                      </button>
                      <div className="scene-board-cards">
                        {here.map((card, at) => {
                          const side = drop?.chapterId !== id || !dragging ? "" : drop.index === card.index ? " drop-before" : at === here.length - 1 && drop.index > card.index ? " drop-after" : "";
                          return (
                            <Card
                              key={card.beat?.id ?? `${id}:${card.index}`}
                              project={project}
                              card={card}
                              color={colorOf(card)}
                              className={`${side}${dragging?.chapterId === id && dragging.index === card.index ? " dragging" : ""}`}
                              open={!!card.beat && open === card.beat.id}
                              onOpen={(beatId) => setOpen((old) => (old === beatId ? null : beatId))}
                              onDragStart={() => setDragging(card)}
                              onDragEnd={finish}
                              onOver={(after) => dragging && point({ chapterId: id, index: card.index + (after ? 1 : 0) })}
                              onDrop={land}
                              down={down}
                              groups={groups}
                              last={(chapterId) => (cards.get(chapterId)?.at(-1)?.index ?? -1) + 1}
                            />
                          );
                        })}
                        {!here.length && <p className="muted small scene-board-none">No scenes yet</p>}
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
  down,
  groups,
  last,
  onOpen,
  onDragStart,
  onDragEnd,
  onOver,
  onDrop,
}: {
  project: Project;
  card: SceneCard;
  color?: string;
  className: string;
  open: boolean;
  down: boolean;
  groups: TagGroup[];
  last: (chapterId: string) => number;
  onOpen: (beatId: string) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onOver: (after: boolean) => void;
  onDrop: () => void;
}) {
  const studio = useStudio();
  const { chapterId, index, beat } = card;
  const { pov, place, cast } = beat ? sceneEntries(project, beat) : { pov: undefined, place: undefined, cast: [] };
  const others = cast.filter((entry) => entry.id !== pov?.id).map((entry) => entry.name.trim() || "Unnamed");
  const status = SCENE_STATUSES.find((item) => item.id === beat?.scene?.status);
  const lines = sceneLines(project, chapterId, beat);
  const where = [place?.name.trim(), beat?.scene?.when?.trim()].filter(Boolean).join(" · ");
  return (
    <article
      className={`scene-card${open ? " open" : ""}${className}`}
      style={{ "--card": color ?? "var(--line)" } as CSSProperties}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", beat?.text || card.opening);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onDragOver={(event) => {
        event.preventDefault();
        event.stopPropagation();
        const box = event.currentTarget.getBoundingClientRect();
        onOver(down ? event.clientY > box.top + box.height / 2 : event.clientX > box.left + box.width / 2);
      }}
      onDrop={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onDrop();
      }}
    >
      <textarea
        aria-label={`Scene ${index + 1}`}
        placeholder={card.opening ? `“${card.opening}”` : "What happens"}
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
          {pov && <strong>{pov.name.trim() || "Unnamed"}</strong>}
          {others.length > 0 && <span>{pov ? ` with ${others.join(", ")}` : others.join(", ")}</span>}
        </p>
      )}
      {where && <p className="muted small">{where}</p>}
      <footer>
        {status && <span className="scene-card-status">{status.label}</span>}
        {lines.map((line) => (
          <i key={line.id} className="scene-card-line" style={{ background: line.hex }} title={line.name || "Untitled"} />
        ))}
        <span className="muted small">{card.words ? `${card.words.toLocaleString()} words` : ""}</span>
        <button
          type="button"
          className="ghost small"
          aria-expanded={open}
          onClick={() => {
            if (beat) return onOpen(beat.id);
            // A scene that has only been written gets its beat when there is something to keep in it.
            const made = withBeat(project, chapterId, index);
            studio.changeProject(() => made.project, { label: "scene details" });
            onOpen(made.beatId);
          }}
        >
          Details
        </button>
      </footer>
      {open && beat && (
        <>
          <ScenePanel project={project} chapterId={chapterId} beat={beat} />
          <label className="scene-field scene-card-move">
            <span>Move to the end of</span>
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
                      {project.chapters.find((chapter) => chapter.id === id)?.title || "Untitled chapter"}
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
