import { t } from "../i18n";
import { useState } from "react";
import type { LibraryProject } from "../storage/library";
import { Dialog } from "./Dialog";

/** Pick the order the books go into an omnibus, then bundle them. */
export function OmnibusDialog({
  shelfName,
  books,
  onClose,
  onBundle,
}: {
  shelfName: string;
  books: LibraryProject[];
  onClose: () => void;
  onBundle: (title: string, ordered: LibraryProject[]) => Promise<void>;
}) {
  const [order, setOrder] = useState(books);
  const [title, setTitle] = useState(`${shelfName} Omnibus`);
  const [busy, setBusy] = useState(false);
  const move = (index: number, by: number) => {
    const next = index + by;
    if (next < 0 || next >= order.length) return;
    const copy = [...order];
    [copy[index], copy[next]] = [copy[next], copy[index]];
    setOrder(copy);
  };
  return (
    <Dialog title={t("Make an Omnibus")} className="omnibus-dialog" onClose={onClose}>
      <p className="muted small">{t("Each book becomes a part. The originals stay.")}</p>
      <label className="front-field">
        <span>{t("Title")}</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <ol className="omnibus-list">
        {order.map((book, index) => (
          <li key={book.id}>
            <span className="omnibus-num">{index + 1}</span>
            <strong>{book.title}</strong>
            <span className="omnibus-move">
              <button type="button" className="ghost small" disabled={index === 0} onClick={() => move(index, -1)} aria-label={t("Move {title} up", { title: book.title })}>
                {t("Up")}
              </button>
              <button type="button" className="ghost small" disabled={index === order.length - 1} onClick={() => move(index, 1)} aria-label={t("Move {title} down", { title: book.title })}>
                {t("Down")}
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={busy || order.length < 2 || !title.trim()}
          onClick={() => {
            setBusy(true);
            void onBundle(title.trim(), order).finally(() => setBusy(false));
          }}
        >
          {busy ? t("Bundling…") : t("Bundle {order} Books", { order: order.length })}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          {t("Cancel")}
        </button>
      </div>
    </Dialog>
  );
}
