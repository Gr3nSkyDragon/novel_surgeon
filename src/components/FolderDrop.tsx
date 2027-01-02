import { t } from "../i18n";
import { useState, type DragEvent, type ReactNode } from "react";
import type { ScrivenerFiles } from "../model/importScrivener";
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
  if (file.size > TOO_BIG) throw new Error(t("That file is too large to import."));
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => {
    throw new Error(t("That file is not a zip. Choose the folder itself, or a zip of it."));
  });
  return new Map(Object.values(zip.files).filter((entry) => !entry.dir).map((entry) => [entry.name, () => entry.async("arraybuffer")]));
}

/** Takes a whole folder in: dropped, chosen, or as a zip. `onFiles` reads it, and what it throws is shown. */
export function FolderDrop({ children, folder, zip, busyText, onFiles, onBusy }: { children: ReactNode; folder: string; zip: string; busyText: string; onFiles: (files: ScrivenerFiles) => Promise<void>; onBusy?: (busy: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const start = async (gather: () => Promise<ScrivenerFiles>) => {
    setBusy(true);
    onBusy?.(true);
    setError(null);
    try {
      await onFiles(await gather());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("That could not be read."));
    } finally {
      setBusy(false);
      onBusy?.(false);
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
    <>
      <div className={over ? "scrivener-drop over" : "scrivener-drop"} onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        {busy ? (
          <p role="status">{busyText}</p>
        ) : (
          <>
            {children}
            <div className="row">
              <label className="button-label primary">
                <FolderIcon /> {folder}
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
                <UploadIcon /> {zip}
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
          </>
        )}
      </div>
      {error && <p className="danger-text" role="alert">{error}</p>}
    </>
  );
}
