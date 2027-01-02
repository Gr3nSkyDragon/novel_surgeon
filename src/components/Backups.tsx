import { t, tx } from "../i18n";
import { useEffect, useState } from "react";
import { backupPlace, listBackups, type Backup, type BackupPlace } from "../storage/library";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";

const REASONS: Record<Backup["reason"], string> = { daily: t("Daily"), close: t("On closing"), asked: t("Made by you"), restore: t("Before a restore") };

export function BackupsDialog({ id, title, onClose }: { id: string; title: string; onClose: () => void }) {
  return (
    <Dialog title={t("Backups of “{title}”", { title })} className="stack-dialog backups-dialog" onClose={onClose}>
      <BackupList id={id} onDone={onClose} showPlace />
    </Dialog>
  );
}

/** A book's automatic backups: go back to one, or open it as a book of its own to look at first. */
export function BackupList({ id, onDone, showPlace }: { id: string; /** The book was gone back to, or a copy opened. */ onDone: () => void; showPlace?: boolean }) {
  const studio = useStudio();
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [place, setPlace] = useState<BackupPlace | null>(null);
  const load = () =>
    listBackups(id)
      .then(setBackups)
      .catch(() => {
        setBackups([]);
        setProblem(t("The backups could not be read."));
      });
  useEffect(() => {
    void load();
    if (showPlace) void backupPlace().then(setPlace, () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  const run = async (work: () => Promise<boolean>, done?: () => void) => {
    setBusy(true);
    setProblem("");
    try {
      if (await work()) done?.();
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {place?.folder && (
        <p className={place.found ? "muted small place" : "danger-text small place"}>
          {place.found ? t("Kept in {folder}", { folder: place.folder }) : t("{folder} can’t be reached. Until it can, copies go in your books folder.", { folder: place.folder })}
        </p>
      )}
      {problem && (
        <p className="danger-text small" role="alert">
          {problem}
        </p>
      )}
      {backups === null ? (
        <p className="muted">{t("Opening…")}</p>
      ) : backups.length === 0 ? (
        <p className="muted">{t("No backups yet.")}</p>
      ) : (
        <ul className="backup-list">
          {backups.map((backup) => (
            <li key={backup.stamp}>
              <span className="backup-text">
                <strong>{new Date(backup.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</strong>
                <span className="muted small">
                  {tx("{x} · {words} words{beside}", { x: REASONS[backup.reason] ?? t("Backup"), words: backup.words.toLocaleString(), beside: backup.beside && t(" · In your books folder") })}
                </span>
              </span>
              {confirm === backup.stamp ? (
                <span className="row">
                  <span className="small">{t("Replace the book as it is now?")}</span>
                  <button type="button" className="primary small" disabled={busy} onClick={() => void run(() => studio.restoreBackup(id, backup.stamp), onDone)}>
                    {t("Restore")}
                  </button>
                  <button type="button" className="ghost small" disabled={busy} onClick={() => setConfirm(null)}>
                    {t("Cancel")}
                  </button>
                </span>
              ) : (
                <span className="row">
                  <button type="button" className="ghost small" disabled={busy} title={t("Adds it to your library beside this book")} onClick={() => void run(() => studio.copyBackup(id, backup.stamp), onDone)}>
                    {t("Open as a Copy")}
                  </button>
                  <button type="button" className="ghost small" disabled={busy} onClick={() => setConfirm(backup.stamp)}>
                    {t("Restore")}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="row">
        <button type="button" disabled={busy} onClick={() => void run(async () => (await studio.makeBackup(id), await load(), false))}>
          {t("Back Up Now")}
        </button>
      </div>
    </>
  );
}
