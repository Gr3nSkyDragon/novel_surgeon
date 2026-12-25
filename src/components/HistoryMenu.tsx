import { useRef, useState, type ReactNode } from "react";
import { cutOrder } from "../model/project";
import { activePass, passesOf } from "../model/revisions";
import { versionsOf } from "../model/versions";
import { setAppearance } from "../state/appearance";
import { openChapterTool } from "../state/chapterTools";
import { insightsAtTab } from "../state/insightsNav";
import { setRevising, useRevising } from "../state/revising";
import { useStudio } from "../state/studio";
import { BackupsDialog } from "./Backups";
import { focusSoon } from "./focusSoon";
import { ChevronDownIcon, PenIcon } from "./Icons";
import { useDismiss } from "./useDismiss";

/** Every way back to how the book was, in one menu: this chapter's snapshots and versions, and the book's passes, cuts and backups. */
export function HistoryMenu() {
  const studio = useStudio();
  const { shown } = useRevising();
  const [open, setOpen] = useState(false);
  const [backups, setBackups] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), wrap);
  const { project, backupId } = studio;
  if (!project) return null;
  const pass = activePass(project);
  const marking = shown && studio.view === "manuscript";
  const cut = new Set(cutOrder(project));
  const chapter = project.chapters.find((item) => item.id === studio.activeChapterId && !cut.has(item.id));
  const versions = chapter ? versionsOf(project, { chapterId: chapter.id }).length : 0;
  const cuts = cut.size + (project.passages?.length ?? 0);
  const passes = passesOf(project).length;
  const item = (name: ReactNode, hint: string, run: () => void, disabled = false) => (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        setOpen(false);
        run();
      }}
    >
      {name}
      <span className="muted">{hint}</span>
    </button>
  );
  return (
    <div className="popover-wrap" ref={wrap}>
      <button
        type="button"
        className={marking ? "ghost notes-toggle on" : "ghost notes-toggle"}
        aria-haspopup="menu"
        aria-expanded={open}
        title={pass ? `Revisions. Changes are marked as ${pass.name}` : "Revisions: snapshots, versions, passes, cuts and backups"}
        onClick={() => setOpen(!open)}
      >
        {pass ? <i className="pass-dot" style={{ background: pass.color }} /> : <PenIcon size={15} />} <span className="top-label">{pass?.name ?? "Revisions"}</span> <ChevronDownIcon size={14} />
      </button>
      {open && (
        <div className="popover-menu right wide history-menu" role="menu" aria-label="Revisions">
          <p className="menu-label">{chapter ? chapter.title || "Untitled chapter" : "Chapter"}</p>
          {item("Snapshots", chapter ? "Copies of this chapter, to compare and go back to" : "Open a chapter first", () => openChapterTool({ kind: "snapshots", id: chapter!.id }), !chapter)}
          {item("Versions", !chapter ? "Open a chapter first" : versions > 1 ? `${versions} ways it is written` : "Write it another way, and keep both", () => openChapterTool({ kind: "versions", id: chapter!.id }), !chapter)}
          <p className="menu-label">The whole book</p>
          {item(marking ? "Hide revision passes" : "Revision passes", passes ? `${passes} ${passes === 1 ? "pass" : "passes"}, with each change to keep or put back` : "Mark what you change, in a color for each pass", () => {
            setRevising({ shown: !marking, current: null });
            if (!marking) studio.setView("manuscript");
          })}
          {item("Cut Content", cuts ? `${cuts} set aside, in the sidebar` : "Chapters and passages set aside go here", () => {
            setAppearance({ sidebar: "open", cutOpen: true });
            focusSoon(".cut-head", { scroll: true });
          })}
          {backupId && item("Backups", "The whole book, as it was on another day", () => setBackups(true))}
          {item("Writing history", "Words by day, in Insights", () => {
            insightsAtTab("history");
            studio.setView("analysis");
          })}
        </div>
      )}
      {backups && backupId && <BackupsDialog id={backupId} title={project.title} onClose={() => setBackups(false)} />}
    </div>
  );
}
