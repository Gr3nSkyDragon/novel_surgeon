import { useRef, useState } from "react";
import {
  addAct,
  addBeat,
  addColorTag,
  groupByColor,
  manuscriptOrder,
  moveAct,
  moveChapter,
  placeAct,
  placeChapter,
  removeBeat,
  removeColorTag,
  renameAct,
  renameChapter,
  setChapterColor,
  setSynopsis,
  updateBeat,
  updateColorTag,
} from "../model/project";
import { wordCount } from "../model/markdown";
import { inkForPaper } from "../model/types";
import { useStudio } from "../state/studio";

type DragItem = { kind: "chapter" | "section"; id: string };

export function OutlineView() {
  const studio = useStudio();
  const project = studio.project;
  const [tagsOpen, setTagsOpen] = useState(false);
  const drag = useRef<DragItem | null>(null);
  if (!project) return null;
  const order = manuscriptOrder(project);
  return (
    <div className="outline">
      <div className="outline-tools">
        <button type="button" onClick={() => studio.createChapter()}>Add chapter</button>
        <button type="button" onClick={() => studio.changeProject((current) => addAct(current, "New section"))}>
          Add section
        </button>
        <button type="button" onClick={() => setTagsOpen((open) => !open)}>
          Edit tags
        </button>
        <button type="button" onClick={() => studio.changeProject(groupByColor)}>
          Group by tags
        </button>
        <span>{order.reduce((sum, id) => sum + wordCount(studio.texts[id] ?? ""), 0).toLocaleString()} words</span>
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
                  studio.changeProject((current) => updateColorTag(current, tag.id, { name: event.target.value }))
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
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex: event.target.value }))
                }
              />
              <input
                aria-label={`${tag.name || "Tag"} hex`}
                value={tag.hex}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex: event.target.value }))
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
        <section
          key={act.id}
          className="act"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const item = drag.current;
            if (!item) return;
            if (item.kind === "section") {
              studio.changeProject((current) => placeAct(current, item.id, actIndex));
            } else {
              studio.changeProject((current) => placeChapter(current, item.id, act.id, act.chapterIds.length));
            }
            drag.current = null;
          }}
        >
          <div className="section-head">
            <ReorderButtons
              label={act.title}
              onUp={() => studio.changeProject((current) => moveAct(current, act.id, -1))}
              onDown={() => studio.changeProject((current) => moveAct(current, act.id, 1))}
              onDragStart={() => {
                drag.current = { kind: "section", id: act.id };
              }}
            />
            <input
              className="act-title"
              aria-label="Section name"
              value={act.title}
              onChange={(event) => studio.changeProject((current) => renameAct(current, act.id, event.target.value))}
            />
          </div>
          {act.chapterIds.map((id, chapterIndex) => {
            const chapter = project.chapters.find((item) => item.id === id);
            if (!chapter) return null;
            const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
            return (
              <article
                key={id}
                className="chapter-card"
                style={{ borderLeftColor: tag?.hex ?? "var(--line)" }}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const item = drag.current;
                  if (item?.kind === "chapter") {
                    studio.changeProject((current) => placeChapter(current, item.id, act.id, chapterIndex));
                  } else if (item?.kind === "section") {
                    studio.changeProject((current) => placeAct(current, item.id, actIndex));
                  }
                  drag.current = null;
                }}
              >
                <div className="chapter-row">
                  <ReorderButtons
                    label={chapter.title}
                    onUp={() => studio.changeProject((current) => moveChapter(current, id, -1))}
                    onDown={() => studio.changeProject((current) => moveChapter(current, id, 1))}
                    onDragStart={() => {
                      drag.current = { kind: "chapter", id };
                    }}
                  />
                  <span className="tag-splash" style={{ background: tag?.hex ?? "transparent", color: tag ? inkForPaper(tag.hex) : "var(--muted)" }}>
                    {tag?.name ?? "No tag"}
                  </span>
                  <input
                    aria-label="Chapter title"
                    value={chapter.title}
                    onChange={(event) =>
                      studio.changeProject((current) => renameChapter(current, id, event.target.value))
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
                  <span>{wordCount(studio.texts[id] ?? "").toLocaleString()}</span>
                  <button type="button" onClick={() => studio.deleteChapter(id)}>
                    Remove
                  </button>
                </div>
                <textarea
                  aria-label="Synopsis"
                  placeholder="Synopsis"
                  value={chapter.synopsis}
                  onChange={(event) => studio.changeProject((current) => setSynopsis(current, id, event.target.value))}
                />
                <div className="beats">
                  {chapter.beats.map((beat) => (
                    <div key={beat.id} className="beat-row">
                      <input
                        aria-label="Beat"
                        value={beat.text}
                        onChange={(event) =>
                          studio.changeProject((current) => updateBeat(current, id, beat.id, event.target.value))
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
            );
          })}
        </section>
      ))}
    </div>
  );
}

function ReorderButtons({
  label,
  onUp,
  onDown,
  onDragStart,
}: {
  label: string;
  onUp: () => void;
  onDown: () => void;
  onDragStart: () => void;
}) {
  return (
    <div className="reorder">
      <button type="button" aria-label={`Move ${label} up`} onClick={onUp}>
        ↑
      </button>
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
      >
        ⋮⋮
      </span>
      <button type="button" aria-label={`Move ${label} down`} onClick={onDown}>
        ↓
      </button>
    </div>
  );
}
