import { t } from "../i18n";
import { useMemo, useRef, useState } from "react";
import type { Finding } from "../analysis/types";
import { padProse } from "../model/keepAs";
import { PAD } from "../model/phone";
import { looseOrder, manuscriptOrder } from "../model/project";
import type { Beat } from "../model/types";
import { useAppearance } from "../state/appearance";
import { requestCaret } from "../state/caret";
import { setNotesPanel } from "../state/notesPanel";
import { togglePageDictation, writeBeside } from "../state/pageDictation";
import { padBeside } from "../state/reference";
import { useStudio, type StudioValue, type View } from "../state/studio";
import { ChevronDownIcon, PlusIcon } from "./Icons";
import { ChapterBlock, selectedProse, useWritingDesk } from "./ManuscriptView";
import { NotePins, pinnedNotes } from "./NotePins";
import { DictateButton } from "./NotesPanelParts";
import { useSelectScroll } from "./selectScroll";
import type { ShownMark } from "./revisionMarks";
import { useDismiss } from "./useDismiss";

/** Where leaving the scratchpad goes back to: wherever the writer was when they opened it. */
let cameFrom: View = "manuscript";

/** Ctrl+Shift+K: the scratchpad in place of the page, or back to where the writer was. Side by side, the cursor goes to it. */
export function toggleScratchpad(studio: Pick<StudioValue, "view" | "padPageId" | "activeChapterId" | "setView" | "selectChapter">): void {
  if (studio.view === "scratchpad") {
    studio.setView(cameFrom);
    // Back on the manuscript, the chapter the writer was in is put back on screen.
    if (cameFrom === "manuscript" && studio.activeChapterId) studio.selectChapter(studio.activeChapterId, { scroll: true });
    return;
  }
  if (!padBeside()) cameFrom = studio.view;
  studio.selectChapter(studio.padPageId, { scroll: true });
}

/** From the sidebar, it always takes over the page. */
export function openScratchpad({ view, setView }: Pick<StudioValue, "view" | "setView">): void {
  if (view === "scratchpad") return;
  cameFrom = view;
  setView("scratchpad");
}

const NO_BEATS: Beat[] = [];
const NO_FINDINGS: Finding[] = [];
const NO_MARKS: ShownMark[] = [];

/** Loose writing kept with the book but not part of it: the scratchpad, then its loose pages, as the manuscript has its chapters. */
export function ScratchpadPage({ beside = false }: { beside?: boolean }) {
  const studio = useStudio();
  useWritingDesk();
  const project = studio.project!;
  const { typewriter, focusOn } = useAppearance();
  const [page, setPage] = useState<HTMLDivElement | null>(null);
  useSelectScroll(page);
  const loose = useMemo(() => looseOrder(project), [project]);
  const pins = useMemo(() => pinnedNotes(project.scratch), [project.scratch]);
  const block = (id: string, index: number, title: string, prose: string) => (
    <ChapterBlock
      key={id}
      id={id}
      beside={beside}
      index={index}
      continuous={false}
      tools={null}
      cut
      loose
      title={title}
      subtitle={undefined}
      epigraph={undefined}
      tags={project.colorTags}
      prologue={false}
      chapterOne={false}
      versions={0}
      prose={prose}
      beats={NO_BEATS}
      active={studio.padPageId === id}
      findings={NO_FINDINGS}
      marks={NO_MARKS}
      markId={null}
      spotlight={null}
      current={null}
    />
  );
  return (
    <div ref={setPage} className={["page-scroll", typewriter && "typewriter", focusOn !== "off" && "focus-dim"].filter(Boolean).join(" ")}>
      <PadBar beside={beside} />
      <article className="paper scratchpad-page" aria-label={t("Scratchpad")}>
        {block(PAD, 0, "Scratchpad", padProse(project.pad ?? ""))}
        {loose.map((id, index) => block(id, index + 1, project.chapters.find((chapter) => chapter.id === id)!.title, studio.texts[id] ?? ""))}
        {!beside && <NotePins notes={pins} />}
        <button
          type="button"
          className="add-chapter"
          onClick={() => {
            const id = studio.createLoosePage("", "");
            if (id) studio.selectChapter(id, { scroll: true });
          }}
        >
          <PlusIcon size={16} />{" "}{t("Add a Page")}
        </button>
      </article>
    </div>
  );
}

/** What can be done with the page being written. It stays in sight as the pages scroll. */
function PadBar({ beside }: { beside: boolean }) {
  const studio = useStudio();
  const project = studio.project!;
  const id = studio.padPageId;
  const prose = id === PAD ? padProse(project.pad ?? "") : (studio.texts[id] ?? "");
  const blank = !prose.trim();
  const title = id === PAD ? t("Scratchpad") : project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled Page");
  const open = project.chapters.find((chapter) => chapter.id === studio.activeChapterId);
  return (
    <div className="page-bar pad-bar" role="toolbar" aria-label={t("Scratchpad Page")}>
      <span className="page-bar-title">{title}</span>
      <DictateButton
        what={t("to this page")}
        onToggle={() => {
          writeBeside(beside ? id : null);
          togglePageDictation();
        }}
      />
      {beside && studio.view === "manuscript" && open && (
        <button
          type="button"
          disabled={blank}
          title={t("Copies the selected words, or the whole page, into “{title}”", { title: open.title })}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => requestCaret(open.id, { kind: "insert", text: selectedProse(id) || prose, markdown: true })}
        >
          {t("Insert at Cursor")}
        </button>
      )}
      <AddToChapter pageId={id} disabled={blank} />
      <button type="button" disabled={blank} onClick={() => studio.makePageChapter(id)}>
        {t("Make a Chapter")}
      </button>
    </div>
  );
}

/** The chapters a page can go on the end of. */
function AddToChapter({ pageId, disabled }: { pageId: string; disabled: boolean }) {
  const studio = useStudio();
  const project = studio.project!;
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useDismiss(open, () => setOpen(false), wrap);
  const order = manuscriptOrder(project);
  return (
    <span className="popover-wrap" ref={wrap}>
      <button type="button" disabled={disabled || !order.length} aria-haspopup="menu" aria-expanded={open} title={t("Moves this page to the end of a chapter")} onClick={() => setOpen(!open)}>
        {t("Add to a Chapter")}{" "}<ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="popover-menu right pad-chapters" role="menu">
          {order.map((id) => (
            <button
              key={id}
              type="button"
              role="menuitem"
              className={id === studio.activeChapterId ? "on" : ""}
              onClick={() => {
                setOpen(false);
                studio.addPageTo(id, pageId);
              }}
            >
              {project.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled Chapter")}
            </button>
          ))}
        </div>
      )}
    </span>
  );
}

/** The side-by-side button. On the scratchpad, it puts the writing and the scratchpad side by side. */
export function splitFrom(studio: Pick<StudioValue, "view" | "setView">, pinPad: () => void): void {
  if (studio.view === "scratchpad") {
    pinPad();
    studio.setView("manuscript");
  }
  setNotesPanel({ open: true, tab: "reference" });
}
