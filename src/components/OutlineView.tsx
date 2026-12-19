import { useState } from "react";
import {
  addAct,
  addBeat,
  addColorTag,
  groupByColor,
  manuscriptOrder,
  moveChapter,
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
import { useStudio } from "../state/studio";

export function OutlineView() {
  const studio = useStudio();
  const project = studio.project;
  const [tagsOpen, setTagsOpen] = useState(false);
  if (!project) return null;
  const order = manuscriptOrder(project);
  return (
    <div className="outline">
      <div className="outline-tools">
        <button type="button" onClick={() => studio.createChapter()}>Add chapter</button>
        <button type="button" onClick={() => studio.changeProject((current) => addAct(current, "New section"))}>
          Add section
        </button>
        <button type="button" onClick={() => studio.changeProject(groupByColor)}>
          Group by color
        </button>
        <button type="button" onClick={() => setTagsOpen((open) => !open)}>
          Color tags
        </button>
        <span>{order.reduce((sum, id) => sum + wordCount(studio.texts[id] ?? ""), 0).toLocaleString()} words</span>
      </div>
      {tagsOpen && (
        <div className="tag-manager">
          {project.colorTags.map((tag) => (
            <div key={tag.id} className="tag-row">
              <input
                aria-label={`${tag.name} name`}
                value={tag.name}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { name: event.target.value }))
                }
              />
              <input
                aria-label={`${tag.name} color`}
                type="color"
                value={tag.hex}
                onChange={(event) =>
                  studio.changeProject((current) => updateColorTag(current, tag.id, { hex: event.target.value }))
                }
              />
              <input
                aria-label={`${tag.name} hex`}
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
            Add a color
          </button>
        </div>
      )}
      {project.acts.map((act) => (
        <section key={act.id} className="act">
          <input
            className="act-title"
            aria-label="Section name"
            value={act.title}
            onChange={(event) => studio.changeProject((current) => renameAct(current, act.id, event.target.value))}
          />
          {act.chapterIds.map((id) => {
            const chapter = project.chapters.find((item) => item.id === id);
            if (!chapter) return null;
            return (
              <article key={id} className="chapter-card">
                <div className="chapter-row">
                  <input
                    aria-label="Chapter title"
                    value={chapter.title}
                    onChange={(event) =>
                      studio.changeProject((current) => renameChapter(current, id, event.target.value))
                    }
                  />
                  <select
                    aria-label="Color tag"
                    value={chapter.colorTagId ?? ""}
                    onChange={(event) =>
                      studio.changeProject((current) => setChapterColor(current, id, event.target.value || null))
                    }
                  >
                    <option value="">No color</option>
                    {project.colorTags.map((tag) => (
                      <option key={tag.id} value={tag.id}>
                        {tag.name}
                      </option>
                    ))}
                  </select>
                  <span className="tag-dot" style={{ background: project.colorTags.find((tag) => tag.id === chapter.colorTagId)?.hex ?? "transparent" }} />
                  <span>{wordCount(studio.texts[id] ?? "").toLocaleString()}</span>
                  <button type="button" onClick={() => studio.changeProject((current) => moveChapter(current, id, -1))}>
                    Earlier
                  </button>
                  <button type="button" onClick={() => studio.changeProject((current) => moveChapter(current, id, 1))}>
                    Later
                  </button>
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
