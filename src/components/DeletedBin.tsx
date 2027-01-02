import { t, tn, tx } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { listBin, purgeFromBin, restoreFromBin, type BinEntry } from "../storage/library";
import { useStudio } from "../state/studio";
import { BooksIcon, CloseIcon, ImageIcon, NoteIcon, TrashIcon } from "./Icons";

/**
 * The Deleted bin on the projects page. Deleted books, chapters and spare covers wait here
 * (in a "Deleted" folder beside the books) until the writer restores them or
 * erases them for good. Erasing always asks first and says it is permanent.
 */
export function DeletedBin({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const studio = useStudio();
  const [entries, setEntries] = useState<BinEntry[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const load = () =>
    listBin()
      .then((list) => {
        setEntries(list);
        setSelected((current) => new Set([...current].filter((id) => list.some((entry) => entry.id === id))));
      })
      .catch(() => setEntries([]));

  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      if (confirm) setConfirm(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [confirm, onClose]);

  const allSelected = entries !== null && entries.length > 0 && selected.size === entries.length;
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const restore = async (ids: string[]) => {
    setBusy(true);
    setMessage(null);
    try {
      const results = await restoreFromBin(ids);
      const failed = results.filter((result) => !result.ok);
      const done = results.length - failed.length;
      if (done) studio.notify(tn(done, "Restored 1 item", "Restored {done} items", { done }));
      if (failed.length) setMessage(failed[0].message ?? t("Some items could not be restored."));
      onChanged();
      await load();
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : t("Could not restore that."));
    } finally {
      setBusy(false);
    }
  };

  const purge = async (ids: string[]) => {
    setBusy(true);
    setMessage(null);
    try {
      await purgeFromBin(ids);
      studio.notify(tn(ids.length, "Permanently deleted 1 item", "Permanently deleted {ids} items", { ids: ids.length }));
    } catch (reason) {
      setMessage(reason instanceof Error ? reason.message : t("Could not delete that."));
    } finally {
      setConfirm(null);
      onChanged();
      await load();
      setBusy(false);
    }
  };

  const confirmItems = useMemo(() => (confirm && entries ? entries.filter((entry) => confirm.includes(entry.id)) : []), [confirm, entries]);

  // Outside the projects page: its header, where the button is, sits in a layer under the books.
  return createPortal(
    <div className="modal-back" role="dialog" aria-modal="true" aria-labelledby="bin-title" onClick={onClose}>
      <div className="modal bin-dialog" onClick={(event) => event.stopPropagation()}>
        <div className="bin-head">
          <div>
            <h2 id="bin-title">{t("Deleted")}</h2>
            <p className="muted small">{t("Restore or erase what you deleted.")}</p>
          </div>
          <button type="button" className="icon-button" aria-label={t("Close")} onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>

        {entries === null ? (
          <p className="muted">{t("Loading…")}</p>
        ) : entries.length === 0 ? (
          <p className="bin-empty muted">{t("Nothing deleted.")}</p>
        ) : (
          <>
            <div className="bin-toolbar">
              <label className="bin-check">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(input) => {
                    if (input) input.indeterminate = selected.size > 0 && !allSelected;
                  }}
                  onChange={() => setSelected(allSelected ? new Set() : new Set(entries.map((entry) => entry.id)))}
                />
                {selected.size ? t("{size} selected", { size: selected.size }) : t("Select All")}
              </label>
              <div className="row">
                {selected.size > 0 && (
                  <>
                    <button type="button" className="ghost small" disabled={busy} onClick={() => void restore([...selected])}>
                      {t("Restore")}
                    </button>
                    <button type="button" className="danger-outline small" disabled={busy} onClick={() => setConfirm([...selected])}>
                      {t("Delete Forever")}
                    </button>
                  </>
                )}
                <button type="button" className="danger-outline small" disabled={busy} onClick={() => setConfirm(entries.map((entry) => entry.id))}>
                  {t("Empty Deleted")}
                </button>
              </div>
            </div>
            {message && <p className="bin-message">{message}</p>}
            <ul className="bin-list">
              {entries.map((entry) => (
                <li key={entry.id} className={selected.has(entry.id) ? "on" : ""}>
                  <label className="bin-check">
                    <input type="checkbox" checked={selected.has(entry.id)} onChange={() => toggle(entry.id)} aria-label={t("Select {title}", { title: entry.title })} />
                  </label>
                  <span className="bin-kind" aria-hidden="true">
                    {entry.kind === "book" ? <BooksIcon size={16} /> : entry.kind === "cover" ? <ImageIcon size={16} /> : <NoteIcon size={16} />}
                  </span>
                  <span className="bin-text">
                    <strong>{entry.title}</strong>
                    <span className="muted small">
                      {tx("{x} · deleted {deletedWhen}", { x: entry.kind === "cover" ? t("Cover") : t("{x} · {words} words", { x: entry.kind === "book" ? t("Book") : t("Chapter from “{book}”", { book: entry.book ?? t("a book") }), words: entry.words.toLocaleString() }), deletedWhen: deletedWhen(entry.deletedAt) })}
                    </span>
                  </span>
                  <span className="bin-actions">
                    <button type="button" className="ghost small" disabled={busy} onClick={() => void restore([entry.id])}>
                      {t("Restore")}
                    </button>
                    <button type="button" className="danger-text small" disabled={busy} onClick={() => setConfirm([entry.id])}>
                      {t("Delete Forever")}
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}

        {confirm && (
          <div className="bin-confirm" role="alertdialog" aria-labelledby="bin-confirm-title" aria-describedby="bin-confirm-text">
            <strong id="bin-confirm-title">
              {tn(confirmItems.length, "Permanently delete “{title}”?", "Permanently delete {confirmItems} items?", { title: confirmItems[0].title, confirmItems: confirmItems.length })}
            </strong>
            <p id="bin-confirm-text">
              {tn(confirmItems.length, "This is permanent. It can’t be restored.", "This is permanent. They can’t be restored.")}
            </p>
            {confirmItems.length > 1 && (
              <ul className="bin-confirm-list">
                {confirmItems.slice(0, 6).map((entry) => (
                  <li key={entry.id}>{entry.title}</li>
                ))}
                {confirmItems.length > 6 && <li className="muted">{tx("and {confirmItems} more", { confirmItems: confirmItems.length - 6 })}</li>}
              </ul>
            )}
            <div className="row">
              <button type="button" className="danger" disabled={busy} onClick={() => void purge(confirm)}>
                {tn(confirmItems.length, "Delete Forever", "Delete {confirmItems} Forever", { confirmItems: confirmItems.length })}
              </button>
              <button type="button" className="ghost" autoFocus onClick={() => setConfirm(null)}>
                {tn(confirmItems.length, "Keep It", "Keep Them")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Opens the bin; shows how many items it holds. */
export function DeletedButton({ refreshKey }: { refreshKey: unknown }) {
  const studio = useStudio();
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const refresh = () =>
    listBin()
      .then((list) => setCount(list.length))
      .catch(() => setCount(null));
  useEffect(() => {
    void refresh();
  }, [refreshKey]);
  if (count === null) return null;
  return (
    <>
      <button type="button" className="link-button" onClick={() => setOpen(true)} title={t("Deleted Books, Chapters, and Covers")}>
        <TrashIcon />{" "}{t("Deleted")}{count > 0 ? <span className="bin-count">{count}</span> : null}
      </button>
      {open && (
        <DeletedBin
          onClose={() => {
            setOpen(false);
            void refresh();
          }}
          onChanged={() => {
            studio.refreshProjects();
            void refresh();
          }}
        />
      )}
    </>
  );
}

function deletedWhen(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 1) return t("just now");
  if (minutes < 60) return t("{minutes} min ago", { minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("{hours} h ago", { hours });
  return new Date(at).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
