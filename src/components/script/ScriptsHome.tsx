import { useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { parseFountain } from "../../model/screenplay";
import { readScriptFile, SCRIPT_FILES } from "../../state/scriptFiles";
import { useStudio } from "../../state/studio";
import type { LibraryProject } from "../../storage/library";
import { BackupsDialog } from "../Backups";
import { Dialog } from "../Dialog";
import { relativeTime } from "../Home";
import { PlusIcon, TrashIcon, UploadIcon } from "../Icons";
import { useDismiss } from "../useDismiss";

/** The Screenplays side of the projects page. */
export function ScriptsHome({ scripts }: { scripts: LibraryProject[] }) {
  const studio = useStudio();
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState("");
  const [pasting, setPasting] = useState(false);
  const [busy, setBusy] = useState(false);
  const sorted = useMemo(() => [...scripts].sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0)), [scripts]);
  const bring = async (file: File) => {
    setBusy(true);
    try {
      await studio.newScript("", await readScriptFile(file));
    } catch (reason) {
      studio.notify(reason instanceof Error ? reason.message : "That file could not be read.", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section className="home-hero">
        <h1>Screenplays</h1>
        <div className="script-shelf">
          <div className="script-tile new">
            {naming ? (
              <form className="script-sheet" onSubmit={(event) => { event.preventDefault(); void studio.newScript(title); }}>
                <input aria-label="Title" placeholder="Untitled" autoFocus value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setNaming(false); }} style={{ width: "100%" }} />
                <button type="submit" className="primary small">Create</button>
              </form>
            ) : (
              <button type="button" className="script-sheet" onClick={() => setNaming(true)}><PlusIcon /> New screenplay</button>
            )}
          </div>
          {sorted.map((script) => <ScriptTile key={script.id} script={script} />)}
        </div>
      </section>
      <section className="home-more">
        <label className="link-button import-project" title="Fountain, Final Draft or PDF">
          <UploadIcon /> {busy ? "Reading…" : "Import a script (.fountain, .fdx, .pdf)"}
          <input type="file" accept={SCRIPT_FILES} disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void bring(file);
          }} />
        </label>
        <button type="button" className="link-button" onClick={() => setPasting(true)}><UploadIcon /> Paste Fountain text</button>
      </section>
      {pasting && <PasteDialog onClose={() => setPasting(false)} />}
    </>
  );
}

function PasteDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [text, setText] = useState("");
  const script = useMemo(() => parseFountain(text), [text]);
  const scenes = script.lines.filter((line) => line.type === "scene").length;
  return createPortal(
    <Dialog title="Paste Fountain text" className="script-paste" onClose={onClose}>
      <textarea aria-label="Fountain text" autoFocus value={text} placeholder={"INT. KITCHEN - NIGHT\n\nRain on the window.\n\nMARA\nYou came back."} onChange={(event) => setText(event.target.value)} />
      <div className="row">
        <span className="muted small">{script.lines.length ? `${scenes} scene${scenes === 1 ? "" : "s"} found` : ""}</span>
        <span className="spacer" />
        <button type="button" className="ghost" onClick={onClose}>Cancel</button>
        <button type="button" className="primary" disabled={!script.lines.length} onClick={() => void studio.newScript("Untitled", script)}>Make a screenplay</button>
      </div>
    </Dialog>,
    document.body,
  );
}

function ScriptTile({ script }: { script: LibraryProject }) {
  const studio = useStudio();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [backups, setBackups] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useDismiss(!!menu, () => setMenu(null), box);
  const choose = (run: () => void) => () => {
    setMenu(null);
    run();
  };
  const finish = () => {
    if (draft?.trim() && draft.trim() !== script.title) void studio.renameProject(draft, script.id);
    setDraft(null);
  };
  if (asking) {
    return (
      <div className="script-tile" role="alertdialog" aria-label={`Delete ${script.title}?`}>
        <strong>Delete “{script.title}”?</strong>
        <span className="muted">You can restore it from Deleted.</span>
        <div className="row">
          <button type="button" className="danger" onClick={() => void studio.deleteProject(script.id)}>Move to Deleted</button>
          <button type="button" className="ghost" autoFocus onClick={() => setAsking(false)}>Keep it</button>
        </div>
      </div>
    );
  }
  const pages = script.pages ?? 1;
  return (
    <div className="script-tile" onContextMenu={(event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }); }}>
      <button type="button" className="script-sheet" aria-label={`Open ${script.title}`} onClick={() => void studio.openLibraryProject(script.id)}>
        <strong>{script.title}</strong>
        {script.author && <><span>Written by</span><span>{script.author}</span></>}
      </button>
      {draft !== null && <input aria-label="Title" autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={finish} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") setDraft(null); }} />}
      <div className="script-tile-foot">
        <span className="muted">
          {pages} page{pages === 1 ? "" : "s"}{script.scenes ? ` · ${script.scenes} scene${script.scenes === 1 ? "" : "s"}` : ""}
          <br />
          {script.updatedAt ? `Edited ${relativeTime(script.updatedAt)}` : ""}
        </span>
        <button type="button" className="icon-button" aria-label={`More for ${script.title}`} aria-haspopup="menu" onClick={(event) => { const at = event.currentTarget.getBoundingClientRect(); setMenu({ x: at.left, y: at.bottom + 4 }); }}>⋯</button>
      </div>
      {menu && createPortal(
        <div ref={box} className="popover-menu book-menu-float" role="menu" style={{ top: menu.y, left: menu.x }}>
          <button type="button" role="menuitem" onClick={choose(() => void studio.openLibraryProject(script.id))}>Open</button>
          <button type="button" role="menuitem" onClick={choose(() => setDraft(script.title))}>Rename</button>
          <button type="button" role="menuitem" onClick={choose(() => void studio.exportProject(script))}>Export project</button>
          <button type="button" role="menuitem" onClick={choose(() => setBackups(true))}>Backups</button>
          <button type="button" role="menuitem" className="danger-text" onClick={choose(() => setAsking(true))}><TrashIcon size={16} /> Delete</button>
        </div>,
        document.body,
      )}
      {backups && createPortal(<BackupsDialog id={script.id} title={script.title} onClose={() => setBackups(false)} />, document.body)}
    </div>
  );
}
