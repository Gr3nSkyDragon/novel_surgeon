import { t, tx } from "../i18n";
import { lazy, Suspense, useEffect, useMemo, useRef, type ReactNode } from "react";
import { bible, byName, entryById, visibleFields, type Entry } from "../model/bible";
import { entryAt, relationAt } from "../model/changes";
import { parseProse } from "../model/markdown";
import { storyOrder } from "../model/plotting";
import { manuscriptOrder } from "../model/project";
import { choiceLabel, choiceOf, otherEnd, relationsOf } from "../model/relations";
import { researchOf } from "../model/research";
import type { Project } from "../model/types";
import { requestEntry } from "../state/bibleNav";
import { parseReference, pinReference, referenceKey, useReference, type Reference } from "../state/reference";
import { useStudio } from "../state/studio";
import { setNotesPanel } from "../state/notesPanel";
import { setAppearance, useAppearance } from "../state/appearance";
import { CloseIcon, SwapIcon } from "./Icons";
import { PanelGrip } from "./PanelGrip";
import { ProseView } from "./ProseView";
import { ResearchList, ResearchView } from "./Research";
import { ScratchpadPage } from "./Scratchpad";

const ReferenceBoard = lazy(() => import("./ReferenceBoard").then((module) => ({ default: module.ReferenceBoard })));

const WHOLE = {
  outline: lazy(() => import("./OutlineView").then((module) => ({ default: module.OutlineView }))),
  bible: lazy(() => import("./StoryBibleView").then((module) => ({ default: module.StoryBibleView }))),
  analysis: lazy(() => import("./InsightsView").then((module) => ({ default: module.InsightsView }))),
};
/** A view shown whole, as it is on the main page. */
const wholeOf = (reference: Reference | null) => (reference && reference.kind in WHOLE ? (reference.kind as keyof typeof WHOLE) : null);

/** Which book a pinned page belongs to. */
export const bookKey = (libraryId: string | null, project: Project) => libraryId ?? project.title;

/**
 * The side-by-side window: the scratchpad, the outline, the Story Bible or one
 * of its entries, Insights, another chapter, a board, or the research. `looseSidebar` is
 * shown with the scratchpad.
 */
export function ReferencePane({ looseSidebar }: { looseSidebar: ReactNode }) {
  const { besideSwapped } = useAppearance();
  const studio = useStudio();
  const project = studio.project!;
  const book = bookKey(studio.libraryId, project);
  const reference = useReference(book);
  const shown = reference && exists(project, reference) ? reference : null;
  const scroll = useRef<HTMLDivElement>(null);
  const key = shown ? referenceKey(shown) : "";
  useEffect(() => void scroll.current?.scrollTo(0, 0), [key]);
  const whole = wholeOf(shown);
  const pin = (next: Reference | null) => pinReference(book, next);
  const open = () => {
    if (!shown) return;
    if (shown.kind === "chapter") studio.selectChapter(shown.id, { scroll: true });
    else if (shown.kind === "pad") {
      setNotesPanel({ open: false });
      studio.setView("scratchpad");
    } else if (whole) {
      setNotesPanel({ open: false });
      studio.setView(whole);
    }
    else if (shown.kind === "board") studio.setView("brainstorm");
    else if (shown.kind === "entry") {
      requestEntry(shown.id);
      studio.setView("bible");
    }
  };
  const Whole = whole && WHOLE[whole];
  const research = researchOf(project);
  const chapters = new Map(project.chapters.map((chapter) => [chapter.id, chapter]));
  const entries = [...bible(project).entries].filter((entry) => entry.name.trim()).sort(byName);
  return (
    <aside className="notes-sidebar reference-pane" data-shown={shown?.kind} aria-label={t("Side by side")}>
      <PanelGrip kind="beside" />
      <div className="reference-main">
      <div className="reference-pick">
        <select value={key} aria-label={t("Show beside the manuscript")} onChange={(event) => pin(parseReference(event.target.value))}>
          <option value="">{t("Choose what to show")}</option>
          {studio.view !== "scratchpad" && <option value="pad">{t("Scratchpad")}</option>}
          {(["outline", "bible", "analysis"] as const).map(
            (view) =>
              (studio.view !== view || whole === view) && (
                <option key={view} value={view}>
                  {{ outline: t("Outline"), bible: t("Story Bible"), analysis: t("Insights") }[view]}
                </option>
              ),
          )}
          <option value="research">{research.length ? t("Research ({research})", { research: research.length }) : t("Research")}</option>
          {shown?.kind === "item" && <option value={key}>{research.find((item) => item.id === shown.id)!.title || t("Research")}</option>}
          {entries.length > 0 && (
            <optgroup label={t("Story Bible entries")}>
              {entries.map((entry) => (
                <option key={entry.id} value={`entry:${entry.id}`}>
                  {entry.name.trim()}
                </option>
              ))}
            </optgroup>
          )}
          {project.boards.length > 0 && (
            <optgroup label={t("Boards")}>
              {project.boards.map((board) => (
                <option key={board.id} value={`board:${board.id}`}>
                  {board.name || t("Untitled board")}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label={t("Chapters")}>
            {[...manuscriptOrder(project), ...(project.cut ?? [])].flatMap((id) => {
              const chapter = chapters.get(id);
              return chapter ? (
                <option key={id} value={`chapter:${id}`}>
                  {chapter.title || t("Untitled chapter")}
                </option>
              ) : (
                []
              );
            })}
          </optgroup>
        </select>
        {shown?.kind === "item" ? (
          <button type="button" className="ghost small" onClick={() => pin({ kind: "research" })}>
            {t("All research")}
          </button>
        ) : (
          shown &&
          shown.kind !== "research" && (
            <button type="button" className="ghost small" onClick={open}>
              {t("Open")}
            </button>
          )
        )}
        <button type="button" className="icon-button" aria-label={t("Swap sides")} title={t("Swap sides")} onClick={() => setAppearance({ besideSwapped: !besideSwapped })}>
          <SwapIcon />
        </button>
        <button type="button" className="icon-button" aria-label={t("Close side by side")} title={t("Close")} onClick={() => setNotesPanel({ open: false })}>
          <CloseIcon />
        </button>
      </div>
      {shown?.kind === "pad" ? (
        <ScratchpadPage beside />
      ) : whole && whole !== studio.view ? (
        <div className="reference-view">
          <Suspense fallback={<p className="muted">{t("Opening…")}</p>}>
            {Whole && <Whole />}
          </Suspense>
        </div>
      ) : shown?.kind === "board" ? (
        <Suspense fallback={<p className="muted">{t("Opening…")}</p>}>
          <ReferenceBoard key={shown.id} board={project.boards.find((board) => board.id === shown.id)!} assetUrls={studio.assetUrls} />
        </Suspense>
      ) : (
        <div ref={scroll} className="reference-body" tabIndex={0} role="region" aria-label={t("Reference page")}>
          {!shown && <p className="muted">{t("Choose something to keep beside the page.")}</p>}
          {whole && <p className="muted">{t("Open on the other side.")}</p>}
          {shown?.kind === "chapter" && <ChapterPage prose={studio.texts[shown.id] ?? ""} />}
          {shown?.kind === "entry" && <EntryCard entry={entryById(project, shown.id)!} project={project} chapterId={studio.activeChapterId} assetUrls={studio.assetUrls} onShow={(id) => pin({ kind: "entry", id })} />}
          {shown?.kind === "research" && <ResearchList onShow={(id) => pin({ kind: "item", id })} />}
          {shown?.kind === "item" && <ResearchView key={shown.id} item={research.find((item) => item.id === shown.id)!} onList={() => pin({ kind: "research" })} />}
        </div>
      )}
      </div>
      {shown?.kind === "pad" && looseSidebar}
    </aside>
  );
}

function exists(project: Project, reference: Reference): boolean {
  if (!("id" in reference)) return true;
  if (reference.kind === "item") return researchOf(project).some((item) => item.id === reference.id);
  if (reference.kind === "chapter") return project.chapters.some((chapter) => chapter.id === reference.id);
  if (reference.kind === "board") return project.boards.some((board) => board.id === reference.id);
  return !!entryById(project, reference.id);
}

function ChapterPage({ prose }: { prose: string }) {
  const blocks = useMemo(() => parseProse(prose), [prose]);
  if (!blocks.length) return <p className="muted">{t("Nothing written yet.")}</p>;
  return <ProseView blocks={blocks} />;
}

/** An entry as it is in the chapter being written. */
function EntryCard({ entry: own, project, chapterId, assetUrls, onShow }: { entry: Entry; project: Project; chapterId: string | null; assetUrls: Record<string, string>; onShow: (id: string) => void }) {
  const { entry, changed } = entryAt(project, own, chapterId);
  const pictures = [...(entry.picture ? [entry.picture] : []), ...(entry.images ?? [])].flatMap((path) => assetUrls[path] ?? []);
  const links = relationsOf(project, entry.id).map((relation) => relationAt(project, relation, chapterId));
  const timed = own.changes?.length || relationsOf(project, entry.id).some((relation) => relation.changes?.length);
  const now = timed && storyOrder(project).includes(chapterId ?? "") && project.chapters.find((chapter) => chapter.id === chapterId);
  /** What has changed by now is marked, so it isn’t taken for how things were. */
  const mark = (key: string) => (changed.has(key) ? "entry-changed" : undefined);
  return (
    <article className="reference-entry">
      {pictures.map((url) => (
        <img key={url} src={url} alt={entry.name} />
      ))}
      <h2 className={mark("name")}>{entry.name.trim() || t("Unnamed")}</h2>
      {now && <p className="muted small">{tx("As of {title}", { title: now.title.trim() || t("this chapter") })}</p>}
      {(entry.role || entry.aliases.length > 0) && <p className="muted small">{[entry.role, entry.aliases.join(", ")].filter(Boolean).join(" · ")}</p>}
      {entry.summary && <p className={mark("summary")}>{entry.summary}</p>}
      <dl>
        {visibleFields(project, entry)
          .filter((field) => field.value.trim())
          .map((field) => (
            <div key={field.key}>
              <dt>{field.label}</dt>
              <dd className={mark(`${field.extra ? "extra" : "value"}:${field.key}`)}>{field.value}</dd>
            </div>
          ))}
        {links.length > 0 && (
          <div>
            <dt>{t("Who they know")}</dt>
            {links.map((relation) => {
              const other = entryById(project, otherEnd(relation, entry.id));
              return (
                <dd key={relation.id}>
                  <button type="button" className="link-button" onClick={() => other && onShow(other.id)}>
                    {other?.name.trim() || t("Unnamed")}
                  </button>{" "}
                  <span className="muted">{[choiceLabel(choiceOf(relation, entry.id)).toLowerCase(), relation.note].filter(Boolean).join(", ")}</span>
                </dd>
              );
            })}
          </div>
        )}
      </dl>
      {entry.page && <p className="reference-page">{entry.page}</p>}
    </article>
  );
}
