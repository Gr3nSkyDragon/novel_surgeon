import { useEffect, useRef, useState } from "react";
import {
  addAct,
  addBeat,
  addColorTag,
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
  tagGroups,
  type TagGroup,
  showBeat,
  updateBeat,
  updateColorTag,
} from "../model/project";
import { writtenScenes } from "../model/beats";
import { AutofillButton } from "./AutofillDialog";
import { SceneCards } from "./SceneCards";
import { SceneLine, ScenePanel } from "./SceneDetails";
import { cachedWordCount } from "../model/wordcache";
import { inkForPaper } from "../model/types";
import { CloseIcon } from "./Icons";
import { TagPicker } from "./TagPicker";
import { useStudio } from "../state/studio";
import { useDragScroll } from "./dragScroll";
import { ColorField } from "./fields";
import { OutlineDialog } from "./OutlineDialog";
import { phoneOutlineCount, setPhoneOutline, usePhoneOutline } from "../state/phoneOutline";
import { keepSettings } from "../state/keptSettings";

type DragItem = { kind: "chapter" | "section"; id: string };
type DropSpot = { kind: "chapter"; actId: string; index: number } | { kind: "act"; index: number };

export function OutlineView() {
  const studio = useStudio();
  const project = studio.project;
  const [tagsOpen, setTagsOpen] = useState(false);
  /** The beat whose scene details are open: one at a time, so the outline stays an outline. */
  const [sceneOpen, setSceneOpen] = useState<string | null>(null);
  const toggleScene = (beatId: string) => setSceneOpen((old) => (old === beatId ? null : beatId));
  const [fromOutline, setFromOutline] = useState(false);
  const fromPhone = usePhoneOutline();
  const [cards, setCards] = useState(() => localStorage.getItem("novel-surgeon.outlineCards") === "on");
  /** Index cards for every scene instead of every chapter. */
  const [scenes, setScenes] = useState(() => localStorage.getItem("novel-surgeon.outlineScenes") === "on");
  /** Chapters shown under their tags instead of their acts. Only the view changes: the acts stay as they are. */
  const [byTags, setByTags] = useState(() => localStorage.getItem("novel-surgeon.outlineByTags") === "on");
  const [cardFlow, setCardFlow] = useState<"across" | "down">(() => (localStorage.getItem("novel-surgeon.outlineCardFlow") === "down" ? "down" : "across"));
  const drag = useRef<DragItem | null>(null);
  const dropRef = useRef<DropSpot | null>(null);
  const [drop, setDrop] = useState<DropSpot | null>(null);
  const [dragging, setDragging] = useState<DragItem | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const actRow = useRef<HTMLDivElement>(null);
  /** Index cards in vertical rows: each act is a column of its cards, and the acts stand side by side. */
  const columns = cards && cardFlow === "down";
  useDragScroll(scroller, dragging !== null, { topCover: toolbar });
  useDragScroll(actRow, dragging !== null && columns, { axis: "x" });
  /** The act new chapters go into: the last one worked in, so a click or a rename anywhere in an act chooses it. */
  const [chosenAct, setChosenAct] = useState<string | null>(null);
  const knownActs = useRef<Set<string> | null>(null);
  const actIds = project?.acts.map((act) => act.id).join(" ") ?? "";

  // A newly added act is where the next chapters are meant to go.
  useEffect(() => {
    const ids = actIds ? actIds.split(" ") : [];
    const fresh = knownActs.current ? ids.filter((id) => !knownActs.current!.has(id)) : [];
    if (fresh.length === 1) setChosenAct(fresh[0]);
    knownActs.current = new Set(ids);
  }, [actIds]);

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
  // Until one is chosen, the act of the chapter that is open, or else the last act.
  const activeAct =
    project.acts.find((act) => act.id === chosenAct) ??
    project.acts.find((act) => studio.activeChapterId && act.chapterIds.includes(studio.activeChapterId)) ??
    project.acts[project.acts.length - 1];
  const groups: TagGroup[] = byTags ? tagGroups(project) : project.acts;
  const addChapter = () => {
    const id = studio.createChapter(undefined, activeAct?.id);
    if (activeAct) setChosenAct(activeAct.id);
    if (id) requestAnimationFrame(() => document.querySelector(`[data-outline-chapter="${id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const rowToggle = (
    <div className="segmented" role="group" aria-label="Card rows">
      <button
        type="button"
        className={cardFlow === "across" ? "on" : ""}
        onClick={() => {
          setCardFlow("across");
          localStorage.setItem("novel-surgeon.outlineCardFlow", "across");
      keepSettings();
        }}
      >
        Horizontal rows
      </button>
      <button
        type="button"
        className={cardFlow === "down" ? "on" : ""}
        onClick={() => {
          setCardFlow("down");
          localStorage.setItem("novel-surgeon.outlineCardFlow", "down");
      keepSettings();
        }}
      >
        Vertical rows
      </button>
    </div>
  );
  return (
    <div className="outline" ref={scroller}>
      {/* The toolbar and the tag editor stay at the top of the screen while the outline scrolls. */}
      <div className="outline-top" ref={toolbar}>
      <div className="outline-tools">
        <button type="button" disabled={byTags} title={byTags ? "Turn off Group by tags to show acts" : undefined} onClick={() => studio.changeProject((current) => addAct(current, "New act"))}>
          Add act
        </button>
        <button type="button" onClick={addChapter} title={activeAct ? `Add chapter at the end of “${activeAct.title}”` : undefined}>
          Add chapter
        </button>
        <button type="button" onClick={() => setFromOutline(true)} title="Create or update acts and chapters from an outline or a story structure">
          From an outline
        </button>
        <AutofillButton label="From the manuscript" />
        <button type="button" onClick={() => setTagsOpen((open) => !open)}>
          Edit tags
        </button>
        <button
          type="button"
          className={byTags ? "on" : ""}
          aria-pressed={byTags}
          title={byTags ? "Back to the acts" : "Show chapters by tag. Your acts don’t change."}
          onClick={() => {
            const next = !byTags;
            setByTags(next);
            localStorage.setItem("novel-surgeon.outlineByTags", next ? "on" : "off");
            keepSettings();
          }}
        >
          Group by tags
        </button>
        <button
          type="button"
          className={cards ? "on" : ""}
          aria-pressed={cards}
          onClick={() => {
            const next = !cards;
            setCards(next);
            localStorage.setItem("novel-surgeon.outlineCards", next ? "on" : "off");
            keepSettings();
          }}
        >
          Index cards
        </button>
        {cards && (
          <div className="segmented" role="group" aria-label="A card for each">
            {[false, true].map((on) => (
              <button
                key={String(on)}
                type="button"
                className={scenes === on ? "on" : ""}
                aria-pressed={scenes === on}
                onClick={() => {
                  setScenes(on);
                  localStorage.setItem("novel-surgeon.outlineScenes", on ? "on" : "off");
                  keepSettings();
                }}
              >
                {on ? "Scenes" : "Chapters"}
              </button>
            ))}
          </div>
        )}
        {cards && !scenes && rowToggle}
        {!(cards && scenes) && <span>{order.reduce((sum, id) => sum + cachedWordCount(studio.texts[id] ?? ""), 0).toLocaleString()} words</span>}
      </div>
      {tagsOpen && (
        <div className="tag-manager" role="region" aria-label="Edit tags">
          <div className="tag-manager-head">
            <h3>Tags</h3>
            <button type="button" className="icon-button" aria-label="Close the tags" title="Close" onClick={() => setTagsOpen(false)}>
              <CloseIcon />
            </button>
          </div>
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
              <ColorField
                label={`${tag.name || "Tag"} color`}
                value={tag.hex}
                onChange={(hex) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex }), { label: "tag color", coalesce: `taghex:${tag.id}` })
                }
              />
              <button type="button" onClick={() => studio.changeProject((current) => removeColorTag(current, tag.id))}>
                Remove
              </button>
            </div>
          ))}
          <div className="tag-manager-foot">
            <button type="button" onClick={() => studio.changeProject((current) => addColorTag(current, "New tag", "#7c6f64"))}>
              Add a tag
            </button>
            <button type="button" className="primary" onClick={() => setTagsOpen(false)}>
              Done
            </button>
          </div>
        </div>
      )}
      </div>
      {fromOutline && <OutlineDialog onClose={() => setFromOutline(false)} />}
      {fromPhone && <OutlineDialog key={phoneOutlineCount()} from={fromPhone} onClose={() => setPhoneOutline(null)} />}
      {cards && scenes && <SceneCards groups={groups} flow={cardFlow} scroller={scroller} topCover={toolbar} tools={rowToggle} />}
      {!(cards && scenes) && (
      <div ref={actRow} className={columns ? "outline-acts columns" : "outline-acts"}>
      {groups.map((act, actIndex) => (
        <div key={act.id} className="outline-act-slot">
          {drop?.kind === "act" && drop.index === actIndex && <div className="drop-line" aria-hidden="true" />}
        <section
          className={["act", !byTags && act.id === activeAct?.id ? "active-act" : "", dragging?.kind === "section" && dragging.id === act.id ? "dragging" : ""].filter(Boolean).join(" ")}
          aria-label={act.title}
          onPointerDown={byTags ? undefined : () => setChosenAct(act.id)}
          onFocus={byTags ? undefined : () => setChosenAct(act.id)}
          onDragOver={(event) => {
            if (byTags) return;
            event.preventDefault();
            const item = drag.current;
            if (!item) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const after = columns ? event.clientX > rect.left + rect.width / 2 : event.clientY > rect.top + rect.height / 2;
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
          {byTags ? (
            <div className="section-head tag-group-head">
              <span className="tag-splash" style={{ background: act.hex ?? "transparent" }} aria-hidden="true" />
              <h3>{act.title}</h3>
              <span className="muted small">
                {act.chapterIds.length} {act.chapterIds.length === 1 ? "chapter" : "chapters"}
              </span>
            </div>
          ) : (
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
              <TitleInput
                className="act-title"
                aria-label="Act name"
                value={act.title}
                placeholder="Act name"
                onCommit={(title) => studio.changeProject((current) => renameAct(current, act.id, title), { label: "act rename", coalesce: `act:${act.id}` })}
              />
              {act.id === activeAct?.id ? (
                <span className="act-active-badge">New chapters go here</span>
              ) : (
                <button type="button" className="ghost small" onClick={() => setChosenAct(act.id)}>
                  Add new chapters here
                </button>
              )}
              <button
                type="button"
                disabled={project.acts.length <= 1}
                onClick={() => studio.changeProject((current) => removeAct(current, act.id))}
              >
                Remove
              </button>
            </div>
          )}
          <div className={cards ? `outline-cards ${cardFlow}` : undefined}>
          {act.chapterIds.map((id, chapterIndex) => {
            const chapter = project.chapters.find((item) => item.id === id);
            if (!chapter) return null;
            const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
            if (cards) {
              return (
                <div key={id}>
                  {drop?.kind === "chapter" && drop.actId === act.id && drop.index === chapterIndex && (
                    <div className="drop-line" aria-hidden="true" />
                  )}
                  <article
                    data-outline-chapter={id}
                    className={dragging?.kind === "chapter" && dragging.id === id ? "index-card dragging" : "index-card"}
                    style={{ borderTopColor: tag?.hex ?? "var(--line)" }}
                    draggable={!byTags}
                    onDragStart={() => {
                      const item = { kind: "chapter" as const, id };
                      drag.current = item;
                      setDragging(item);
                    }}
                    onDragEnd={finishDrag}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      const item = drag.current;
                      if (!item || item.kind !== "chapter") return;
                      const rect = event.currentTarget.getBoundingClientRect();
                      const after = cardFlow === "down" ? event.clientY > rect.top + rect.height / 2 : event.clientX > rect.left + rect.width / 2;
                      showDrop({ kind: "chapter", actId: act.id, index: after ? chapterIndex + 1 : chapterIndex });
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                      const item = drag.current;
                      const spot = dropRef.current;
                      if (item?.kind === "chapter" && spot?.kind === "chapter") {
                        studio.changeProject((current) => placeChapterAt(current, item.id, spot.actId, spot.index));
                      }
                      finishDrag();
                    }}
                  >
                    <TagPicker
                      tag={tag}
                      tags={project.colorTags}
                      label={chapter.title}
                      onPick={(tagId) => studio.changeProject((current) => setChapterColor(current, id, tagId), { label: "chapter tag" })}
                      onEditTags={() => setTagsOpen(true)}
                    />
                    <TitleInput
                      aria-label="Chapter title"
                      value={chapter.title}
                      placeholder="Chapter title"
                      onCommit={(title) =>
                        studio.changeProject((current) => renameChapter(current, id, title), { label: "chapter rename", coalesce: `rename:${id}` })
                      }
                    />
                    <textarea
                      aria-label="Synopsis"
                      placeholder="Synopsis"
                      value={chapter.synopsis}
                      onChange={(event) => studio.changeProject((current) => setSynopsis(current, id, event.target.value), { label: "synopsis", coalesce: `syn:${id}` })}
                    />
                    <span className="muted small">{cachedWordCount(studio.texts[id] ?? "").toLocaleString()} words</span>
                  </article>
                </div>
              );
            }
            return (
              <div key={id}>
                {drop?.kind === "chapter" && drop.actId === act.id && drop.index === chapterIndex && (
                  <div className="drop-line" aria-hidden="true" />
                )}
              <div
                data-outline-chapter={id}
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
                {/* Grouped by tags, the order is the book's own, so there is nothing to move here. */}
                <div className="chapter-arrows" style={byTags ? { visibility: "hidden" } : undefined}>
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
                  <TagPicker
                    tag={tag}
                    tags={project.colorTags}
                    label={chapter.title}
                    onPick={(tagId) => studio.changeProject((current) => setChapterColor(current, id, tagId), { label: "chapter tag" })}
                    onEditTags={() => setTagsOpen(true)}
                  />
                  <TitleInput
                    aria-label="Chapter title"
                    value={chapter.title}
                    placeholder="Chapter title"
                    onCommit={(title) =>
                      studio.changeProject((current) => renameChapter(current, id, title), { label: "chapter rename", coalesce: `rename:${id}` })
                    }
                  />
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
                  {chapter.beats.map((beat, scene) => {
                    const written = writtenScenes(studio.texts[id] ?? "")[scene] === true;
                    return (
                      <div key={beat.id} className="beat-scene">
                        {/* Each beat is a scene of its own, so a scene break comes between them, as in the chapter. */}
                        {scene > 0 && (
                          <div className="beat-break" aria-hidden="true">
                            * * *
                          </div>
                        )}
                        <div className="beat-row">
                          <input
                            aria-label={`Beat ${scene + 1}`}
                            value={beat.text}
                            onChange={(event) =>
                              studio.changeProject((current) => updateBeat(current, id, beat.id, event.target.value), { label: "beat", coalesce: `beat:${beat.id}` })
                            }
                          />
                          {written ? (
                            <span className="beat-written muted small" title={`Scene ${scene + 1} of this chapter has words in it`}>
                              Written
                            </span>
                          ) : (
                            <label className="beat-show" title={`Show this beat in scene ${scene + 1} of the chapter until you write it`}>
                              <input
                                type="checkbox"
                                checked={beat.show === true}
                                onChange={(event) =>
                                  studio.changeProject((current) => showBeat(current, id, beat.id, event.target.checked), { label: event.target.checked ? "showing a beat" : "hiding a beat" })
                                }
                              />{" "}
                              Show in chapter
                            </label>
                          )}
                          <button type="button" className="ghost small" aria-expanded={sceneOpen === beat.id} title="POV, place, who is there, when, and status" onClick={() => toggleScene(beat.id)}>
                            Details
                          </button>
                          <button type="button" onClick={() => studio.changeProject((current) => removeBeat(current, id, beat.id))}>
                            Delete beat
                          </button>
                        </div>
                        <SceneLine project={project} beat={beat} open={sceneOpen === beat.id} onToggle={() => toggleScene(beat.id)} />
                        {sceneOpen === beat.id && <ScenePanel project={project} chapterId={id} beat={beat} />}
                      </div>
                    );
                  })}
                  <button type="button" onClick={() => studio.changeProject((current) => addBeat(current, id))}>
                    Add beat
                  </button>
                </div>
              </article>
              </div>
              </div>
            );
          })}
          </div>
          {drop?.kind === "chapter" && drop.actId === act.id && drop.index === act.chapterIds.length && (
            <div className="drop-line" aria-hidden="true" />
          )}
        </section>
        </div>
      ))}
      {drop?.kind === "act" && drop.index === groups.length && <div className="drop-line" aria-hidden="true" />}
      </div>
      )}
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

/**
 * A name box that keeps exactly what is typed (spaces, an empty box) while it
 * has focus. Each non-empty change is saved straight away; leaving the box
 * shows the saved name again, so clearing it and walking away keeps the old one.
 */
function TitleInput({
  value,
  onCommit,
  className,
  placeholder,
  "aria-label": ariaLabel,
}: {
  value: string;
  onCommit: (title: string) => void;
  className?: string;
  placeholder?: string;
  "aria-label": string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      className={className}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(event) => {
        const next = event.target.value;
        setDraft(next);
        if (next.trim() && next.trim() !== value) onCommit(next.trim());
      }}
      onBlur={() => setDraft(null)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        if (event.key === "Escape") {
          setDraft(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
}
