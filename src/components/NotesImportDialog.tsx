import { t } from "../i18n";
import { useState } from "react";
import { ENTRY_KINDS } from "../model/bible";
import { readNotes, type FolderUse, type NotesReport, type Vault } from "../model/importNotes";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { FolderDrop } from "./FolderDrop";
import { some } from "./ScrivenerDialog";

const USES: { id: FolderUse; label: string }[] = [{ id: "chapters", label: t("Manuscript") }, ...ENTRY_KINDS.map(({ id, plural }) => ({ id, label: plural })), { id: "research", label: t("Research") }, { id: "skip", label: t("Leave Out") }];

/** A folder of Markdown notes, an Obsidian vault say, as a new book or into the open one. */
export function NotesImportDialog({ into, onClose }: { into: "new" | "open"; onClose: () => void }) {
  const studio = useStudio();
  const [busy, setBusy] = useState(false);
  const [vault, setVault] = useState<Vault | null>(null);
  const [uses, setUses] = useState<Map<string, FolderUse>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const put = (path: string, use: FolderUse) => {
    const was = uses.get(path);
    // The folders in it come along, unless they were already going somewhere else.
    setUses(new Map([...uses].map(([other, now]) => [other, other === path || (now === was && path && other.startsWith(`${path}/`)) ? use : now])));
  };
  const run = async () => {
    setBusy(true);
    setError(null);
    const problem = await studio.importNotes(vault!, uses, into === "new");
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  };
  return (
    <Dialog title={t("Import Notes")} className="scrivener" onClose={() => !busy && onClose()}>
      {!vault ? (
        <FolderDrop
          folder={t("Choose the Folder")}
          zip={t("Choose a Zip of It")}
          busyText={t("Reading the notes…")}
          onBusy={setBusy}
          onFiles={async (files) => {
            const read = await readNotes(files);
            setUses(new Map(read.folders.map((folder) => [folder.path, folder.use])));
            setVault(read);
          }}
        >
          <p>{t("Drop an Obsidian vault or a folder of Markdown here.")}</p>
        </FolderDrop>
      ) : (
        <>
          <ul className="notes-folders">
            {vault.folders.map((folder) => (
              <li key={folder.path} style={{ paddingLeft: `${folder.path ? folder.path.split("/").length * 1.1 - 1.1 : 0}rem` }}>
                <span>
                  {folder.path.split("/").pop() || vault.name} <span className="muted small">{folder.notes + folder.files || ""}</span>
                </span>
                <select value={uses.get(folder.path)} aria-label={t("Where {path} goes", { path: folder.path || vault.name })} onChange={(event) => put(folder.path, event.target.value as FolderUse)}>
                  {USES.map((use) => (
                    <option key={use.id} value={use.id}>
                      {use.label}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
          {error && <p className="danger-text" role="alert">{error}</p>}
          <div className="row">
            <button type="button" className="ghost" disabled={busy} onClick={onClose}>
              {t("Cancel")}
            </button>
            <button type="button" className="primary" disabled={busy || [...uses.values()].every((use) => use === "skip")} onClick={() => void run()}>
              {busy ? t("Importing…") : t("Import")}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

export function notesSaid(title: string, report: NotesReport): string {
  const came = [...some(report.chapters, "chapter"), ...some(report.entries, t("Story Bible entry"), t("Story Bible Entries")), ...some(report.research, t("research file")), ...some(report.notes, "note"), ...some(report.links, "link")];
  return t("Imported {title}{x}.", { title, x: came.length ? `: ${came.join(", ")}` : "" });
}
