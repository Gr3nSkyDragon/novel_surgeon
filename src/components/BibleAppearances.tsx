import { t, tn, tx } from "../i18n";
import { useMemo, useState, type CSSProperties } from "react";
import { entryAppearance, lineAppearance, LONG_GAP, povCounts, type Appearance, type AppearanceCell } from "../model/appearances";
import { entriesOf, entryById, ENTRY_KINDS } from "../model/bible";
import { entryMentions, entryNames } from "../model/bibleMentions";
import { plotting } from "../model/plotting";
import { manuscriptOrder } from "../model/project";
import { useStudio } from "../state/studio";
import { useBookText } from "./BibleMentions";

export const ROWS = [
  { id: "characters", label: t("Characters") },
  { id: "world", label: t("World") },
  { id: "lines", label: t("Plotlines") },
] as const;
export type Rows = (typeof ROWS)[number]["id"];

export type Line = { name: string; terms: string[]; appearance: Appearance };

const chapters = (count: number) => tn(count, "{count} chapter", "{count} chapters", { count });

/** The Story Bible's Appearances tab: who and what is in each chapter, with the long absences marked. */
export function BibleAppearances({ onOpen }: { onOpen: (id: string) => void }) {
  const studio = useStudio();
  const [rows, setRows] = useState<Rows>("characters");
  const book = useBookText();
  const project = studio.project;
  const order = useMemo(() => (project ? manuscriptOrder(project) : []), [project]);
  const lines = useMemo<Line[]>(() => {
    if (!project) return [];
    if (rows === "lines") return plotting(project).lines.map((line) => ({ name: line.name || t("Untitled"), terms: [], appearance: lineAppearance(project, order, line.id) }));
    const kinds = ENTRY_KINDS.map((kind) => kind.id).filter((kind) => (kind === "character") === (rows === "characters"));
    return kinds
      .flatMap((kind) => entriesOf(project, kind))
      .filter((entry) => entry.name.trim())
      .map((entry) => ({ name: entry.name.trim(), terms: entryNames(entry), appearance: entryAppearance(project, order, entry, entryMentions(book, entry)) }));
  }, [project, order, book, rows]);
  if (!project) return null;
  const titles = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title || t("Untitled Chapter")]));
  const povs = rows === "characters" ? povCounts(project, order) : [];
  const go = (line: Line, cell: AppearanceCell) => {
    if (cell.count) studio.setSpotlight({ label: line.name, terms: line.terms }, { chapterId: cell.chapterId, returnTo: { view: "bible", label: t("the Story Bible") } });
    else studio.selectChapter(cell.chapterId, { scroll: true });
  };
  return (
    <div className="appearances">
      <div className="appearances-tools">
        <div className="segmented" role="group" aria-label={t("Rows")}>
          {ROWS.map((item) => (
            <button key={item.id} type="button" className={rows === item.id ? "on" : ""} aria-pressed={rows === item.id} onClick={() => setRows(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
        {lines.length > 0 && (
          <span className="appearances-key muted small">
            <i className="gap" />{" "}{tx("Missing for {LONGGAP} chapters or more", { LONGGAP: LONG_GAP })}
          </span>
        )}
        {povs.length > 0 && (
          <span className="muted small">
            {t("Scenes by POV:")}{" "}{povs.map(({ id, scenes }) => `${entryById(project, id)?.name.trim() || t("Unnamed")} ${scenes}`).join(", ")}
          </span>
        )}
      </div>
      {!lines.length ? (
        <p className="muted bible-hint bible-entry-empty">{rows === "lines" ? t("Plotlines from the Plot Grid show here.") : rows === "characters" ? t("Add characters to see which chapters they are in.") : t("Add places and things to see which chapters they are in.")}</p>
      ) : (
        <AppearancesGrid lines={lines} order={order} titles={titles} named={rows === "lines"} onOpen={onOpen} onGo={go} />
      )}
    </div>
  );
}

/** Everyone and everything down the side, chapters along the top. `groups` says which book each run of chapters is from. */
export function AppearancesGrid({ lines, order, titles, named, groups, onOpen, onGo }: { lines: Line[]; order: string[]; titles: Map<string, string>; /** Rows are plotlines, with no page to open. */ named?: boolean; groups?: { title: string; count: number }[]; onOpen: (id: string) => void; onGo: (line: Line, cell: AppearanceCell) => void }) {
  /** Where another book begins. */
  const starts = new Set<number>();
  (groups ?? []).reduce((at, group) => (starts.add(at), at + group.count), 0);
  return (
        <div className="appearances-scroll">
          <table className="appearances-grid">
            <thead>
              {groups && (
                <tr className="appearances-books">
                  <th aria-label={t("Book")} />
                  {groups.map((group, index) => (group.count ? <th key={index} scope="colgroup" colSpan={group.count} title={group.title}><span>{group.title}</span></th> : null))}
                </tr>
              )}
              <tr>
                <th scope="col" aria-label={t("Name")} />
                {order.map((id, index) => (
                  <th key={id} scope="col" title={titles.get(id)} className={starts.has(index) ? "book-start" : undefined}>
                    <span className="appearances-title">{titles.get(id)}</span>
                    <span className="appearances-number">{index + 1}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const most = Math.max(1, ...line.appearance.cells.map((cell) => cell.count));
                return (
                  <tr key={line.appearance.id}>
                    <th scope="row">
                      {named ? <span>{line.name}</span> : (
                        <button type="button" className="appearances-name" onClick={() => onOpen(line.appearance.id)}>
                          {line.name}
                        </button>
                      )}
                      <span className="muted small">{summary(line.appearance)}</span>
                    </th>
                    {line.appearance.cells.map((cell, index) => (
                      <td key={cell.chapterId} className={starts.has(index) ? "book-start" : undefined}>
                        <Cell line={line} cell={cell} most={most} title={titles.get(cell.chapterId)!} onGo={() => onGo(line, cell)} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
  );
}

function summary({ chapters: count, gap, since }: Appearance): string {
  if (!count) return t("Not in the book yet");
  if (gap >= LONG_GAP) return t("Gone for {chapters}", { chapters: chapters(gap) });
  if (since >= LONG_GAP) return t("Not in the last {chapters}", { chapters: chapters(since) });
  return t("In {chapters}", { chapters: chapters(count) });
}

function Cell({ line, cell, most, title, onGo }: { line: Line; cell: AppearanceCell; most: number; title: string; onGo: () => void }) {
  const here = cell.count > 0 || cell.planned;
  const said = [
    here ? (cell.count ? t("named {count}", { count: tn(cell.count, "once", "{count} times", { count: cell.count }) }) : line.terms.length ? t("in a scene, not named") : t("on this plotline")) : cell.gap >= LONG_GAP ? t("missing, one of {gap} chapters in a row", { gap: cell.gap }) : t("not here"),
    cell.pov && t("point of view"),
  ]
    .filter(Boolean)
    .join(", ");
  const names = ["appearances-cell", here && "here", cell.pov && "pov", !here && cell.gap >= LONG_GAP && "gap"].filter(Boolean).join(" ");
  // One mention still shows; the busiest chapter is darkest.
  const level = cell.count ? 25 + Math.round((60 * cell.count) / most) : 20;
  return (
    <button type="button" className={names} tabIndex={here ? 0 : -1} style={here ? ({ "--level": `${level}%` } as CSSProperties) : undefined} aria-label={`${line.name}, ${title}: ${said}`} title={`${title}: ${said}`} onClick={onGo}>
      {cell.count || (cell.planned ? "•" : "")}
    </button>
  );
}
