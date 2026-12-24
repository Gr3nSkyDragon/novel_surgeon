import { useEffect, useState } from "react";
import { folderChooser } from "../state/pdfSave";
import { Group } from "./controls";
import { useStudio } from "../state/studio";
import { backupPlace, chooseBackupPlace, listLibrary, makeBackup, type BackupPlace } from "../storage/library";

/** Settings > Backups: where the automatic copies of every book go. */
export function BackupPlaceSection() {
  const studio = useStudio();
  const [place, setPlace] = useState<BackupPlace | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [progress, setProgress] = useState("");
  const [working, setWorking] = useState(false);
  useEffect(() => {
    backupPlace().then(setPlace, () => setProblem("The backup folder could not be read."));
  }, []);
  const choose = async (folder: string | null) => {
    setProblem("");
    setProgress("");
    try {
      setPlace(await chooseBackupPlace(folder));
      setTyped(null);
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : "That folder could not be used.");
    }
  };
  const pick = async () => {
    const ask = folderChooser();
    // A browser never says where a folder is, so there it has to be typed.
    if (!ask) return setTyped("");
    const folder = await ask("Choose where backups go");
    if (folder) await choose(folder);
  };
  /** Every book in the library, and an open one from elsewhere, one after another. */
  const everything = async () => {
    setWorking(true);
    setProblem("");
    let copied = 0;
    const failed: string[] = [];
    try {
      if (!(await studio.saveAll())) return;
      const books = (await listLibrary()).projects.map(({ id, title }) => ({ id, title }));
      if (studio.backupId && !studio.libraryId) books.push({ id: studio.backupId, title: studio.project?.title ?? "This book" });
      for (const [at, book] of books.entries()) {
        setProgress(`Copying ${at + 1} of ${books.length}: ${book.title}`);
        try {
          if (await makeBackup(book.id, "asked")) copied += 1;
        } catch {
          failed.push(book.title);
        }
      }
      setProgress(copied ? `Backed up ${copied === 1 ? "1 book" : `${copied} books`}.` : failed.length ? "" : "Every book is already backed up.");
      if (failed.length) setProblem(`Could not back up ${failed.join(", ")}.`);
      setPlace(await backupPlace());
    } catch {
      setProblem("The books could not be backed up.");
    } finally {
      setWorking(false);
    }
  };
  return (
    <div className="settings-stack">
      <Group title="Where backups go" hint="Every book is copied once a day and when you close it, if anything changed. A folder on another drive, or one that syncs, keeps those copies safe if this one fails.">
        <p className="place">{place ? (place.folder ?? "In your books folder") : ""}</p>
        {place && !place.found && (
          <p className="danger-text small" role="alert">
            That folder can’t be reached. Until it can, copies go in your books folder.
          </p>
        )}
        {typed !== null && (
          <form
            className="row"
            onSubmit={(event) => {
              event.preventDefault();
              if (typed.trim()) void choose(typed.trim());
            }}
          >
            <input autoFocus aria-label="Folder" placeholder="The folder’s full path" value={typed} onChange={(event) => setTyped(event.target.value)} />
            <button type="submit">Use this folder</button>
          </form>
        )}
        <div className="row">
          <button type="button" disabled={working} onClick={() => void pick()}>
            Choose a folder
          </button>
          {place?.folder && (
            <button type="button" className="ghost" disabled={working} onClick={() => void choose(null)}>
              Use the books folder
            </button>
          )}
          <button type="button" className="ghost" disabled={working} onClick={() => void everything()}>
            Back up every book now
          </button>
        </div>
        {problem && (
          <p className="danger-text small" role="alert">
            {problem}
          </p>
        )}
        <p className="muted small" role="status">
          {progress}
        </p>
      </Group>
    </div>
  );
}
