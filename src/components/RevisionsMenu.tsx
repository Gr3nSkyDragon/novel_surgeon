import { useRef, type ReactNode } from "react";
import { clashesOf } from "../model/clashes";
import { cutOrder, looseOrder } from "../model/project";
import { passesOf } from "../model/revisions";
import { versionsOf } from "../model/versions";
import { setAppearance } from "../state/appearance";
import { setSidebar } from "../state/notesPanel";
import { openChapterTool } from "../state/chapterTools";
import { openClashes } from "../state/clashesOpen";
import { insightsAtTab } from "../state/insightsNav";
import { setRevising, useRevising } from "../state/revising";
import { useStudio } from "../state/studio";
import { useFitBeside } from "./flyout";
import { focusSoon } from "./focusSoon";
import { pickFile } from "./pickFile";

/** Tools > Revisions. Every way back to how the book was, in one menu: this chapter's snapshots and versions, and the book's passes, cuts and backups. */
export function RevisionsMenu({ onPick, onBackups }: { onPick: () => void; onBackups: () => void }) {
  const studio = useStudio();
  const menu = useRef<HTMLDivElement>(null);
  useFitBeside(menu);
  const { shown } = useRevising();
  const { project, backupId } = studio;
  if (!project) return null;
  const marking = shown && studio.view === "manuscript";
  const cut = new Set(cutOrder(project));
  const chapter = project.chapters.find((item) => item.id === studio.activeChapterId && !cut.has(item.id));
  const versions = chapter ? versionsOf(project, { chapterId: chapter.id }).length : 0;
  const cuts = cut.size - looseOrder(project).length + (project.passages?.length ?? 0);
  const clashes = clashesOf(project).length;
  const passes = passesOf(project).length;
  const item = (name: ReactNode, hint: string, run: () => void, disabled = false, tour?: string) => (
    <button
      type="button"
      data-tour={tour}
      role="menuitem"
      disabled={disabled}
      onClick={() => {
        onPick();
        run();
      }}
    >
      {name}
      {hint && <span className="muted">{hint}</span>}
    </button>
  );
  return (
    <div ref={menu} className="popover-menu wide export-flyout history-menu" role="menu" aria-label="Revisions">
      <p className="menu-label">{chapter ? chapter.title || "Untitled chapter" : "Chapter"}</p>
      {item("Snapshots", chapter ? "Saved copies" : "Open a chapter first", () => openChapterTool({ kind: "snapshots", id: chapter!.id }), !chapter, "revisions-snapshots")}
      {item("Versions", !chapter ? "Open a chapter first" : versions > 1 ? `${versions} versions` : "Write it another way", () => openChapterTool({ kind: "versions", id: chapter!.id }), !chapter, "revisions-versions")}
      <p className="menu-label">The whole book</p>
      {item(marking ? "Hide revision passes" : "Revision passes", passes ? `${passes} ${passes === 1 ? "pass" : "passes"}` : "Color what you change", () => {
        setRevising({ shown: !marking, current: null });
        if (!marking) studio.setView("manuscript");
      })}
      {clashes > 0 && item("Desktop or phone", `${clashes} ${clashes === 1 ? "paragraph" : "paragraphs"} to choose`, openClashes)}
      {item("Bring in a review", "Comments and changes from Word", () => pickFile(".docx", (file) => void studio.importReview(file)))}
      {item("Cut Content", cuts ? `${cuts} set aside` : "", () => {
        if (studio.view === "scratchpad") studio.setView("manuscript");
        setSidebar("open");
        setAppearance({ cutOpen: true });
        focusSoon(".cut-head", { scroll: true });
      })}
      {backupId && item("Backups", "", onBackups)}
      {item("Writing history", "", () => {
        insightsAtTab("history");
        studio.setView("analysis");
      })}
    </div>
  );
}
