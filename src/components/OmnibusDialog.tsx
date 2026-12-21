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
    <Dialog title="Make an omnibus" className="omnibus-dialog" onClose={onClose}>
      <p className="muted small">Each book becomes a part of the new volume, in this order. The books on the shelf stay as they are.</p>
      <label className="front-field">
        <span>Title</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} />
      </label>
      <ol className="omnibus-list">
        {order.map((book, index) => (
          <li key={book.id}>
            <span className="omnibus-num">{index + 1}</span>
            <strong>{book.title}</strong>
            <span className="omnibus-move">
              <button type="button" className="ghost small" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move ${book.title} up`}>
                Up
              </button>
              <button type="button" className="ghost small" disabled={index === order.length - 1} onClick={() => move(index, 1)} aria-label={`Move ${book.title} down`}>
                Down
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
          {busy ? "Bundling…" : `Bundle ${order.length} books`}
        </button>
        <button type="button" className="ghost" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Dialog>
  );
}
