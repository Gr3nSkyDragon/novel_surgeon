import { t, tn, tx } from "../../src/i18n";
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

/** Backups of work outside any project keep the name they always had. */
const named = (title: string) => (title === "Loose pages" ? t("No project") : title);

/** Earlier copies of each project: look through them, put one back, or send one somewhere safe. */
export function BackupsSheet({ project, docs, onRestore, onClose }: { project: string; docs: Doc[]; onRestore: (copy: Opened) => void; onClose: () => void }) {
  const [list, setList] = useState<Kept[] | null>(null);
  /** The folder being looked in. The open project's to begin with. */
  const [folder, setFolder] = useState<string | null>(null);
  const [open, setOpen] = useState<Kept | null>(null);
  /** Asked once more before the open one is deleted. */
  const [sure, setSure] = useState(false);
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
      if (!/cancel/i.test(String(reason))) (setWrong(true), setSaid(reason instanceof Error && !("code" in reason) ? reason.message : t("That didn't work. The backup may have been moved or deleted.")));
    } finally {
      setBusy(false);
    }
  };
  if (open && sure) {
    return (
      <Sheet title={t("Delete this backup?")} onClose={() => setSure(false)}>
        <p className="hint">{tx("{title}, {when}. It can't be brought back.", { title: open.title, when: when(open.at) })}</p>
        <div className="actions">
          <button type="button" className="primary" disabled={busy} onClick={() => void run(async () => (await deleteCopy(open), await load(), setSure(false), setOpen(null)))}>{t("Delete")}</button>
          <button type="button" disabled={busy} onClick={() => setSure(false)}>{t("Keep it")}</button>
        </div>
        <p role={wrong ? "alert" : "status"}>{said}</p>
      </Sheet>
    );
  }
  if (open) {
    return (
      <Sheet title={open.title} onClose={() => setOpen(null)}>
        <p className="hint">{when(open.at)} · {much(open)}</p>
        <div className="actions">
          <button type="button" className="primary" disabled={busy} onClick={() => void run(async () => onRestore(await openCopy(open)))}>{t("Restore")}</button>
          {Capacitor.isNativePlatform() && <button type="button" disabled={busy} onClick={() => void run(() => shareCopy(open))}>{t("Share")}</button>}
          <button type="button" disabled={busy} onClick={() => (setSaid(""), setSure(true))}>{t("Delete backup")}</button>
        </div>
        <p role={wrong ? "alert" : "status"}>{said}</p>
      </Sheet>
    );
  }
  const shown = folder ? (list ?? []).filter((copy) => copy.folder === folder) : copiesOf(list ?? [], project);
  const here = folder ?? shown[0]?.folder ?? folderName(titleOf(docs, project), project);
  const others = [...new Map((list ?? []).filter((copy) => copy.folder !== here).map((copy) => [copy.folder, copy])).values()];
  return (
    <Sheet title={t("Backups")} onClose={onClose}>
      {lastFailed() && !said && <p role="alert">{t("The last backup failed. This phone may be out of room.")}</p>}
      <div className="actions">
        <button type="button" className="primary" disabled={busy} onClick={() => void run(async () => {
          const made = await backUp(docs, { now: true });
          await load();
          return made ? (tn(made, "Backed up.", "Backed up {made} projects.", { made })) : t("Nothing has changed since the last backup.");
        })}>
          {busy ? t("Working…") : t("Back up now")}
        </button>
      </div>
      <p role={wrong ? "alert" : "status"}>{said}</p>
      <h3>{named(shown[0]?.title ?? titleOf(docs, project))}</h3>
      {list && !shown.length && <p className="hint">{t("No backups yet.")}</p>}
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
          <h3>{t("Other projects")}</h3>
          <ul className="pages">
            {others.map((copy) => (
              <li key={copy.folder}>
                <button type="button" onClick={() => setFolder(copy.folder)}>
                  {named(copy.title)}
                  <small>{tx("Last backed up {when}", { when: when(copy.at) })}</small>
                </button>
                <Icon name="next" />
              </li>
            ))}
          </ul>
        </>
      )}
      {list && <p className="hint">{tx("{whereKept} No voice recordings.", { whereKept: whereKept(list) })}</p>}
    </Sheet>
  );
}

/** Asked before a project is deleted, which waits until it has been backed up. When it can't be, it stays. */
export function DeleteSheet({ name, onDelete, onClose }: { name: string; onDelete: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState("");
  const remove = async () => {
    setBusy(true);
    setTrouble("");
    try {
      await onDelete();
    } catch {
      setBusy(false);
      setTrouble(t("Not deleted, because {name} couldn't be backed up. This phone may be out of room.", { name }));
    }
  };
  return (
    <Sheet title={t("Delete {name}?", { name })} onClose={() => !busy && onClose()}>
      <p className="hint">{t("It's backed up first. A copy on the desktop stays.")}</p>
      {trouble && <p role="alert">{trouble}</p>}
      <div className="actions">
        <button type="button" className="primary" disabled={busy} onClick={() => void remove()}>{busy ? t("Backing up…") : t("Delete")}</button>
        <button type="button" disabled={busy} onClick={onClose}>{t("Keep it")}</button>
      </div>
    </Sheet>
  );
}

/** Asked before a backup is put back, from the list or from a file. */
export function RestoreSheet({ copy, docs, onRestore, onClose }: { copy: Opened; docs: Doc[]; onRestore: () => void; onClose: () => void }) {
  const here = docs.some((doc) => (doc.mode === "write" ? doc.id : (doc.book ?? "loose")) === copy.project);
  return (
    <Sheet title={t("Restore {named}?", { named: named(copy.title) })} onClose={onClose}>
      <p className="hint">
        {here ? t("Every tab goes back to {when}. What's here now is backed up first.", { when: when(copy.at) }) : t("From {when}.", { when: when(copy.at) })}
      </p>
      <div className="actions">
        <button type="button" className="primary" onClick={onRestore}>{t("Restore")}</button>
        <button type="button" onClick={onClose}>{t("Keep it as it is")}</button>
      </div>
    </Sheet>
  );
}
