import { t, tx } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { useAudiobook } from "../state/audiobook";
import { useStudio } from "../state/studio";
import { outcomeSeen, restartToUpdate, startUpdates, useUpdates } from "../state/updates";
import { CloseIcon, DownloadIcon } from "./Icons";

const OPEN = "novel-surgeon:update";
const openDialog = () => window.dispatchEvent(new Event(OPEN));

/** The green entry that says a new version is waiting. It stays until the writer wants it. */
export function UpdateButton({ className, compact }: { className: string; compact?: boolean }) {
  const update = useUpdates();
  if (!update?.latest || (update.state !== "ready" && update.state !== "manual")) return null;
  const label = update.state === "ready" ? t("Restart to Update") : t("New Version");
  return (
    <button type="button" className={`${className} update-button`} title={(update.state === "ready" ? t("Novel Surgeon {latest} is ready", { latest: update.latest }) : t("Novel Surgeon {latest} is out", { latest: update.latest }))} aria-label={compact ? label : undefined} onClick={openDialog}>
      <DownloadIcon size={compact ? 18 : 16} /> {!compact && label}
    </button>
  );
}

/** A green ring that fills while a new version downloads. */
export function UpdateRing() {
  const update = useUpdates();
  if (update?.state !== "downloading") return null;
  const done = Math.round(update.progress * 100);
  return (
    <span className="update-ring" role="progressbar" aria-valuenow={done} aria-label={t("Downloading {latest}", { latest: update.latest })} title={t("Downloading {latest}: {done}%", { latest: update.latest, done })}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" pathLength={100} />
        <circle cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${done} 100`} />
      </svg>
    </span>
  );
}

/** Watches for updates and asks about them. Nothing here restarts the app without a click on Restart now. */
export function Updates() {
  const studio = useStudio();
  const update = useUpdates();
  const [open, setOpen] = useState(false);
  /** Saving, then restarting once the work is safe. */
  const [busy, setBusy] = useState<"saving" | "restarting" | null>(null);
  const audiobook = useAudiobook();
  const told = useRef<string | null>(null);

  useEffect(() => {
    void startUpdates();
    const show = () => setOpen(true);
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);

  const { notify } = studio;
  useEffect(() => {
    if (update?.outcome) {
      const { ok, version } = update.outcome;
      if (ok) notify(t("Updated to {version}.", { version }));
      else notify(t("Couldn’t install {version}. Nothing was lost.", { version }), { action: { label: t("Download"), run: openDialog } });
      void outcomeSeen();
    }
    if (update?.state === "ready" && update.latest !== told.current) {
      told.current = update.latest;
      notify(t("Version {latest} is ready.", { latest: update.latest }), { action: { label: t("Update"), run: openDialog } });
    }
  }, [update, notify]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !update?.latest) return null;
  const ready = update.state === "ready";
  const recording = audiobook.phase === "working";
  const unsaved = studio.inMemory && !!studio.project;
  const restart = async () => {
    setBusy("saving");
    if (await studio.saveAll()) {
      setBusy("restarting");
      await restartToUpdate();
    } else {
      setBusy(null);
      setOpen(false);
    }
  };
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="update-title" onClick={() => setOpen(false)}>
      <div className="modal update-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="update-title">{ready ? t("Update to {latest}", { latest: update.latest }) : t("Version {latest} is available", { latest: update.latest })}</h2>
          <button type="button" className="icon-button" aria-label={t("Close")} onClick={() => setOpen(false)}>
            <CloseIcon />
          </button>
        </div>
        {ready ? (
          <p>{t("Your work is saved, and the app restarts.")}</p>
        ) : (
          <p>{tx("{message} Download it and run the installer.", { message: update.message ?? t("It can’t install by itself.") })}</p>
        )}
        {ready && recording && <p>{t("Stops the MP3 in progress. Finished chapters are kept.")}</p>}
        {ready && unsaved && <p className="danger-text">{t("This book isn’t saved and will be lost. Save it to your library first.")}</p>}
        <div className="row">
          <button type="button" className="ghost" onClick={() => setOpen(false)}>
            {t("Later")}
          </button>
          {ready ? (
            <button type="button" className="primary" disabled={busy !== null} onClick={() => void restart()}>
              {busy === "saving" ? t("Saving…") : busy === "restarting" ? t("Restarting…") : unsaved ? t("Restart Anyway") : t("Restart Now")}
            </button>
          ) : (
            <button
              type="button"
              className="primary"
              onClick={() => {
                window.open(update.page, "_blank", "noopener");
                setOpen(false);
              }}
            >
              {t("Download")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
