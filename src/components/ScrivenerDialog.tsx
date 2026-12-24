import { useState, type DragEvent } from "react";
import type { ScrivenerFiles, ScrivenerReport } from "../model/importScrivener";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { FolderIcon, UploadIcon } from "./Icons";

const TOO_BIG = 1024 * 1024 * 1024;

/** Every file of a folder that was dropped in. A Mac shows a .scriv as one file, but it is a folder too. */
async function dropped(entry: FileSystemEntry, files: ScrivenerFiles): Promise<void> {
  const path = entry.fullPath.replace(/^\//, "");
  if (entry.isFile) {
    files.set(path, async () => (await new Promise<File>((done, fail) => (entry as FileSystemFileEntry).file(done, fail))).arrayBuffer());
    return;
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  // It hands them over a hundred at a time.
  for (;;) {
    const some = await new Promise<FileSystemEntry[]>((done, fail) => reader.readEntries(done, fail));
    if (!some.length) return;
    for (const one of some) await dropped(one, files);
  }
}

async function unzipped(file: File): Promise<ScrivenerFiles> {
  if (file.size > TOO_BIG) throw new Error("That file is too large to import.");
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => {
    throw new Error("That file is not a zip. Choose the .scriv folder itself, or a zip of it.");
  });
  return new Map(Object.values(zip.files).filter((entry) => !entry.dir).map((entry) => [entry.name, () => entry.async("arraybuffer")]));
}

export function ScrivenerDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const start = async (gather: () => Promise<ScrivenerFiles>) => {
    setBusy(true);
    setError(null);
    try {
      const problem = await studio.importScrivener(await gather());
      if (problem) setError(problem);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "That could not be read.");
    } finally {
      setBusy(false);
    }
  };
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    // The list is emptied as soon as this returns, so the entries are taken now.
    const entry = event.dataTransfer.items[0]?.webkitGetAsEntry();
    const file = event.dataTransfer.files[0];
    if (entry?.isDirectory) void start(async () => { const files: ScrivenerFiles = new Map(); await dropped(entry, files); return files; });
    else if (file) void start(() => unzipped(file));
  };
  return (
    <Dialog title="Import from Scrivener" className="scrivener" onClose={() => !busy && onClose()}>
      <div className={over ? "scrivener-drop over" : "scrivener-drop"} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        {busy ? (
          <p role="status">Reading the project…</p>
        ) : (
          <>
            <p>Drop your <strong>.scriv</strong> project here, or choose it.</p>
            <div className="row">
              <label className="button-label primary">
                <FolderIcon /> Choose the .scriv folder
                <input
                  type="file"
                  ref={(input) => input?.setAttribute("webkitdirectory", "")}
                  onChange={(event) => {
                    const chosen = [...(event.target.files ?? [])];
                    event.target.value = "";
                    if (chosen.length) void start(async () => new Map(chosen.map((file) => [file.webkitRelativePath || file.name, () => file.arrayBuffer()])));
                  }}
                />
              </label>
              <label className="button-label">
                <UploadIcon /> Choose a zip of it
                <input
                  type="file"
                  accept=".zip"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void start(() => unzipped(file));
                  }}
                />
              </label>
            </div>
            <p className="muted small">On a Mac, where the project looks like a single file, drop it here.</p>
          </>
        )}
      </div>
      {error && <p className="danger-text" role="alert">{error}</p>}
      <p className="muted small">It becomes a new book, and the Scrivener project isn’t changed. Chapters, scenes, synopses and notes come along, characters and places go in the Story Bible, and research goes on the Scratchpad. Pictures and PDFs are left out. If the project is open in Scrivener, close it first so everything is saved.</p>
    </Dialog>
  );
}

const some = (count: number, one: string, more = `${one}s`) => (count ? [`${count.toLocaleString()} ${count === 1 ? one : more}`] : []);

export function scrivenerSaid(title: string, report: ScrivenerReport): string {
  const came = [...some(report.chapters, "chapter"), ...some(report.entries, "Story Bible entry", "Story Bible entries"), ...some(report.notes, "note"), ...some(report.pages, "page on the Scratchpad", "pages on the Scratchpad"), ...some(report.cut, "piece in Cut Content", "pieces in Cut Content")];
  const said = [`Imported ${title}${came.length ? `: ${came.join(", ")}` : ""}.`];
  if (report.skipped) said.push(`${some(report.skipped, "picture or file", "pictures and files")[0]} left out.`);
  if (report.unread.length) said.push(`Could not read ${report.unread.slice(0, 3).map((name) => `“${name}”`).join(", ")}${report.unread.length > 3 ? ` and ${report.unread.length - 3} more` : ""}.`);
  return said.join(" ");
}
