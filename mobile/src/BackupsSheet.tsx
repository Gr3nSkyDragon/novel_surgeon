import { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { backUp, copiesOf, deleteCopy, lastFailed, listCopies, openCopy, shareCopy, whereKept, type Kept } from "./backups";
import { folderName, readCopy, titleOf } from "./model/copies";
import type { Doc } from "./store";

type Opened = NonNullable<Awaited<ReturnType<typeof readCopy>>>;
const when = (at: number) => new Date(at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const much = ({ count, of }: Kept) => `${count.toLocaleString()} ${of}`;

/** Earlier copies of each project: look through them, put one back, or send one somewhere safe. */
export function BackupsSheet({ project, docs, onRestore, onClose }: { project: string; docs: Doc[]; onRestore: (copy: Opened) => void; onClose: () => void }) {
  const [list, setList] = useState<Kept[] | null>(null);
  /** The folder being looked in. The open project's to begin with. */
  const [folder, setFolder] = useState<string | null>(null);
  const [open, setOpen] = useState<Kept | null>(null);
  const [said, setSaid] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => setList(await listCopies()), []);
  useEffect(() => void load(), [load]);
  const run = async (act: () => Promise<string | void>) => {
    setBusy(true);
    setSaid("");
    setWrong(false);
    try {
      setSaid((await act()) ?? "");
    } catch (reason) {
      if (!/cancel/i.test(String(reason))) (setWrong(true), setSaid(reason instanceof Error && !("code" in reason) ? reason.message : "That didn't work. The backup may have been moved or deleted."));
    } finally {
      setBusy(false);
    }
  };
  if (open) {
    return (
      <Sheet title={open.title} onClose={() => setOpen(null)}>
        <p className="hint">{when(open.at)} · {much(open)}</p>
        <div className="actions">
          <button type="button" className="primary" disabled={busy} onClick={() => void run(async () => onRestore(await openCopy(open)))}>Restore</button>
          {Capacitor.isNativePlatform() && <button type="button" disabled={busy} onClick={() => void run(() => shareCopy(open))}>Share</button>}
          <button type="button" disabled={busy} onClick={() => void run(async () => (await deleteCopy(open), await load(), setOpen(null)))}>Delete backup</button>
        </div>
        <p role={wrong ? "alert" : "status"}>{said}</p>
      </Sheet>
    );
  }
  const shown = folder ? (list ?? []).filter((copy) => copy.folder === folder) : copiesOf(list ?? [], project);
  const here = folder ?? shown[0]?.folder ?? folderName(titleOf(docs, project), project);
  const others = [...new Map((list ?? []).filter((copy) => copy.folder !== here).map((copy) => [copy.folder, copy])).values()];
  return (
    <Sheet title="Backups" onClose={onClose}>
      <p className="hint">Made by themselves as you work, and before a project is deleted or changed by the desktop.</p>
      {lastFailed() && !said && <p role="alert">The last backup couldn't be saved. This phone may be out of room.</p>}
      <div className="actions">
        <button type="button" className="primary" disabled={busy} onClick={() => void run(async () => {
          const made = await backUp(docs, { now: true });
          await load();
          return made ? (made === 1 ? "Backed up." : `Backed up ${made} projects.`) : "Nothing has changed since the last backup.";
        })}>
          {busy ? "Working…" : "Back up now"}
        </button>
      </div>
      <p role={wrong ? "alert" : "status"}>{said}</p>
      <h3>{shown[0]?.title ?? titleOf(docs, project)}</h3>
      {list && !shown.length && <p className="hint">No backups yet.</p>}
      <ul className="pages">
        {shown.map((copy) => (
          <li key={copy.stamp}>
            <button type="button" onClick={() => (setSaid(""), setOpen(copy))}>
              {when(copy.at)}
              <small>{much(copy)}</small>
            </button>
            <Icon name="next" />
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <>
          <h3>Other projects</h3>
          <ul className="pages">
            {others.map((copy) => (
              <li key={copy.folder}>
                <button type="button" onClick={() => setFolder(copy.folder)}>
                  {copy.title}
                  <small>Last backed up {when(copy.at)}</small>
                </button>
                <Icon name="next" />
              </li>
            ))}
          </ul>
        </>
      )}
      {list && <p className="hint">{whereKept(list)} Voice recordings aren't included.</p>}
    </Sheet>
  );
}

/** Asked before a backup is put back, from the list or from a file. */
export function RestoreSheet({ copy, docs, onRestore, onClose }: { copy: Opened; docs: Doc[]; onRestore: () => void; onClose: () => void }) {
  const here = docs.some((doc) => (doc.mode === "write" ? doc.id : (doc.book ?? "loose")) === copy.project);
  return (
    <Sheet title={`Restore ${copy.title}?`} onClose={onClose}>
      <p className="hint">
        {here ? `Every tab of this project goes back to how it was on ${when(copy.at)}. How it is now is backed up first.` : `It comes back as it was on ${when(copy.at)}.`}
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={onRestore}>Restore</button>
        <button type="button" onClick={onClose}>Keep it as it is</button>
      </div>
    </Sheet>
  );
}
