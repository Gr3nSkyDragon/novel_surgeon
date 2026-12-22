import type { CSSProperties, KeyboardEvent } from "react";
import { manuscriptOrder } from "../model/project";
import { addLine, cellKey, lineCellCount, linesFromTags, moveLine, onLine, plotting, removeLine, setCell, updateLine } from "../model/plotting";
import type { Project } from "../model/types";
import { useStudio } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, PlusIcon } from "./Icons";

/**
 * Moves between cells with the arrow keys, like a spreadsheet, once the caret
 * is at the edge of a cell's text: Up on its first line, Down on its last,
 * Left at its start, Right at its end. Up from the first row reaches the
 * plotline's name, and Down from a name its first cell.
 */
function gridKeys(event: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>, row: number, column: number, lineIds: string[]) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const field = event.currentTarget;
  const { value } = field;
  const start = field.selectionStart ?? 0;
  const end = field.selectionEnd ?? 0;
  const collapsed = start === end;
  let to: [number, number] | null = null;
  if (event.key === "ArrowUp" && collapsed && !value.slice(0, start).includes("\n")) to = [row - 1, column];
  else if (event.key === "ArrowDown" && collapsed && !value.slice(end).includes("\n")) to = [row + 1, column];
  else if (event.key === "ArrowLeft" && collapsed && start === 0) to = [row, column - 1];
  else if (event.key === "ArrowRight" && collapsed && end === value.length) to = [row, column + 1];
  if (!to) return;
  const [nextRow, nextColumn] = to;
  const target =
    nextRow < 0
      ? document.querySelector<HTMLInputElement>(`[data-line-name="${lineIds[nextColumn]}"]`)
      : document.querySelector<HTMLTextAreaElement>(`[data-grid-cell="${nextRow}:${nextColumn}"]`);
  if (!target) return;
  event.preventDefault();
  target.focus();
  // Arriving from the right or below puts the caret at the end; from the left or above, at the start.
  const at = event.key === "ArrowLeft" || event.key === "ArrowUp" ? target.value.length : 0;
  target.setSelectionRange(at, at);
}

/**
 * Idea Garden > Plot Grid: a row for each chapter, under its act, and a column
 * for each plotline, so it shows what every thread is doing in every chapter.
 */
export function PlotGridView() {
  const studio = useStudio();
  const project = studio.project;
  if (!project) return null;
  const { lines, cells, when } = plotting(project);
  const reading = manuscriptOrder(project);
  const acts = project.acts.map((act) => ({ ...act, chapterIds: act.chapterIds.filter((id) => reading.includes(id)) })).filter((act) => act.chapterIds.length);
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const tags = new Map(project.colorTags.map((tag) => [tag.id, tag]));
  const change = (recipe: (current: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  const tagsLeft = linesFromTags(project) !== project;

  const add = () => {
    let id = "";
    change((current) => {
      const added = addLine(current);
      id = added.id;
      return added.project;
    }, "a plotline");
    // Straight into naming it.
    focusSoon(`[data-line-name="${id}"]`, { select: true });
  };
  const remove = (lineId: string, name: string) => {
    const filled = lineCellCount(project, lineId);
    change((current) => removeLine(current, lineId), "a plotline");
    studio.notify(filled ? `Removed “${name || "Untitled"}” and what ${filled === 1 ? "its cell said" : `its ${filled} cells said`}` : `Removed “${name || "Untitled"}”`, { action: { label: "Undo", run: studio.undo } });
  };

  return (
    <div className="plot-grid-page">
      <div className="outline-top">
        <div className="outline-tools">
          <button type="button" onClick={add}>
            <PlusIcon size={15} /> Add plotline
          </button>
          <button type="button" disabled={!tagsLeft} onClick={() => change(linesFromTags, "plotlines from tags")} title={tagsLeft ? "A plotline for each chapter tag, named and colored like it" : "Every tag already has a plotline"}>
            One for each tag
          </button>
          <span>
            {lines.length} {lines.length === 1 ? "plotline" : "plotlines"} · {reading.length} {reading.length === 1 ? "chapter" : "chapters"}
          </span>
        </div>
      </div>
      {!lines.length ? (
        <div className="plot-empty">
          <h2>What is each thread doing in each chapter?</h2>
          <p>
            Add a plotline for each thread of the story: the mystery, the romance, a character’s arc. Every chapter gets a row, under its act, and each cell says what that
            thread does there. Chapters you add, move or cut change here too.
          </p>
          <div className="plot-empty-actions">
            <button type="button" className="primary" onClick={add}>
              Add plotline
            </button>
            {tagsLeft && (
              <button type="button" onClick={() => change(linesFromTags, "plotlines from tags")}>
                One for each tag
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="plot-grid-scroll">
          <table className="plot-grid" style={{ "--plot-columns": lines.length } as CSSProperties}>
            <thead>
              <tr>
                <th className="plot-corner" scope="col">
                  Chapter
                </th>
                {lines.map((line, index) => (
                  <th key={line.id} scope="col" className="plot-line-head" style={{ "--plot": line.hex } as CSSProperties}>
                    <div className="plot-line-top">
                      <label className="plot-swatch" title="Color">
                        <input type="color" value={line.hex} onChange={(event) => change((current) => updateLine(current, line.id, { hex: event.target.value }), "the plotline color", `line-hex:${line.id}`)} />
                      </label>
                      <input
                        className="plot-line-name"
                        data-line-name={line.id}
                        value={line.name}
                        onKeyDown={(event) => gridKeys(event, -1, index, lines.map((item) => item.id))}
                        placeholder="Untitled"
                        aria-label="Plotline name"
                        onChange={(event) => change((current) => updateLine(current, line.id, { name: event.target.value }), "the plotline name", `line-name:${line.id}`)}
                      />
                      <span className="plot-line-actions">
                        <button type="button" className="ghost icon-button" disabled={index === 0} aria-label="Move left" title="Move left" onClick={() => change((current) => moveLine(current, line.id, -1), "the plotline order")}>
                          <ChevronLeftIcon size={14} />
                        </button>
                        <button
                          type="button"
                          className="ghost icon-button"
                          disabled={index === lines.length - 1}
                          aria-label="Move right"
                          title="Move right"
                          onClick={() => change((current) => moveLine(current, line.id, 1), "the plotline order")}
                        >
                          <ChevronRightIcon size={14} />
                        </button>
                        <button type="button" className="ghost icon-button" aria-label={`Remove ${line.name || "plotline"}`} title="Remove" onClick={() => remove(line.id, line.name)}>
                          <CloseIcon size={14} />
                        </button>
                      </span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            {acts.map((act) => (
              <tbody key={act.id}>
                {acts.length > 1 && (
                  <tr className="plot-act">
                    <th scope="rowgroup" colSpan={lines.length + 1}>
                      <span>{act.title || "Untitled act"}</span>
                    </th>
                  </tr>
                )}
                {act.chapterIds.map((id) => {
                  const chapter = chapters.get(id)!;
                  const tag = chapter.colorTagId ? tags.get(chapter.colorTagId) : undefined;
                  return (
                    <tr key={id}>
                      <th scope="row" className="plot-chapter" title={chapter.synopsis || undefined}>
                        <span className="plot-chapter-number">{reading.indexOf(id) + 1}</span>
                        <span className="plot-chapter-text">
                          <button type="button" className="plot-chapter-title" onClick={() => studio.selectChapter(id, { scroll: true })} title="Open in Write">
                            {tag && <span className="plot-tag" style={{ background: tag.hex }} aria-hidden="true" />}
                            {chapter.title || "Untitled"}
                          </button>
                          {when[id] && <span className="plot-when">{when[id]}</span>}
                        </span>
                      </th>
                      {lines.map((line, column) => {
                        const key = cellKey(id, line.id);
                        const value = cells[key] ?? "";
                        return (
                          <td key={line.id} className={value ? "plot-cell filled" : "plot-cell"} style={{ "--plot": line.hex } as CSSProperties}>
                            <textarea
                              data-grid-cell={`${reading.indexOf(id)}:${column}`}
                              onKeyDown={(event) => gridKeys(event, reading.indexOf(id), column, lines.map((item) => item.id))}
                              value={value}
                              rows={1}
                              placeholder={!value && onLine(plotting(project), id, line.id) ? "On this plotline" : undefined}
                              aria-label={`${line.name || "Plotline"} in ${chapter.title || "this chapter"}`}
                              onChange={(event) => change((current) => setCell(current, id, line.id, event.target.value), "a plot grid cell", `cell:${key}`)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </div>
  );
}
