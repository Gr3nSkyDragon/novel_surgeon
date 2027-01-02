import { t, tn, tnx } from "../../i18n";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { parseFountain } from "../../model/screenplay";
import { readScriptFile, SCRIPT_FILES } from "../../state/scriptFiles";
import { useStudio } from "../../state/studio";
import type { LibraryProject } from "../../storage/library";
import { BackupsDialog } from "../Backups";
import { AdaptDialog } from "./AdaptDialog";
import { DeleteBookDialog } from "../DeleteBookDialog";
import { Dialog } from "../Dialog";
import { FloatingMenu } from "../FloatingMenu";
import { relativeTime } from "../Home";
import { BooksIcon, PlusIcon, TrashIcon, UploadIcon } from "../Icons";
import { useDismiss } from "../useDismiss";

/** The Screenplays side of the projects page. */
export function ScriptsHome({ scripts, rowEnd }: { scripts: LibraryProject[]; rowEnd: ReactNode }) {
  const studio = useStudio();
  const [naming, setNaming] = useState(false);
  const [title, setTitle] = useState("");
  const [pasting, setPasting] = useState(false);
  const [adapting, setAdapting] = useState(false);
  const [busy, setBusy] = useState(false);
  const novels = useMemo(() => studio.projects.filter((item) => item.kind !== "screenplay"), [studio.projects]);
  const sorted = useMemo(() => [...scripts].sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0)), [scripts]);
  const bring = async (file: File) => {
    setBusy(true);
    try {
      await studio.newScript("", await readScriptFile(file));
    } catch (reason) {
      studio.notify(reason instanceof Error ? reason.message : t("That file could not be read."), { tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <section className="home-hero">
        <h1>{t("Screenplays")}</h1>
        <div className="script-shelf">
          <div className="script-tile new">
            {naming ? (
              <form className="script-sheet" onSubmit={(event) => { event.preventDefault(); void studio.newScript(title); }}>
                <input aria-label={t("Title")} placeholder={t("Untitled")} autoFocus value={title} onChange={(event) => setTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setNaming(false); }} style={{ width: "100%" }} />
                <button type="submit" className="primary small">{t("Create")}</button>
              </form>
            ) : (
              <button type="button" className="script-sheet" onClick={() => setNaming(true)}><PlusIcon />{" "}{t("New screenplay")}</button>
            )}
          </div>
          {sorted.map((script) => <ScriptTile key={script.id} script={script} />)}
        </div>
      </section>
      <section className="home-more">
        <label className="link-button import-project" title={t("Fountain, Final Draft or PDF")}>
          <UploadIcon /> {busy ? t("Reading…") : t("Import a script (.fountain, .fdx, .pdf)")}
          <input type="file" accept={SCRIPT_FILES} disabled={busy} onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void bring(file);
          }} />
        </label>
        <button type="button" className="link-button" onClick={() => setPasting(true)}><UploadIcon />{" "}{t("Paste Fountain text")}</button>
        {novels.length > 0 && <button type="button" className="link-button" onClick={() => setAdapting(true)}><BooksIcon size={16} />{" "}{t("Adapt a novel")}</button>}
        {rowEnd}
      </section>
      {adapting && <AdaptDialog novels={novels} onClose={() => setAdapting(false)} />}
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
    <Dialog title={t("Paste Fountain text")} className="script-paste" onClose={onClose}>
      <textarea aria-label={t("Fountain text")} autoFocus value={text} placeholder={t("INT. KITCHEN - NIGHT\n\nRain on the window.\n\nMARA\nYou came back.")} onChange={(event) => setText(event.target.value)} />
      <div className="row">
        <span className="muted small">{script.lines.length ? tn(scenes, "{scenes} scene found", "{scenes} scenes found", { scenes }) : ""}</span>
        <span className="spacer" />
        <button type="button" className="ghost" onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className="primary" disabled={!script.lines.length} onClick={() => void studio.newScript("Untitled", script)}>{t("Make a screenplay")}</button>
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
  const pages = script.pages ?? 1;
  return (
    <div className="script-tile" onContextMenu={(event) => { event.preventDefault(); setMenu({ x: event.clientX, y: event.clientY }); }}>
      <button type="button" className="script-sheet" aria-label={t("Open {title}", { title: script.title })} onClick={() => void studio.openLibraryProject(script.id)}>
        <strong>{script.title}</strong>
        {script.author && <><span>{t("Written by")}</span><span>{script.author}</span></>}
      </button>
      {draft !== null && <input aria-label={t("Title")} autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} onBlur={finish} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); if (event.key === "Escape") setDraft(null); }} />}
      <div className="script-tile-foot">
        <span className="muted">
          {tnx(pages, "{pages} page{x}{x2}{x3}", "{pages} pages{x}{x2}{x3}", { pages, x: script.scenes ? tn(script.scenes, " · {scenes} scene", " · {scenes} scenes", { scenes: script.scenes }) : "", x2: <br />, x3: script.updatedAt ? t("Edited {relativeTime}", { relativeTime: relativeTime(script.updatedAt) }) : "" })}
        </span>
        <button type="button" className="icon-button" aria-label={t("More for {title}", { title: script.title })} aria-haspopup="menu" onClick={(event) => { const at = event.currentTarget.getBoundingClientRect(); setMenu({ x: at.left, y: at.bottom + 4 }); }}>⋯</button>
      </div>
      {menu && (
        <FloatingMenu at={menu} box={box}>
          <button type="button" role="menuitem" onClick={choose(() => void studio.openLibraryProject(script.id))}>{t("Open")}</button>
          <button type="button" role="menuitem" onClick={choose(() => setDraft(script.title))}>{t("Rename")}</button>
          <button type="button" role="menuitem" onClick={choose(() => void studio.exportProject(script))}>{t("Export project")}</button>
          <button type="button" role="menuitem" onClick={choose(() => setBackups(true))}>{t("Backups")}</button>
          <button type="button" role="menuitem" className="danger-text" onClick={choose(() => setAsking(true))}><TrashIcon size={16} />{" "}{t("Delete")}</button>
        </FloatingMenu>
      )}
      {asking && <DeleteBookDialog id={script.id} title={script.title} onClose={() => setAsking(false)} />}
      {backups && createPortal(<BackupsDialog id={script.id} title={script.title} onClose={() => setBackups(false)} />, document.body)}
    </div>
  );
}
