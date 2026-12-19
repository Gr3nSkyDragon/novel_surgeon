import { useRef, useState } from "react";
import {
  addAct,
  addBeat,
  addColorTag,
  groupByColor,
  manuscriptOrder,
  moveAct,
  moveChapter,
  placeActAt,
  placeChapterAt,
  removeAct,
  removeBeat,
  removeColorTag,
  renameAct,
  renameChapter,
  setChapterColor,
  setSynopsis,
  updateBeat,
  updateColorTag,
} from "../model/project";
import { cachedWordCount } from "../model/wordcache";
import { inkForPaper } from "../model/types";
import { useStudio } from "../state/studio";

type DragItem = { kind: "chapter" | "section"; id: string };
type DropSpot = { kind: "chapter"; actId: string; index: number } | { kind: "act"; index: number };

export function OutlineView() {
  const studio = useStudio();
  const project = studio.project;
  const [tagsOpen, setTagsOpen] = useState(false);
  const drag = useRef<DragItem | null>(null);
  const dropRef = useRef<DropSpot | null>(null);
  const [drop, setDrop] = useState<DropSpot | null>(null);
  const [dragging, setDragging] = useState<DragItem | null>(null);

  function showDrop(next: DropSpot) {
    const current = dropRef.current;
    if (
      current &&
      current.kind === next.kind &&
      current.index === next.index &&
      (current.kind === "act" || (next.kind === "chapter" && current.actId === next.actId))
    ) {
      return;
    }
    dropRef.current = next;
    setDrop(next);
  }

  function finishDrag() {
    drag.current = null;
    dropRef.current = null;
    setDragging(null);
    setDrop(null);
  }
  if (!project) return null;
  const order = manuscriptOrder(project);
  return (
    <div className="outline">
      <div className="outline-tools">
        <button type="button" onClick={() => studio.changeProject((current) => addAct(current, "New act"))}>
          Add act
        </button>
        <button type="button" onClick={() => studio.createChapter()}>Add chapter</button>
        <button type="button" onClick={() => setTagsOpen((open) => !open)}>
          Edit tags
        </button>
        <button type="button" onClick={() => studio.changeProject(groupByColor)}>
          Group by tags
        </button>
        <span>{order.reduce((sum, id) => sum + cachedWordCount(studio.texts[id] ?? ""), 0).toLocaleString()} words</span>
      </div>
      {tagsOpen && (
        <div className="tag-manager">
          {project.colorTags.map((tag) => (
            <div key={tag.id} className="tag-row">
              <span className="tag-splash" style={{ background: tag.hex, color: inkForPaper(tag.hex) }} aria-hidden="true" />
              <input
                aria-label={`${tag.name || "Tag"} name`}
                value={tag.name}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { name: event.target.value }), { label: "tag rename", coalesce: `tag:${tag.id}` })
                }
                onBlur={(event) => {
                  if (!event.target.value.trim()) {
                    studio.changeProject((current) => updateColorTag(current, tag.id, { name: "New tag" }));
                  }
                }}
              />
              <input
                aria-label={`${tag.name || "Tag"} color`}
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(tag.hex) ? tag.hex : "#888888"}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex: event.target.value }), { label: "tag colour", coalesce: `taghex:${tag.id}` })
                }
              />
              <input
                aria-label={`${tag.name || "Tag"} hex`}
                value={tag.hex}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex: event.target.value }), { label: "tag colour", coalesce: `taghex:${tag.id}` })
                }
              />
              <button type="button" onClick={() => studio.changeProject((current) => removeColorTag(current, tag.id))}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" onClick={() => studio.changeProject((current) => addColorTag(current, "New tag", "#7c6f64"))}>
            Add a tag
          </button>
        </div>
      )}
      {project.acts.map((act, actIndex) => (
        <div key={act.id}>
          {drop?.kind === "act" && drop.index === actIndex && <div className="drop-line" aria-hidden="true" />}
        <section
          className={dragging?.kind === "section" && dragging.id === act.id ? "act dragging" : "act"}
          onDragOver={(event) => {
            event.preventDefault();
            const item = drag.current;
            if (!item) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const after = event.clientY > rect.top + rect.height / 2;
            if (item.kind === "section") showDrop({ kind: "act", index: after ? actIndex + 1 : actIndex });
            else showDrop({ kind: "chapter", actId: act.id, index: act.chapterIds.length });
          }}
          onDrop={(event) => {
            event.preventDefault();
            const item = drag.current;
            const spot = dropRef.current;
            if (!item || !spot) {
              finishDrag();
              return;
            }
            if (item.kind === "section" && spot.kind === "act") {
              studio.changeProject((current) => placeActAt(current, item.id, spot.index));
            } else if (item.kind === "chapter" && spot.kind === "chapter") {
              studio.changeProject((current) => placeChapterAt(current, item.id, spot.actId, spot.index));
            }
            finishDrag();
          }}
        >
          <div className="section-head">
            <ReorderButtons
              label={act.title}
              onUp={() => studio.changeProject((current) => moveAct(current, act.id, -1))}
              onDown={() => studio.changeProject((current) => moveAct(current, act.id, 1))}
              onDragStart={() => {
                const item = { kind: "section" as const, id: act.id };
                drag.current = item;
                setDragging(item);
              }}
              onDragEnd={finishDrag}
            />
            <input
              className="act-title"
              aria-label="Act name"
              value={act.title}
              onChange={(event) => studio.changeProject((current) => renameAct(current, act.id, event.target.value), { label: "act rename", coalesce: `act:${act.id}` })}
            />
            <button
              type="button"
              disabled={project.acts.length <= 1}
              onClick={() => studio.changeProject((current) => removeAct(current, act.id))}
            >
              Remove
            </button>
          </div>
          {act.chapterIds.map((id, chapterIndex) => {
            const chapter = project.chapters.find((item) => item.id === id);
            if (!chapter) return null;
            const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
            return (
              <div key={id}>
                {drop?.kind === "chapter" && drop.actId === act.id && drop.index === chapterIndex && (
                  <div className="drop-line" aria-hidden="true" />
                )}
              <div
                className={dragging?.kind === "chapter" && dragging.id === id ? "outline-chapter dragging" : "outline-chapter"}
                onDragOver={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const item = drag.current;
                  if (!item) return;
                  if (item.kind === "section") {
                    const rect = event.currentTarget.closest("section")?.getBoundingClientRect();
                    const after = rect ? event.clientY > rect.top + rect.height / 2 : false;
                    showDrop({ kind: "act", index: after ? actIndex + 1 : actIndex });
                    return;
                  }
                  const rect = event.currentTarget.getBoundingClientRect();
                  const after = event.clientY > rect.top + rect.height / 2;
                  showDrop({ kind: "chapter", actId: act.id, index: after ? chapterIndex + 1 : chapterIndex });
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const item = drag.current;
                  const spot = dropRef.current;
                  if (item?.kind === "chapter" && spot?.kind === "chapter") {
                    studio.changeProject((current) => placeChapterAt(current, item.id, spot.actId, spot.index));
                  } else if (item?.kind === "section" && spot?.kind === "act") {
                    studio.changeProject((current) => placeActAt(current, item.id, spot.index));
                  }
                  finishDrag();
                }}
              >
                <div className="chapter-arrows">
                  <button
                    type="button"
                    aria-label={`Move ${chapter.title} up`}
                    onClick={() => studio.changeProject((current) => moveChapter(current, id, -1))}
                  >
                    ↑
                  </button>
                  <DragHandle
                    label={chapter.title}
                    onDragStart={() => {
                      const item = { kind: "chapter" as const, id };
                      drag.current = item;
                      setDragging(item);
                    }}
                    onDragEnd={finishDrag}
                  />
                  <button
                    type="button"
                    aria-label={`Move ${chapter.title} down`}
                    onClick={() => studio.changeProject((current) => moveChapter(current, id, 1))}
                  >
                    ↓
                  </button>
                </div>
              <article
                className="chapter-card"
                style={{ borderLeftColor: tag?.hex ?? "var(--line)" }}
              >
                <div className="chapter-row">
                  <span className="tag-splash" style={{ background: tag?.hex ?? "transparent", color: tag ? inkForPaper(tag.hex) : "var(--muted)" }}>
                    {tag?.name ?? "No tag"}
                  </span>
                  <input
                    aria-label="Chapter title"
                    value={chapter.title}
                    onChange={(event) =>
                      studio.changeProject((current) => renameChapter(current, id, event.target.value), { label: "chapter rename", coalesce: `rename:${id}` })
                    }
                  />
                  <select
                    aria-label="Tag"
                    value={chapter.colorTagId ?? ""}
                    onChange={(event) =>
                      studio.changeProject((current) => setChapterColor(current, id, event.target.value || null))
                    }
                  >
                    <option value="">No tag</option>
                    {project.colorTags.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </select>
                  <span>{cachedWordCount(studio.texts[id] ?? "").toLocaleString()}</span>
                  <button type="button" onClick={() => studio.deleteChapter(id)}>
                    Remove
                  </button>
                </div>
                <textarea
                  aria-label="Synopsis"
                  placeholder="Synopsis"
                  value={chapter.synopsis}
                  onChange={(event) => studio.changeProject((current) => setSynopsis(current, id, event.target.value), { label: "synopsis", coalesce: `syn:${id}` })}
                />
                <div className="beats">
                  {chapter.beats.map((beat) => (
                    <div key={beat.id} className="beat-row">
                      <input
                        aria-label="Beat"
                        value={beat.text}
                        onChange={(event) =>
                          studio.changeProject((current) => updateBeat(current, id, beat.id, event.target.value), { label: "beat", coalesce: `beat:${beat.id}` })
                        }
                      />
                      <button type="button" onClick={() => studio.changeProject((current) => removeBeat(current, id, beat.id))}>
                        Delete beat
                      </button>
                    </div>
                  ))}
                  <button type="button" onClick={() => studio.changeProject((current) => addBeat(current, id))}>
                    Add beat
                  </button>
                </div>
              </article>
              </div>
              </div>
            );
          })}
          {drop?.kind === "chapter" && drop.actId === act.id && drop.index === act.chapterIds.length && (
            <div className="drop-line" aria-hidden="true" />
          )}
        </section>
        </div>
      ))}
      {drop?.kind === "act" && drop.index === project.acts.length && <div className="drop-line" aria-hidden="true" />}
    </div>
  );
}

function ReorderButtons({
  label,
  onUp,
  onDown,
  onDragStart,
  onDragEnd,
}: {
  label: string;
  onUp: () => void;
  onDown: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  return (
    <div className="reorder">
      <button type="button" aria-label={`Move ${label} up`} onClick={onUp}>
        ↑
      </button>
      <DragHandle label={label} onDragStart={onDragStart} onDragEnd={onDragEnd} />
      <button type="button" aria-label={`Move ${label} down`} onClick={onDown}>
        ↓
      </button>
    </div>
  );
}

function DragHandle({
  label,
  onDragStart,
  onDragEnd,
}: {
  label: string;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  return (
    <span
      className="drag-handle"
      role="button"
      tabIndex={0}
      aria-label={`Drag ${label}`}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", label);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
    >
      ⋮⋮
    </span>
  );
}
