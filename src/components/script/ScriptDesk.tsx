import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { ELEMENTS, parseFountain, scenesOf, type ScriptInfo, type ScriptScene } from "../../model/screenplay";
import { eighthsText, runtime, sceneLengths } from "../../model/scriptPages";
import type { Project } from "../../model/types";
import { lendTyping } from "../../state/caret";
import { exportScript, type ScriptFormat } from "../../state/scriptFiles";
import { useStudio } from "../../state/studio";
import { ArrowRightIcon, CheckIcon } from "../Icons";
import { useDismiss } from "../useDismiss";
import { ScriptCards } from "./ScriptCards";
import { layoutOf } from "./scriptDoc";
import { ScriptTitlePage } from "./ScriptTitlePage";
import { ScriptSession } from "./session";
import "./script.css";

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
type Page = "write" | "outline" | "title";

export function ScriptDesk({ project }: { project: Project }) {
  const studio = useStudio();
  const chapterId = project.chapters[0].id;
  const info = project.script!;
  const [page, setPage] = useState<Page>("write");
  const latest = useRef(studio);
  latest.current = studio;

  const [session] = useState(() => new ScriptSession(parseFountain(studio.texts[chapterId] ?? "").lines, (text) => latest.current.updateText(chapterId, text)));
  useEffect(() => {
    session.open();
    const back = lendTyping(session.flush);
    return () => {
      back();
      session.close();
    };
  }, [session]);
  useSyncExternalStore(session.subscribe, session.snapshot);

  const { doc } = session.state;
  const scenes = useMemo(() => scenesOf(session.lines), [doc, session]);
  const layout = layoutOf(doc);
  const lengths = useMemo(() => sceneLengths(layout, scenes), [layout, scenes]);
  const pages = layout.pages.length;

  const change = (next: Partial<ScriptInfo>, coalesce = "script") => latest.current.changeProject((current) => ({ ...current, script: { ...current.script!, ...next } }), { label: "title page", coalesce });
  // How long it is goes on its card on the Screenplays page.
  useEffect(() => {
    if (info.pages === pages && info.scenes === scenes.length) return;
    const timer = window.setTimeout(() => change({ pages, scenes: scenes.length }, "script-length"), 1500);
    return () => window.clearTimeout(timer);
  }, [pages, scenes.length, info.pages, info.scenes]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || document.querySelector(".modal-back")) return;
      if (event.key.toLowerCase() === "s" && !event.shiftKey) {
        event.preventDefault();
        void latest.current.saveNow();
        return;
      }
      const target = event.target as HTMLElement;
      const inField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
      if (page === "write" && !event.shiftKey && /^[1-7]$/.test(event.key)) {
        event.preventDefault();
        session.setElement(ELEMENTS[Number(event.key) - 1].id);
      } else if (!inField && !target.isContentEditable && page !== "title" && ["z", "y"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        if (event.key.toLowerCase() === "y" || event.shiftKey) session.redo();
        else session.undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, page]);

  const undoable = (said: string) => studio.notify(said, { action: { label: "Undo", run: () => void session.undo() } });
  const move = (from: number, before: number) => {
    const name = scenes[from]?.heading || "the scene";
    if (session.moveScene(from, before)) undoable(`Moved ${name}`);
  };
  const remove = (index: number) => {
    const name = scenes[index]?.heading || "the scene";
    session.removeScene(index);
    undoable(`Deleted ${name}`);
  };
  const open = (index: number) => {
    setPage("write");
    // The page has to be there before the cursor can go to it.
    window.setTimeout(() => session.goTo(scenes[index].at), 0);
  };
  const current = session.at;
  const sceneNow = scenes.filter((scene) => scene.at <= current).at(-1) ?? null;
  const pageNow = layout.starts.reduce((found, start) => (start.line < current || (start.line === current && start.at === 0) ? start.page : found), 1);

  return (
    <div className="script-desk">
      <header className="script-top">
        <button type="button" className="ghost small script-back" onClick={() => void studio.closeProject()} title="Save and go back to your screenplays">
          <span className="turned" aria-hidden="true"><ArrowRightIcon size={15} /></span> Screenplays
        </button>
        <h1>{project.title}</h1>
        <div className="segmented" role="tablist" aria-label="Pages">
          {([["write", "Write"], ["outline", "Outline"], ["title", "Title page"]] as const).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={page === id} className={page === id ? "on" : ""} onClick={() => setPage(id)}>{label}</button>
          ))}
        </div>
        <span className="spacer" />
        <button type="button" className="ghost small" disabled={!session.canUndo} onClick={session.undo}>Undo</button>
        <button type="button" className="ghost small" disabled={!session.canRedo} onClick={session.redo}>Redo</button>
        <ExportMenu onExport={(format) => exportScript(format, project.title, info, session.lines).catch((reason: unknown) => studio.notify(reason instanceof Error ? reason.message : "That could not be exported.", { tone: "error" }))} />
      </header>
      {studio.error && (
        <div className="banner" role="alert">
          <span>{studio.error}</span>
          <button type="button" className="ghost" onClick={studio.dismissError}>Dismiss</button>
        </div>
      )}
      <div className="script-body">
        {page === "write" && (
          <>
            <aside className="script-side">
              <SceneList scenes={scenes} lengths={lengths} current={sceneNow} onOpen={(index) => session.goTo(scenes[index].at)} onMove={move} />
              <section className="script-elements" aria-label="This line is">
                <h2>This line is</h2>
                {ELEMENTS.map(({ id, label }, index) => (
                  <button key={id} type="button" className={session.element === id ? "on" : ""} aria-pressed={session.element === id} onMouseDown={(event) => event.preventDefault()} onClick={() => session.setElement(id)}>
                    {label} <kbd>{MOD}{index + 1}</kbd>
                  </button>
                ))}
              </section>
            </aside>
            <ScriptPage session={session} pages={pages} />
          </>
        )}
        {page === "outline" && <ScriptCards session={session} scenes={scenes} lengths={lengths} omitted={info.omitted ?? []} onOpen={open} onMove={move} onRemove={remove} />}
        {page === "title" && <ScriptTitlePage title={project.title} info={info} onTitle={(title) => void studio.renameProject(title)} onChange={change} />}
      </div>
      <footer className="script-foot">
        <span>{page === "write" ? `Page ${pageNow} of ${pages}` : `${pages} page${pages === 1 ? "" : "s"}`}</span>
        <span>{page === "write" && sceneNow ? `Scene ${scenes.indexOf(sceneNow) + 1} of ${scenes.length}` : `${scenes.length} scene${scenes.length === 1 ? "" : "s"}`}</span>
        <span title="About a minute a page">{runtime(layout)}</span>
        <span className="spacer" />
        <span className={`save-state ${studio.saveState}`} role="status">
          {studio.saveState === "saved" && <CheckIcon size={14} />}
          {studio.saveState === "error" ? "Retrying save…" : studio.saveState === "saved" ? "Saved" : "Saving…"}
        </span>
      </footer>
    </div>
  );
}

function ScriptPage({ session, pages }: { session: ScriptSession; pages: number }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const undo = session.mount(place.current!);
    session.focus();
    return undo;
  }, [session]);
  const { menu } = session;
  return (
    <div className="script-scroll">
      <div className="script-sheets" style={{ "--pages": pages } as React.CSSProperties} onMouseDown={(event) => {
        // The white below the last line is still the page.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        session.focus();
      }}>
        <div ref={place} className="script-paper" />
      </div>
      {menu && (
        <div className="popover-menu script-menu" role="listbox" aria-label="Suggestions" style={{ left: menu.left, top: Math.min(menu.top, window.innerHeight - 40 - menu.options.length * 32) }}>
          {menu.options.map((option, index) => (
            <button key={option} type="button" role="option" aria-selected={index === menu.index && menu.chosen} className={index === menu.index ? "on" : ""} onMouseDown={(event) => event.preventDefault()} onClick={() => session.pick(option)}>
              {option} {index === menu.index && <kbd>{menu.chosen ? "Enter" : "Tab"}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Dragging something along a list: which one, and which it would go before. */
export function useDragOrder(count: number, onMove: (from: number, before: number) => void, across = false) {
  const [from, setFrom] = useState<number | null>(null);
  const [before, setBefore] = useState<number | null>(null);
  const end = () => {
    setFrom(null);
    setBefore(null);
  };
  const props = (index: number) => ({
    draggable: true,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", "");
      setFrom(index);
    },
    onDragOver: (event: DragEvent) => {
      if (from === null) return;
      event.preventDefault();
      const box = event.currentTarget.getBoundingClientRect();
      setBefore(index + ((across ? event.clientX > box.left + box.width / 2 : event.clientY > box.top + box.height / 2) ? 1 : 0));
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (from !== null && before !== null) onMove(from, before);
      end();
    },
    onDragEnd: end,
  });
  const mark = (index: number) => (from === null || before === null || before === from || before === from + 1 ? "" : before === index ? "drop-before" : before === count && index === count - 1 ? "drop-after" : "");
  return { props, mark, from };
}

function SceneList({ scenes, lengths, current, onOpen, onMove }: { scenes: ScriptScene[]; lengths: number[]; current: ScriptScene | null; onOpen: (index: number) => void; onMove: (from: number, before: number) => void }) {
  const drag = useDragOrder(scenes.length, onMove);
  const list = useRef<HTMLOListElement>(null);
  const at = current ? scenes.indexOf(current) : -1;
  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: "nearest" });
  }, [at]);
  return (
    <nav className="script-scenes" aria-label="Scenes">
      <h2>Scenes</h2>
      {scenes.length === 0 && <p className="muted small">Type INT. or EXT. to start one.</p>}
      <ol ref={list}>
        {scenes.map((scene, index) => (
          <li key={index} className={[index === at ? "on" : "", drag.mark(index), drag.from === index ? "dragging" : ""].filter(Boolean).join(" ")} {...drag.props(index)}>
            <button
              type="button"
              title="Drag to move, or press Alt+Up or Alt+Down"
              aria-current={index === at || undefined}
              onClick={() => onOpen(index)}
              onKeyDown={(event) => {
                if (!event.altKey || !["ArrowUp", "ArrowDown"].includes(event.key)) return;
                event.preventDefault();
                const to = event.key === "ArrowUp" ? index - 1 : index + 1;
                if (to < 0 || to >= scenes.length) return;
                onMove(index, event.key === "ArrowUp" ? index - 1 : index + 2);
                (list.current?.children[to]?.firstElementChild as HTMLElement | null)?.focus();
              }}
            >
              <span className="scene-number">{index + 1}</span>
              <span className="scene-name">{scene.heading || "Untitled scene"}</span>
              <span className="scene-length" title="Eighths of a page">{eighthsText(lengths[index])}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function ExportMenu({ onExport }: { onExport: (format: ScriptFormat) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), box);
  return (
    <div className="script-export" ref={box}>
      <button type="button" className="primary small" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>Export</button>
      {open && (
        <div className="popover-menu" role="menu">
          {([["pdf", "PDF"], ["fdx", "Final Draft (.fdx)"], ["fountain", "Fountain (.fountain)"]] as const).map(([format, label]) => (
            <button key={format} type="button" role="menuitem" onClick={() => { setOpen(false); onExport(format); }}>{label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

