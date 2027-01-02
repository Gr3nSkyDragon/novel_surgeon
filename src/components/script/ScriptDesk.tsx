import { t, tn } from "../../i18n";
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { addEntry } from "../../model/bible";
import { passesOf } from "../../model/revisions";
import { sceneLinks } from "../../model/scriptBible";
import { ELEMENTS, scenesOf, type ScriptInfo, type ScriptLine, type ScriptScene } from "../../model/screenplay";
import { eighthsText, runtime, sceneLengths } from "../../model/scriptPages";
import type { Project } from "../../model/types";
import { requestEntry } from "../../state/bibleNav";
import { lendTyping, listenCaret, listenRewrite } from "../../state/caret";
import { lendPlace } from "../../state/notePlaces";
import { useReading } from "../../state/readAloud";
import { setRevising, useRevising } from "../../state/revising";
import { exportScript, type ScriptFormat } from "../../state/scriptFiles";
import { useStudio } from "../../state/studio";
import { ArrowRightIcon, PlusIcon } from "../Icons";
import { openPalette, Palette, type Command } from "../Palette";
import { ReadAloud, toggleReading } from "../ReadAloud";
import { MarkCard, marksOf, RevisionBar, useShownMarks } from "../RevisionBar";
import type { ShownMark } from "../revisionMarks";
import { SnapshotsDialog } from "../Snapshots";
import { TableReadDialog } from "../TableReadDialog";
import { useDismiss } from "../useDismiss";
import { ScriptCards } from "./ScriptCards";
import { layoutOf } from "./scriptDoc";
import { ScriptTitlePage } from "./ScriptTitlePage";
import { ScriptSession } from "./session";
import { useDragScroll } from "../dragScroll";
import { insertBefore, placeAt, useDragSlide } from "../dragSlide";
import "./script.css";

const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl+";
type Page = "write" | "outline" | "title" | "bible";

const StoryBibleView = lazy(() => import("../StoryBibleView").then((module) => ({ default: module.StoryBibleView })));

export function ScriptDesk({ project }: { project: Project }) {
  const studio = useStudio();
  const chapterId = project.chapters[0].id;
  const info = project.script!;
  const [last, setLast] = useState<Exclude<Page, "bible">>("write");
  // The Story Bible is a view of the whole app, so whatever opens it there opens it here.
  const page: Page = studio.view === "bible" ? "bible" : last;
  const [tool, setTool] = useState<"snapshots" | "voices" | null>(null);
  const reading = useReading();
  const revising = useRevising();
  const latest = useRef(studio);
  latest.current = studio;
  const setPage = (next: Page) => {
    if (next !== "bible") setLast(next);
    latest.current.setView(next === "bible" ? "bible" : "manuscript");
  };

  const [session] = useState(() => new ScriptSession(studio.texts[chapterId] ?? "", (text) => latest.current.updateText(chapterId, text)));
  useEffect(() => {
    session.open();
    const backs = [
      lendTyping(session.flush),
      listenRewrite(chapterId, session.load),
      lendPlace(() => ({ chapterId, ...session.savedSpot() })),
      listenCaret(chapterId, (request) => {
        setPage("write");
        window.setTimeout(() => (request.kind === "match" ? session.select(request.block, request.at, request.length) : session.goTo(0)));
      }),
    ];
    return () => {
      for (const back of backs) back();
      session.close();
    };
  }, [session]);
  useSyncExternalStore(session.subscribe, session.snapshot);

  const { doc } = session.state;
  const scenes = useMemo(() => scenesOf(session.lines), [doc, session]);
  const layout = layoutOf(doc);
  const lengths = useMemo(() => sceneLengths(layout, scenes), [layout, scenes]);
  const pages = layout.pages.length;

  const marks = useShownMarks(project, studio.texts);
  const here = marksOf(marks, chapterId);
  useEffect(() => session.showMarks(here, revising.current?.id ?? null), [session, here, revising.current]);
  const showPasses = () => {
    if (!revising.shown) setPage("write");
    setRevising({ shown: !revising.shown, current: null });
  };
  const read = () => {
    session.flush();
    if (reading.phase === "idle") setPage("write");
    // What was just typed reaches the reader with the next drawing.
    window.setTimeout(() => toggleReading(reading, chapterId));
  };

  const change = (next: Partial<ScriptInfo>, coalesce = "script") => latest.current.changeProject((current) => ({ ...current, script: { ...current.script!, ...next } }), { label: t("title page"), coalesce });
  // How long it is goes on its card on the Screenplays page.
  useEffect(() => {
    if (info.pages === pages && info.scenes === scenes.length) return;
    const timer = window.setTimeout(() => change({ pages, scenes: scenes.length }, "script-length"), 1500);
    return () => window.clearTimeout(timer);
  }, [pages, scenes.length, info.pages, info.scenes]);

  const latestRead = useRef(read);
  latestRead.current = read;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || document.querySelector(".modal-back")) return;
      if (event.key.toLowerCase() === "s" && !event.shiftKey) {
        event.preventDefault();
        void latest.current.saveNow();
        return;
      }
      if (event.shiftKey && event.code === "Space") {
        event.preventDefault();
        if (!event.repeat) latestRead.current();
        return;
      }
      const target = event.target as HTMLElement;
      const inField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
      if (page === "write" && !event.shiftKey && /^[1-7]$/.test(event.key)) {
        event.preventDefault();
        session.setElement(ELEMENTS[Number(event.key) - 1].id);
      } else if (!inField && !target.isContentEditable && page !== "title" && page !== "bible" && ["z", "y"].includes(event.key.toLowerCase())) {
        event.preventDefault();
        if (event.key.toLowerCase() === "y" || event.shiftKey) session.redo();
        else session.undo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, page]);

  const undoable = (said: string) => studio.notify(said, { action: { label: t("Undo"), run: () => void session.undo() } });
  const move = (from: number, before: number) => {
    const name = scenes[from]?.heading || t("the scene");
    if (session.moveScene(from, before)) undoable(t("Moved {name}", { name }));
  };
  const remove = (index: number) => {
    const name = scenes[index]?.heading || t("the scene");
    session.removeScene(index);
    undoable(t("Deleted {name}", { name }));
  };
  const open = (index: number) => {
    setPage("write");
    // The page has to be there before the cursor can go to it.
    window.setTimeout(() => session.goTo(scenes[index].at), 0);
  };
  const current = session.at;
  const sceneNow = scenes.filter((scene) => scene.at <= current).at(-1) ?? null;
  const pageNow = layout.starts.reduce((found, start) => (start.line < current || (start.line === current && start.at === 0) ? start.page : found), 1);

  const save = (format: ScriptFormat) => void exportScript(format, project.title, info, session.lines).catch((reason: unknown) => studio.notify(reason instanceof Error ? reason.message : t("That could not be exported."), { tone: "error" }));
  const passes = passesOf(project).length;
  const tools: (Command & { hint?: string })[] = [
    { name: t("Snapshots"), also: "versions compare restore", run: () => setTool("snapshots") },
    { name: revising.shown ? t("Hide Revision Passes") : t("Revision Passes"), also: "track changes", hint: passes ? tn(passes, "{passes} pass", "{passes} passes", { passes }) : t("Color what you change"), run: showPasses },
    { name: reading.phase === "playing" || reading.phase === "waiting" ? t("Pause Reading") : t("Read Aloud"), keys: `${MOD}Shift+Space`, also: "listen voice", run: read },
    { name: t("Table Read"), also: "voices cast", hint: t("A voice for each character"), run: () => setTool("voices") },
  ];
  const commands: Command[] = [
    ...PAGES.map(([id, label]) => ({ name: label, run: () => setPage(id) })),
    ...tools,
    ...FORMATS.map(([format, label]) => ({ name: t("Export as {label}", { label }), run: () => save(format) })),
    ...scenes.map((scene, index) => ({ name: scene.heading || t("Untitled Scene"), keys: t("Scene {index}", { index: index + 1 }), run: () => open(index) })),
    { name: t("All Screenplays"), also: "close home", run: () => void studio.closeProject() },
  ];

  return (
    <div className="script-desk">
      <header className="script-top">
        <button type="button" className="ghost small script-back" onClick={() => void studio.closeProject()} title={t("Save and go back to your screenplays")}>
          <span className="turned" aria-hidden="true"><ArrowRightIcon size={15} /></span>{" "}{t("Screenplays")}
        </button>
        <h1>{project.title}</h1>
        <div className="segmented" role="tablist" aria-label={t("Pages")}>
          {PAGES.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={page === id} className={page === id ? "on" : ""} onClick={() => setPage(id)}>{label}</button>
          ))}
        </div>
        <span className="spacer" />
        <button type="button" className="ghost small" disabled={!session.canUndo} onClick={session.undo}>{t("Undo")}</button>
        <button type="button" className="ghost small" disabled={!session.canRedo} onClick={session.redo}>{t("Redo")}</button>
        <TopMenu label={t("Tools")}>
          {[...tools, { name: t("Go to Anything"), keys: `${MOD}P`, run: openPalette } as (typeof tools)[number]].map((item) => (
            <button key={item.name} type="button" role="menuitem" onClick={item.run}>{item.name} <span className="muted">{item.keys ?? item.hint}</span></button>
          ))}
        </TopMenu>
        <TopMenu label={t("Export")} primary>
          {FORMATS.map(([format, label]) => <button key={format} type="button" role="menuitem" onClick={() => save(format)}>{label}</button>)}
        </TopMenu>
      </header>
      {studio.error && (
        <div className="banner" role="alert">
          <span>{studio.error}</span>
          <button type="button" className="ghost" onClick={studio.dismissError}>{t("Dismiss")}</button>
        </div>
      )}
      <div className="script-body">
        {page === "write" && (
          <>
            <aside className="script-side">
              <SceneList scenes={scenes} lengths={lengths} current={sceneNow} onOpen={(index) => session.goTo(scenes[index].at)} onMove={move} />
              {sceneNow && <SceneLinks project={project} lines={session.lines} scene={sceneNow} />}
              <section className="script-elements" aria-label={t("This Line Is")}>
                <h2>{t("This Line Is")}</h2>
                {ELEMENTS.map(({ id, label }, index) => (
                  <button key={id} type="button" className={session.element === id ? "on" : ""} aria-pressed={session.element === id} onMouseDown={(event) => event.preventDefault()} onClick={() => session.setElement(id)}>
                    {label} <kbd>{MOD}{index + 1}</kbd>
                  </button>
                ))}
              </section>
            </aside>
            <ScriptPage session={session} pages={pages} marks={here} chapterId={chapterId}>
              {revising.shown && <RevisionBar marks={marks} />}
            </ScriptPage>
          </>
        )}
        {page === "outline" && <ScriptCards session={session} scenes={scenes} lengths={lengths} omitted={info.omitted ?? []} onOpen={open} onMove={move} onRemove={remove} />}
        {page === "title" && <ScriptTitlePage title={project.title} info={info} onTitle={(title) => void studio.renameProject(title)} onChange={change} />}
        {page === "bible" && <Suspense fallback={<div className="view-loading">{t("Opening…")}</div>}><StoryBibleView /></Suspense>}
      </div>
      <footer className="script-foot">
        <span>{page === "write" ? t("Page {pageNow} of {pages}", { pageNow, pages }) : tn(pages, "{pages} page", "{pages} pages", { pages })}</span>
        <span>{page === "write" && sceneNow ? t("Scene {indexOf} of {scenes}", { indexOf: scenes.indexOf(sceneNow) + 1, scenes: scenes.length }) : tn(scenes.length, "{scenes} scene", "{scenes} scenes", { scenes: scenes.length })}</span>
        <span title={t("About a minute a page")}>{runtime(layout)}</span>
        <span className="spacer" />
        {studio.saveState === "error" && <span className="save-state error" role="status">{t("Can’t save. Trying again…")}</span>}
      </footer>
      <ReadAloud
        onTableRead={() => setTool("voices")}
        onLine={(line, follow) => {
          if (follow) setPage("write");
          const show = () => session.showReading(line && { line: line.block, from: line.at, to: line.at + line.length }, follow);
          if (follow) window.setTimeout(show);
          else show();
        }}
      />
      <Palette commands={commands} />
      {tool === "snapshots" && <SnapshotsDialog id={chapterId} onClose={() => setTool(null)} />}
      {tool === "voices" && <TableReadDialog onClose={() => setTool(null)} />}
    </div>
  );
}

const PAGES = [["write", t("Write")], ["outline", t("Outline")], ["title", t("Title Page")], ["bible", t("Story Bible")]] as const;
const FORMATS = [["pdf", t("PDF")], ["fdx", t("Final Draft (.fdx)")], ["fountain", t("Fountain (.fountain)")]] as const;

/** Who and what in the Story Bible the scene names. */
function SceneLinks({ project, lines, scene }: { project: Project; lines: ScriptLine[]; scene: ScriptScene }) {
  const studio = useStudio();
  const { entries, missing } = useMemo(() => sceneLinks(project, lines, scene), [project, lines, scene]);
  if (!entries.length && !missing.length) return null;
  const add = (name: string) => {
    studio.changeProject((current) => addEntry(current, "character", name).project, { label: t("adding {name}", { name }) });
    studio.notify(t("Added {name} to the Story Bible", { name }), { action: { label: t("Undo"), run: studio.undo } });
  };
  return (
    <section className="script-links" aria-label={t("In This Scene")}>
      <h2>{t("In This Scene")}</h2>
      <div className="bible-chips">
        {entries.map((entry) => (
          <button key={entry.id} type="button" className="bible-chip" title={entry.summary || t("Open in the Story Bible")} onClick={() => { requestEntry(entry.id); studio.setView("bible"); }}>{entry.name}</button>
        ))}
        {missing.map((name) => (
          <button key={name} type="button" className="bible-chip missing" title={t("Add {name} to the Story Bible", { name })} onClick={() => add(name)}><PlusIcon size={11} /> {name}</button>
        ))}
      </div>
    </section>
  );
}

function ScriptPage({ session, pages, marks, chapterId, children }: { session: ScriptSession; pages: number; marks: ShownMark[]; chapterId: string; children: ReactNode }) {
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const undo = session.mount(place.current!);
    session.focus();
    return undo;
  }, [session]);
  const { menu } = session;
  const [picked, setPicked] = useState<{ mark: ShownMark; rect: DOMRect } | null>(null);
  return (
    <div className="script-scroll" onClick={(event) => {
      const spot = (event.target as HTMLElement).closest<HTMLElement>("[data-mark]");
      const mark = spot && marks.find((item) => item.id === spot.dataset.mark);
      if (mark) setPicked({ mark, rect: spot.getBoundingClientRect() });
    }}>
      {picked && createPortal(<MarkCard chapterId={chapterId} mark={picked.mark} rect={picked.rect} onClose={() => setPicked(null)} />, document.body)}
      {children}
      <div className="script-sheets" style={{ "--pages": pages } as React.CSSProperties} onMouseDown={(event) => {
        // The white below the last line is still the page.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        session.focus();
      }}>
        <div ref={place} className="script-paper" />
      </div>
      {menu && (
        <div className="popover-menu script-menu" role="listbox" aria-label={t("Suggestions")} style={{ left: menu.left, top: Math.min(menu.top, window.innerHeight - 40 - menu.options.length * 32) }}>
          {menu.options.map((option, index) => (
            <button key={option} type="button" role="option" aria-selected={index === menu.index && menu.chosen} className={index === menu.index ? "on" : ""} onMouseDown={(event) => event.preventDefault()} onClick={() => session.pick(option)}>
              {option} {index === menu.index && <kbd>{menu.chosen ? t("Enter") : t("Tab")}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SceneList({ scenes, lengths, current, onOpen, onMove }: { scenes: ScriptScene[]; lengths: number[]; current: ScriptScene | null; onOpen: (index: number) => void; onMove: (from: number, before: number) => void }) {
  const list = useRef<HTMLOListElement>(null);
  const slide = useDragSlide<number>(list, (_, place, from) => onMove(from, insertBefore(place, from)));
  useDragScroll(list, !!slide.drag);
  const at = current ? scenes.indexOf(current) : -1;
  useEffect(() => {
    list.current?.children[at]?.scrollIntoView({ block: "nearest" });
  }, [at]);
  return (
    <nav className="script-scenes" aria-label={t("Scenes")}>
      <h2>{t("Scenes")}</h2>
      {scenes.length === 0 && <p className="muted small">{t("Type INT. or EXT. to start one.")}</p>}
      <ol ref={list} {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, "li[data-slide]", event))}>
        {slide.fill(scenes, (scene) => String(scenes.indexOf(scene)), slide.drag?.spot, (scene, index) => (
          <li key={index} className={(index === at ? "on" : "") + slide.away(String(index))} data-slide="" draggable onDragStart={(event) => (event.dataTransfer.setData("text/plain", ""), slide.start(event, String(index), index))} onDragEnd={slide.cancel}>
            <button
              type="button"
              title={t("Drag to move, or press Alt+Up or Alt+Down")}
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
              <span className="scene-name">{scene.heading || t("Untitled Scene")}</span>
              <span className="scene-length" title={t("Eighths of a page")}>{eighthsText(lengths[index])}</span>
            </button>
          </li>
        ), "li")}
      </ol>
    </nav>
  );
}

function TopMenu({ label, primary, children }: { label: string; primary?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(open, () => setOpen(false), box);
  return (
    <div className="script-export" ref={box}>
      <button type="button" className={primary ? "primary small" : "ghost small"} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</button>
      {open && <div className="popover-menu" role="menu" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}
