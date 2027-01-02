import { t, tn } from "../i18n";
import { useEffect, useState } from "react";
import { folderChooser } from "../state/pdfSave";
import { BackupList } from "./Backups";
import { BooksPlace } from "./BooksPlace";
import { GitGroup } from "./GitGroup";
import { Group } from "./controls";
import { useStudio } from "../state/studio";
import { backupPlace, chooseBackupPlace, listLibrary, makeBackup, type BackupPlace } from "../storage/library";

/** Settings > Books and backups: the folder the books are in, the open book's copies, to go back to, and where the copies of every book go. */
export function BackupsSection({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [place, setPlace] = useState<BackupPlace | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [progress, setProgress] = useState("");
  const [working, setWorking] = useState(false);
  /** Goes up when the copies may be others than those listed. */
  const [round, setRound] = useState(0);
  useEffect(() => {
    backupPlace().then(setPlace, () => setProblem(t("The backup folder could not be read.")));
  }, []);
  const choose = async (folder: string | null) => {
    setProblem("");
    setProgress("");
    try {
      setPlace(await chooseBackupPlace(folder));
      setTyped(null);
      setRound((now) => now + 1);
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : t("That folder could not be used."));
    }
  };
  const pick = async () => {
    const ask = folderChooser();
    // A browser never says where a folder is, so there it has to be typed.
    if (!ask) return setTyped("");
    const folder = await ask(t("Choose where backups go"));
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
      if (studio.backupId && !studio.libraryId) books.push({ id: studio.backupId, title: studio.project?.title ?? t("This book") });
      for (const [at, book] of books.entries()) {
        setProgress(t("Copying {at} of {books}: {title}", { at: at + 1, books: books.length, title: book.title }));
        try {
          if (await makeBackup(book.id, "asked")) copied += 1;
        } catch {
          failed.push(book.title);
        }
      }
      setProgress(copied ? t("Backed up {x}.", { x: tn(copied, "1 book", "{copied} books", { copied }) }) : failed.length ? "" : t("Every book is already backed up."));
      if (failed.length) setProblem(t("Could not back up {failed}.", { failed: failed.join(", ") }));
      setPlace(await backupPlace());
      setRound((now) => now + 1);
    } catch {
      setProblem(t("The books could not be backed up."));
    } finally {
      setWorking(false);
    }
  };
  return (
    <div className="settings-stack">
      {studio.project && (
        <Group title={t("Backups of “{title}”", { title: studio.project.title })} hint={studio.backupId ? undefined : t("Save this book to your library to back it up.")}>
          {studio.backupId && <BackupList key={round} id={studio.backupId} onDone={onClose} />}
        </Group>
      )}
      {studio.backupId && <GitGroup id={studio.backupId} title={studio.project?.title ?? t("This book")} />}
      <BooksPlace />
      <Group title={t("Where backups go")} hint={t("Another drive or a synced folder is safest.")}>
        <p className="place">{place ? (place.folder ?? t("In your books folder")) : ""}</p>
        {place && !place.found && (
          <p className="danger-text small" role="alert">
            {t("Can’t reach that folder. Using your books folder for now.")}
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
            <input autoFocus aria-label={t("Folder")} placeholder={t("The folder’s full path")} value={typed} onChange={(event) => setTyped(event.target.value)} />
            <button type="submit">{t("Use this folder")}</button>
          </form>
        )}
        <div className="row">
          <button type="button" disabled={working} onClick={() => void pick()}>
            {t("Choose a folder")}
          </button>
          {place?.folder && (
            <button type="button" className="ghost" disabled={working} onClick={() => void choose(null)}>
              {t("Use the books folder")}
            </button>
          )}
          <button type="button" className="ghost" disabled={working} onClick={() => void everything()}>
            {t("Back up every book now")}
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
