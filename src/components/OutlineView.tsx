import { t } from "../i18n";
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
import { chapterTurns } from "../model/pacing";
import { AutofillButton } from "./AutofillDialog";
import { SceneCards } from "./SceneCards";
import { SceneLine, ScenePanel } from "./SceneDetails";
import { cachedWordCount } from "../model/wordcache";
import { inkForPaper } from "../model/types";
import { CloseIcon } from "./Icons";
import { TagPicker } from "./TagPicker";
import { useStudio } from "../state/studio";
import { useDragScroll } from "./dragScroll";
import { insertBefore, placeAt, useDragSlide } from "./dragSlide";
import { ColorField } from "./fields";
import { typeWhereClicked } from "./cardText";
import { OutlineDialog } from "./OutlineDialog";
import { phoneOutlineCount, setPhoneOutline, usePhoneOutline } from "../state/phoneOutline";
import { keepSettings } from "../state/keptSettings";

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
  const scroller = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const actRow = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<DropSpot>(actRow, (id, spot, home) => {
    if (spot.kind === "act") studio.changeProject((current) => placeActAt(current, id, insertBefore(spot.index, home.index)));
    else studio.changeProject((current) => placeChapterAt(current, id, spot.actId, insertBefore(spot.index, home.kind === "chapter" && home.actId === spot.actId ? home.index : -1)));
  });
  const spot = slide.drag?.spot;
  /** Index cards in vertical rows: each act is a column of its cards, and the acts stand side by side. */
  const columns = cards && cardFlow === "down";
  useDragScroll(scroller, !!slide.drag, { topCover: toolbar });
  useDragScroll(actRow, !!slide.drag && columns, { axis: "x" });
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
  const turns = chapterTurns(project);
  const rowToggle = (
    <div className="segmented" role="group" aria-label={t("Card rows")}>
      <button
        type="button"
        className={cardFlow === "across" ? "on" : ""}
        onClick={() => {
          setCardFlow("across");
          localStorage.setItem("novel-surgeon.outlineCardFlow", "across");
      keepSettings();
        }}
      >
        {t("Horizontal rows")}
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
        {t("Vertical rows")}
      </button>
    </div>
  );
  return (
    <div className="outline" ref={scroller}>
      {/* The toolbar and the tag editor stay at the top of the screen while the outline scrolls. */}
      <div className="outline-top" ref={toolbar}>
      <div className="outline-tools">
        <button type="button" disabled={byTags} title={byTags ? t("Turn off Group by tags to show acts") : undefined} onClick={() => studio.changeProject((current) => addAct(current, t("New act")))}>
          {t("Add act")}
        </button>
        <button type="button" onClick={addChapter} title={activeAct ? t("Add chapter at the end of “{title}”", { title: activeAct.title }) : undefined}>
          {t("Add chapter")}
        </button>
        <button type="button" data-tour="from-outline" onClick={() => setFromOutline(true)} title={t("From an outline or a story structure")}>
          {t("From an outline")}
        </button>
        <AutofillButton label={t("From the manuscript")} />
        <button type="button" onClick={() => setTagsOpen((open) => !open)}>
          {t("Edit tags")}
        </button>
        <button
          type="button"
          className={byTags ? "on" : ""}
          data-tour="by-tags"
          aria-pressed={byTags}
          title={byTags ? t("Back to the acts") : t("Show chapters by tag. Your acts don’t change.")}
          onClick={() => {
            const next = !byTags;
            setByTags(next);
            localStorage.setItem("novel-surgeon.outlineByTags", next ? "on" : "off");
            keepSettings();
          }}
        >
          {t("Group by tags")}
        </button>
        <button
          type="button"
          data-tour="cards"
          className={cards ? "on" : ""}
          aria-pressed={cards}
          onClick={() => {
            const next = !cards;
            setCards(next);
            localStorage.setItem("novel-surgeon.outlineCards", next ? "on" : "off");
            keepSettings();
          }}
        >
          {t("Index cards")}
        </button>
        {cards && (
          <div className="segmented" role="group" aria-label={t("A card for each")}>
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
                {on ? t("Scenes") : t("Chapters")}
              </button>
            ))}
          </div>
        )}
        {cards && !scenes && rowToggle}
        {!(cards && scenes) && <span>{order.reduce((sum, id) => sum + cachedWordCount(studio.texts[id] ?? ""), 0).toLocaleString()}{" "}{t("words")}</span>}
      </div>
      {tagsOpen && (
        <div className="tag-manager" role="region" aria-label={t("Edit tags")}>
          <div className="tag-manager-head">
            <h3>{t("Tags")}</h3>
            <button type="button" className="icon-button" aria-label={t("Close the tags")} title={t("Close")} onClick={() => setTagsOpen(false)}>
              <CloseIcon />
            </button>
          </div>
          {project.colorTags.map((tag) => (
            <div key={tag.id} className="tag-row">
              <span className="tag-splash" style={{ background: tag.hex, color: inkForPaper(tag.hex) }} aria-hidden="true" />
              <input
                aria-label={t("{name} name", { name: tag.name || t("Tag") })}
                value={tag.name}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { name: event.target.value }), { label: t("tag rename"), coalesce: `tag:${tag.id}` })
                }
                onBlur={(event) => {
                  if (!event.target.value.trim()) {
                    studio.changeProject((current) => updateColorTag(current, tag.id, { name: t("New tag") }));
                  }
                }}
              />
              <ColorField
                label={t("{name} color", { name: tag.name || t("Tag") })}
                value={tag.hex}
                onChange={(hex) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex }), { label: t("tag color"), coalesce: `taghex:${tag.id}` })
                }
              />
              <button type="button" onClick={() => studio.changeProject((current) => removeColorTag(current, tag.id))}>
                {t("Remove")}
              </button>
            </div>
          ))}
          <div className="tag-manager-foot">
            <button type="button" onClick={() => studio.changeProject((current) => addColorTag(current, t("New tag"), "#7c6f64"))}>
              {t("Add a tag")}
            </button>
            <button type="button" className="primary" onClick={() => setTagsOpen(false)}>
              {t("Done")}
            </button>
          </div>
        </div>
      )}
      </div>
      {fromOutline && <OutlineDialog onClose={() => setFromOutline(false)} />}
      {fromPhone && <OutlineDialog key={phoneOutlineCount()} from={fromPhone} onClose={() => setPhoneOutline(null)} />}
      {cards && scenes && <SceneCards groups={groups} flow={cardFlow} scroller={scroller} topCover={toolbar} tools={rowToggle} />}
      {!(cards && scenes) && (
      <div
        ref={actRow}
        className={columns ? "outline-acts columns" : "outline-acts"}
        {...slide.area}
        onDragOver={(event) => {
          if (spot?.kind === "act") slide.over(event, { kind: "act", index: placeAt(event.currentTarget, ".act", event, columns ? "across" : "down") });
          else slide.area.onDragOver(event);
        }}
      >
      {slide.fill(groups, (act) => act.id, spot?.kind === "act" ? spot.index : null, (act, actIndex) => (
        <div key={act.id} className={`outline-act-slot${slide.away(act.id)}`} data-slide="">
        <section
          className={!byTags && act.id === activeAct?.id ? "act active-act" : "act"}
          aria-label={act.title}
          onPointerDown={byTags ? undefined : () => setChosenAct(act.id)}
          onFocus={byTags ? undefined : () => setChosenAct(act.id)}
          onDragOver={(event) => {
            if (spot?.kind === "chapter") slide.over(event, { kind: "chapter", actId: act.id, index: placeAt(event.currentTarget, "[data-outline-chapter]", event, cards && cardFlow === "across" ? "grid" : "down") });
          }}
        >
          {byTags ? (
            <div className="section-head tag-group-head">
              <span className="tag-splash" style={{ background: act.hex ?? "transparent" }} aria-hidden="true" />
              <h3>{act.title}</h3>
              <span className="muted small">
                {act.chapterIds.length} {act.chapterIds.length === 1 ? t("chapter") : t("chapters")}
              </span>
            </div>
          ) : (
          <div
            className="section-head"
            draggable
            onDragStart={(event) => slide.start(event, act.id, { kind: "act", index: actIndex }, { element: event.currentTarget.closest<HTMLElement>(".act")!, image: event.currentTarget })}
            onDragEnd={slide.cancel}
            onClick={typeWhereClicked}
          >
              <ReorderButtons
                label={act.title}
                onUp={() => studio.changeProject((current) => moveAct(current, act.id, -1))}
                onDown={() => studio.changeProject((current) => moveAct(current, act.id, 1))}
              />
              <TitleInput
                className="act-title card-text"
                aria-label={t("Act name")}
                value={act.title}
                placeholder={t("Act name")}
                onCommit={(title) => studio.changeProject((current) => renameAct(current, act.id, title), { label: t("act rename"), coalesce: `act:${act.id}` })}
              />
              {act.id === activeAct?.id ? (
                <span className="act-active-badge">{t("New chapters go here")}</span>
              ) : (
                <button type="button" className="ghost small" onClick={() => setChosenAct(act.id)}>
                  {t("Add new chapters here")}
                </button>
              )}
              <button
                type="button"
                disabled={project.acts.length <= 1}
                onClick={() => studio.changeProject((current) => removeAct(current, act.id))}
              >
                {t("Remove")}
              </button>
            </div>
          )}
          <div className={cards ? `outline-cards ${cardFlow}` : undefined}>
          {slide.fill(act.chapterIds, (id) => id, spot?.kind === "chapter" && spot.actId === act.id ? spot.index : null, (id, chapterIndex) => {
            const chapter = project.chapters.find((item) => item.id === id);
            if (!chapter) return null;
            const tag = project.colorTags.find((item) => item.id === chapter.colorTagId);
            if (cards) {
              return (
                <div key={id} data-slide="" className={slide.away(id)}>
                  <article
                    data-outline-chapter={id}
                    className="index-card"
                    style={{ borderTopColor: tag?.hex }}
                    draggable={!byTags}
                    onDragStart={(event) => slide.start(event, id, { kind: "chapter", actId: act.id, index: chapterIndex })}
                    onDragEnd={slide.cancel}
                    onClick={typeWhereClicked}
                  >
                    <TagPicker
                      tag={tag}
                      tags={project.colorTags}
                      label={chapter.title}
                      onPick={(tagId) => studio.changeProject((current) => setChapterColor(current, id, tagId), { label: t("chapter tag") })}
                      onEditTags={() => setTagsOpen(true)}
                    />
                    <TitleInput
                      className="card-text"
                      aria-label={t("Chapter title")}
                      value={chapter.title}
                      placeholder={t("Chapter title")}
                      onCommit={(title) =>
                        studio.changeProject((current) => renameChapter(current, id, title), { label: t("chapter rename"), coalesce: `rename:${id}` })
                      }
                    />
                    <textarea
                      className="card-text"
                      aria-label={t("Synopsis")}
                      placeholder={t("Synopsis")}
                      value={chapter.synopsis}
                      onChange={(event) => studio.changeProject((current) => setSynopsis(current, id, event.target.value), { label: "synopsis", coalesce: `syn:${id}` })}
                    />
                    <TurnChips names={turns.get(id)} />
                    <span className="muted small">{t("{cachedWordCount} words", { cachedWordCount: cachedWordCount(studio.texts[id] ?? "").toLocaleString() })}</span>
                  </article>
                </div>
              );
            }
            return (
              <div key={id} data-slide="" className={slide.away(id)}>
              <div data-outline-chapter={id} className="outline-chapter">
                {/* Grouped by tags, the order is the book's own, so there is nothing to move here. */}
                <div className="chapter-arrows" style={byTags ? { visibility: "hidden" } : undefined}>
                  <button
                    type="button"
                    aria-label={t("Move {title} up", { title: chapter.title })}
                    onClick={() => studio.changeProject((current) => moveChapter(current, id, -1))}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    data-tour="move-down"
                    aria-label={t("Move {title} down", { title: chapter.title })}
                    onClick={() => studio.changeProject((current) => moveChapter(current, id, 1))}
                  >
                    ↓
                  </button>
                </div>
              <article
                className="chapter-card"
                style={{ borderLeftColor: tag?.hex ?? "var(--line)" }}
                draggable={!byTags}
                onDragStart={(event) => slide.start(event, id, { kind: "chapter", actId: act.id, index: chapterIndex }, { element: event.currentTarget.closest<HTMLElement>(".outline-chapter")! })}
                onDragEnd={slide.cancel}
                onClick={typeWhereClicked}
              >
                <div className="chapter-row">
                  <TagPicker
                    tag={tag}
                    tags={project.colorTags}
                    label={chapter.title}
                    onPick={(tagId) => studio.changeProject((current) => setChapterColor(current, id, tagId), { label: t("chapter tag") })}
                    onEditTags={() => setTagsOpen(true)}
                  />
                  <TitleInput
                    className="card-text chapter-heading"
                    aria-label={t("Chapter title")}
                    value={chapter.title}
                    placeholder={t("Chapter title")}
                    onCommit={(title) =>
                      studio.changeProject((current) => renameChapter(current, id, title), { label: t("chapter rename"), coalesce: `rename:${id}` })
                    }
                  />
                  <TurnChips names={turns.get(id)} />
                  <span>{cachedWordCount(studio.texts[id] ?? "").toLocaleString()}</span>
                  <button type="button" onClick={() => studio.deleteChapter(id)}>
                    {t("Remove")}
                  </button>
                </div>
                <textarea
                  className="card-text"
                  aria-label={t("Synopsis")}
                  placeholder={t("Synopsis")}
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
                            className="card-text"
                            aria-label={t("Beat {scene}", { scene: scene + 1 })}
                            value={beat.text}
                            onChange={(event) =>
                              studio.changeProject((current) => updateBeat(current, id, beat.id, event.target.value), { label: "beat", coalesce: `beat:${beat.id}` })
                            }
                          />
                          {written ? (
                            <span className="beat-written muted small" title={t("Scene {scene} of this chapter has words in it", { scene: scene + 1 })}>
                              {t("Written")}
                            </span>
                          ) : (
                            <label className="beat-show" title={t("Show this beat in scene {scene} of the chapter until you write it", { scene: scene + 1 })}>
                              <input
                                type="checkbox"
                                checked={beat.show === true}
                                onChange={(event) =>
                                  studio.changeProject((current) => showBeat(current, id, beat.id, event.target.checked), { label: event.target.checked ? t("showing a beat") : t("hiding a beat") })
                                }
                              />{" "}
                              {t("Show in chapter")}
                            </label>
                          )}
                          <button type="button" data-tour="details" className="ghost small" aria-expanded={sceneOpen === beat.id} title={t("POV, place, who is there, when, and status")} onClick={() => toggleScene(beat.id)}>
                            {t("Details")}
                          </button>
                          <button type="button" onClick={() => studio.changeProject((current) => removeBeat(current, id, beat.id))}>
                            {t("Delete beat")}
                          </button>
                        </div>
                        <SceneLine project={project} beat={beat} open={sceneOpen === beat.id} onToggle={() => toggleScene(beat.id)} />
                        {sceneOpen === beat.id && <ScenePanel project={project} chapterId={id} beat={beat} />}
                      </div>
                    );
                  })}
                  <button type="button" data-tour="add-beat" onClick={() => studio.changeProject((current) => addBeat(current, id))}>
                    {t("Add beat")}
                  </button>
                </div>
              </article>
              </div>
              </div>
            );
          })}
          </div>
        </section>
        </div>
      ))}
      </div>
      )}
    </div>
  );
}

/** The turning points pinned to a chapter. */
function TurnChips({ names }: { names: string[] | undefined }) {
  return names?.map((name) => (
    <span key={name} className="turn-chip">
      {name}
    </span>
  ));
}

function ReorderButtons({
  label,
  onUp,
  onDown,
}: {
  label: string;
  onUp: () => void;
  onDown: () => void;
}) {
  return (
    <div className="reorder">
      <button type="button" aria-label={t("Move {label} up", { label })} onClick={onUp}>
        ↑
      </button>
      <button type="button" aria-label={t("Move {label} down", { label })} onClick={onDown}>
        ↓
      </button>
    </div>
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
