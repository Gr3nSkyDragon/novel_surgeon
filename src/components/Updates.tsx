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
  const label = update.state === "ready" ? "Restart to update" : "New version";
  return (
    <button type="button" className={`${className} update-button`} title={`Novel Surgeon ${update.latest} is ${update.state === "ready" ? "ready" : "out"}`} aria-label={compact ? label : undefined} onClick={openDialog}>
      <DownloadIcon size={compact ? 18 : 16} /> {!compact && label}
    </button>
  );
}

/** Watches for updates and asks about them. Nothing here restarts the app without a click on Restart now. */
export function Updates() {
  const studio = useStudio();
  const update = useUpdates();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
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
      if (ok) notify(`Novel Surgeon was updated to ${version}.`);
      else notify(`The update to ${version} could not be installed. Nothing was lost.`, { action: { label: "Get it by hand", run: openDialog } });
      void outcomeSeen();
    }
    if (update?.state === "ready" && update.latest !== told.current) {
      told.current = update.latest;
      notify(`Novel Surgeon ${update.latest} is ready. Restart whenever it suits you.`, { action: { label: "Restart…", run: openDialog } });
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
    setBusy(true);
    if (await studio.saveAll()) await restartToUpdate();
    else {
      setBusy(false);
      setOpen(false);
    }
  };
  return (
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="update-title" onClick={() => setOpen(false)}>
      <div className="modal update-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2 id="update-title">{ready ? `Restart to update to ${update.latest}?` : `Novel Surgeon ${update.latest} is out`}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => setOpen(false)}>
            <CloseIcon />
          </button>
        </div>
        {ready ? (
          <p>All your work is saved automatically first. Then Novel Surgeon closes, updates and opens again, which takes about a minute.</p>
        ) : (
          <p>{update.message ?? "This one could not be installed automatically."} You can download it from its page and install it over this one. Your books stay where they are.</p>
        )}
        {ready && recording && <p>The MP3 being made will stop, but its finished chapters are kept, so it carries on from there next time.</p>}
        {ready && unsaved && <p className="danger-text">The book you have open is only in memory, so a restart would lose it. Use “Save to my library” first if you want to keep it.</p>}
        <div className="row">
          <button type="button" className="ghost" onClick={() => setOpen(false)}>
            Later
          </button>
          {ready ? (
            <button type="button" className="primary" disabled={busy} onClick={() => void restart()}>
              {busy ? "Saving…" : unsaved ? "Restart anyway" : "Restart now"}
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
              Open the download page
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
