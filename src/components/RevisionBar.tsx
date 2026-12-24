import { useEffect, useMemo, useRef, useState } from "react";
import { shownText } from "../model/markdown";
import { manuscriptOrder } from "../model/project";
import { activePass, chapterMarks, countMarks, finishPass, keepMarks, PASS_COLORS, PASS_IDEAS, passesOf, setActive, startPass, takeBack, updatePass, withoutPass, type Mark, type RevisionPass } from "../model/revisions";
import type { Project } from "../model/types";
import { settleTyping } from "../state/caret";
import { setRevising, useRevising } from "../state/revising";
import { useStudio } from "../state/studio";
import { CheckIcon, ChevronDownIcon, CloseIcon, PenIcon, PlusIcon, UndoIcon } from "./Icons";
import type { ShownMark } from "./revisionMarks";
import { useDismiss } from "./useDismiss";

const many = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;
const NO_MARKS: ShownMark[] = [];

/** The changes to color on the page, by chapter. */
export function useShownMarks(project: Project | null, texts: Record<string, string>): Map<string, ShownMark[]> {
  const { shown, hidden } = useRevising();
  const revision = project?.revision;
  return useMemo(() => {
    const by = new Map<string, ShownMark[]>();
    if (!project || !revision || !shown) return by;
    const colors = new Map(revision.passes.filter((pass) => !hidden.includes(pass.id)).map((pass) => [pass.id, pass.color]));
    for (const chapterId of Object.keys(revision.bases)) {
      const marks = chapterMarks(project, texts, chapterId).flatMap((mark) => (colors.has(mark.pass) ? [{ ...mark, color: colors.get(mark.pass)! }] : []));
      if (marks.length) by.set(chapterId, marks);
    }
    return by;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, texts, shown, hidden]);
}
export const marksOf = (by: Map<string, ShownMark[]>, chapterId: string): ShownMark[] => by.get(chapterId) ?? NO_MARKS;

/** Keeping a change, or putting it back. */
export function useMarkActions() {
  const studio = useStudio();
  return {
    keep: (chapterId: string, mark: Mark) => studio.reviseWords((project, texts) => ({ project: keepMarks(project, chapterId, texts[chapterId] ?? "", [mark]), texts: {} }), "keeping a change"),
    back: (chapterId: string, mark: Mark) =>
      studio.reviseWords((project, texts) => {
        const { project: next, text } = takeBack(project, chapterId, texts[chapterId] ?? "", [mark]);
        return { project: next, texts: { [chapterId]: text } };
      }, "putting a change back"),
  };
}

/** Opens and closes the revision bar, and says which pass is being worked on. */
export function ReviseButton() {
  const { project } = useStudio();
  const { shown } = useRevising();
  const pass = activePass(project);
  return (
    <button type="button" className={shown ? "ghost notes-toggle on" : "ghost notes-toggle"} aria-pressed={shown} title={pass ? `Changes are marked as ${pass.name}` : "Revision passes: mark what you change"} onClick={() => setRevising({ shown: !shown })}>
      {pass ? <i className="pass-dot" style={{ background: pass.color }} /> : <PenIcon size={15} />} <span className="top-label">{pass?.name ?? "Revise"}</span>
    </button>
  );
}

/** Across the top of the page: the passes, and every change one after another, to keep or put back. */
export function RevisionBar({ marks }: { marks: Map<string, ShownMark[]> }) {
  const studio = useStudio();
  const { current } = useRevising();
  const { keep, back } = useMarkActions();
  const project = studio.project!;
  const passes = passesOf(project);
  const list = useMemo(() => manuscriptOrder(project).flatMap((chapterId) => (marks.get(chapterId) ?? []).map((mark) => ({ chapterId, mark }))), [project, marks]);
  const index = current ? list.findIndex((item) => item.chapterId === current.chapterId && item.mark.id === current.id) : -1;
  const go = (at: number) => {
    const item = list[(at + list.length) % list.length];
    if (!item) return setRevising({ current: null });
    if (item.chapterId !== studio.activeChapterId) studio.selectChapter(item.chapterId);
    setRevising({ current: { chapterId: item.chapterId, id: item.mark.id } });
  };
  const step = (direction: 1 | -1) => {
    if (index >= 0) return go(index + direction);
    const order = manuscriptOrder(project);
    const here = order.indexOf(studio.activeChapterId ?? "");
    const next = list.findIndex((item) => order.indexOf(item.chapterId) >= here);
    go(direction === 1 ? Math.max(0, next) : (next < 0 ? list.length : next) - 1);
  };
  /** After a change is settled, the one that takes its place in the list is next. */
  const goingOn = useRef<number | null>(null);
  useEffect(() => {
    if (goingOn.current === null) return;
    const at = goingOn.current;
    goingOn.current = null;
    if (list.length) go(Math.min(at, list.length - 1));
    else setRevising({ current: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);
  const settle = (how: typeof keep) => {
    if (index < 0) return;
    goingOn.current = index;
    how(list[index].chapterId, list[index].mark);
  };
  return (
    <div className="spotlight-bar revision-bar" role="toolbar" aria-label="Revision passes">
      <div className="pass-chips">
        {passes.map((pass, at) => (
          <PassChip key={pass.id} pass={pass} newest={at === passes.length - 1} />
        ))}
        <NewPass first={!passes.length} />
      </div>
      {passes.length > 0 && (
        <>
          <span className="find-status" aria-live="polite">
            {list.length ? `${index >= 0 ? `${(index + 1).toLocaleString()} of ` : ""}${many(list.length, "change")}` : "No changes yet"}
          </span>
          <div className="find-steps">
            <button type="button" className="icon-button" aria-label="Previous change" title="Previous change" disabled={!list.length} onClick={() => step(-1)}>
              <ChevronDownIcon size={16} style={{ transform: "rotate(180deg)" }} />
            </button>
            <button type="button" className="icon-button" aria-label="Next change" title="Next change" disabled={!list.length} onClick={() => step(1)}>
              <ChevronDownIcon size={16} />
            </button>
          </div>
          <button type="button" className="small" disabled={index < 0} title="Keep this change and stop marking it" onClick={() => settle(keep)}>
            <CheckIcon size={14} /> Keep
          </button>
          <button type="button" className="small" disabled={index < 0} title="Go back to what it said" onClick={() => settle(back)}>
            <UndoIcon size={14} /> Put back
          </button>
        </>
      )}
      <button type="button" className="icon-button" aria-label="Close, and stop showing changes" title="Close, and stop showing changes" onClick={() => setRevising({ shown: false, current: null })}>
        <CloseIcon size={14} />
      </button>
    </div>
  );
}

function NewPass({ first }: { first: boolean }) {
  const studio = useStudio();
  const [open, setOpen] = useState(first);
  const [name, setName] = useState("");
  const wrap = useRef<HTMLSpanElement>(null);
  useDismiss(open && !first, () => setOpen(false), wrap);
  const used = passesOf(studio.project).map((pass) => pass.name.toLowerCase());
  const begin = (called: string) => {
    settleTyping();
    studio.changeProject((project) => startPass(project, called), { label: "starting a pass" });
    if (studio.libraryId) void studio.makeBackup(studio.libraryId);
    setName("");
    setOpen(false);
  };
  const form = (
    <form
      className="new-pass"
      onSubmit={(event) => {
        event.preventDefault();
        begin(name);
      }}
    >
      <input autoFocus value={name} maxLength={80} placeholder="Name the pass" aria-label="Name the pass" onChange={(event) => setName(event.target.value)} />
      <button type="submit" className="primary small">
        Start
      </button>
      <div className="pass-ideas">
        {PASS_IDEAS.filter((idea) => !used.includes(idea.toLowerCase())).map((idea) => (
          <button key={idea} type="button" className="ghost small" onClick={() => begin(idea)}>
            {idea}
          </button>
        ))}
      </div>
      <p className="muted small">From now on, what you change is marked in the pass’s color. The book is backed up first.</p>
    </form>
  );
  if (first) return form;
  return (
    <span className="popover-wrap" ref={wrap}>
      <button type="button" className="icon-button" aria-label="New pass" title="New pass" aria-expanded={open} onClick={() => setOpen(!open)}>
        <PlusIcon size={15} />
      </button>
      {open && <div className="popover-menu new-pass-menu">{form}</div>}
    </span>
  );
}

function PassChip({ pass, newest }: { pass: RevisionPass; newest: boolean }) {
  const studio = useStudio();
  const { hidden } = useRevising();
  const [menu, setMenu] = useState(false);
  const wrap = useRef<HTMLSpanElement>(null);
  useDismiss(menu, () => setMenu(false), wrap);
  const project = studio.project!;
  const off = hidden.includes(pass.id);
  const active = project.revision?.active === pass.id;
  const all = Object.keys(project.revision?.bases ?? {}).flatMap((id) => chapterMarks(project, studio.texts, id).filter((mark) => mark.pass === pass.id));
  const { changes, added, removed } = countMarks(all);
  const change = (recipe: (project: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  return (
    <span className="popover-wrap" ref={wrap}>
      <button type="button" className={off ? "pass-chip off" : "pass-chip"} style={{ "--pass": pass.color } as React.CSSProperties} aria-expanded={menu} title={active ? "New changes are marked as this pass" : pass.name} onClick={() => setMenu(!menu)}>
        <i className="pass-dot" /> {pass.name} <span className="muted">{changes.toLocaleString()}</span>
        {active && <PenIcon size={12} />}
      </button>
      {menu && (
        <div className="popover-menu pass-menu" role="dialog" aria-label={pass.name}>
          <input value={pass.name} maxLength={80} aria-label="Pass name" onChange={(event) => change((current) => updatePass(current, pass.id, { name: event.target.value }), "a pass’s name", `pass:${pass.id}`)} />
          <div className="pass-colors" role="group" aria-label="Color">
            {PASS_COLORS.map((color) => (
              <button key={color} type="button" className={color === pass.color ? "on" : ""} style={{ background: color }} aria-label={`Color ${color}`} aria-pressed={color === pass.color} onClick={() => change((current) => updatePass(current, pass.id, { color }), "a pass’s color")} />
            ))}
          </div>
          <p className="muted small">
            {many(changes, "change")}: {many(added, "word")} in, {many(removed, "word")} out
          </p>
          {newest && (
            <button type="button" onClick={() => change((current) => setActive(current, !active), active ? "pausing a pass" : "going on with a pass")}>
              {active ? "Stop marking new changes" : "Go on marking changes"}
            </button>
          )}
          <button type="button" onClick={() => setRevising({ hidden: off ? hidden.filter((id) => id !== pass.id) : [...hidden, pass.id] })}>
            {off ? "Show its changes" : "Hide its changes"}
          </button>
          <button
            type="button"
            onClick={() => {
              studio.reviseWords((current, texts) => ({ project: finishPass(current, texts, pass.id), texts: {} }), "finishing a pass");
              studio.notify(`Kept everything from “${pass.name}”`, { action: { label: "Undo", run: studio.undo } });
            }}
          >
            Keep all and finish the pass
          </button>
          <button
            type="button"
            className="danger-text"
            onClick={() => {
              studio.reviseWords((current, texts) => withoutPass(current, texts, pass.id), "putting a pass back");
              studio.notify(`Put back everything from “${pass.name}”`, { action: { label: "Undo", run: studio.undo } });
            }}
          >
            Put all back and drop the pass
          </button>
        </div>
      )}
    </span>
  );
}

/** Beside a change that was clicked: what it said before, and what to do with it. */
export function MarkCard({ chapterId, mark, rect, onClose }: { chapterId: string; mark: ShownMark; rect: DOMRect; onClose: () => void }) {
  const { project } = useStudio();
  const { keep, back } = useMarkActions();
  const card = useRef<HTMLDivElement>(null);
  useDismiss(true, onClose, card);
  const pass = passesOf(project).find((item) => item.id === mark.pass);
  const below = rect.bottom + 150 < window.innerHeight;
  const was = mark.was?.type === "scene" ? "* * *" : mark.gone.map(shownText).join("").trim();
  const act = (how: typeof keep) => {
    onClose();
    how(chapterId, mark);
  };
  return (
    <div ref={card} className="note-card" role="dialog" aria-label="Change" style={{ left: Math.min(Math.max(12, rect.left), window.innerWidth - 332), ...(below ? { top: rect.bottom + 6 } : { bottom: window.innerHeight - rect.top + 6 }), ["--note" as string]: mark.color }}>
      <span className="note-kind">
        <span className="note-dot" aria-hidden="true" /> {pass?.name}
      </span>
      {was ? (
        <span>
          {mark.whole === "gone" || !mark.length ? "Taken out: " : "It said: "}“{was.length > 300 ? `${was.slice(0, 300)}…` : was}”
        </span>
      ) : (
        <span>New here</span>
      )}
      <span className="row">
        <button type="button" className="ghost small" onClick={() => act(keep)}>
          Keep
        </button>
        <button type="button" className="ghost small" onClick={() => act(back)}>
          {was ? "Put back" : "Take out"}
        </button>
      </span>
    </div>
  );
}
