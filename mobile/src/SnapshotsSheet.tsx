import { shownText } from "../../src/model/markdown";
import { useCallback, useEffect, useMemo, useState } from "react";
import { compareProse } from "../../src/model/compare";
import type { Snapshot } from "../../src/storage/snapshots";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { dropSnapshot, nameSnapshot, snapshotsOf, takeSnapshot } from "./snaps";

type Props = { bookId: string; chapterId: string; title: string; prose: string; onRestore: (prose: string) => void; onClose: () => void };
const words = (count: number) => `${count.toLocaleString()} ${count === 1 ? "word" : "words"}`;

/** A chapter as it was at moments worth keeping: take one, see what has changed since, or go back to it. */
export function SnapshotsSheet({ bookId, chapterId, title, prose, onRestore, onClose }: Props) {
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  /** Asked once more before the open one is deleted. */
  const [sure, setSure] = useState(false);
  const [name, setName] = useState("");
  const [trouble, setTrouble] = useState("");
  const load = useCallback(() => snapshotsOf(bookId, chapterId).then(setList), [bookId, chapterId]);
  useEffect(() => void load().catch(() => (setList([]), setTrouble("Couldn't open this phone's snapshots."))), [load]);
  const run = async (act: () => Promise<unknown>) => {
    setTrouble("");
    try {
      await act();
      await load();
      return true;
    } catch {
      setTrouble("Couldn't save that on this phone.");
      return false;
    }
  };
  const chosen = list?.find((item) => item.id === open);
  if (chosen && sure) {
    return (
      <Sheet title={`Delete ${chosen.name || "this snapshot"}?`} onClose={() => setSure(false)}>
        <p className="hint">Only from this phone. If the desktop never had it, it can't be brought back.</p>
        {trouble && <p role="alert">{trouble}</p>}
        <div className="actions">
          <button type="button" className="primary" onClick={() => void run(() => dropSnapshot(bookId, chapterId, chosen.id)).then((done) => done && (setSure(false), setOpen(null)))}>Delete</button>
          <button type="button" onClick={() => setSure(false)}>Keep it</button>
        </div>
      </Sheet>
    );
  }
  if (chosen) {
    const restore = async () => {
      // The words here now are kept first, as the desktop does.
      if (prose.trim() && !(await run(() => takeSnapshot(bookId, chapterId, `Before restoring “${chosen.name || "an earlier version"}”`, prose)))) return;
      onRestore(chosen.prose);
    };
    return (
      <Sheet title="Snapshot" onClose={() => setOpen(null)}>
        <label className="setting">
          <span>Name</span>
          <input className="named" defaultValue={chosen.name} maxLength={200} autoComplete="off" onBlur={(event) => event.target.value.trim() !== chosen.name && void run(() => nameSnapshot(bookId, chapterId, chosen, event.target.value))} />
        </label>
        <Changes before={chosen.prose} after={prose} />
        {trouble && <p role="alert">{trouble}</p>}
        <div className="actions">
          <button type="button" className="primary" onClick={() => void restore()}>Restore</button>
          <button type="button" onClick={() => setSure(true)}>Delete here</button>
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet title={`Snapshots of ${title || "Untitled chapter"}`} onClose={onClose}>
      <form className="take" onSubmit={(event) => {
        event.preventDefault();
        void run(() => takeSnapshot(bookId, chapterId, name, prose)).then((done) => done && setName(""));
      }}>
        <input aria-label="Name for a new snapshot" placeholder="Name (optional)" maxLength={200} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit" disabled={!prose.trim()}>Save as it is now</button>
      </form>
      {trouble && <p role="alert">{trouble}</p>}
      {list && !list.length && <p className="hint">No snapshots yet.</p>}
      <ul className="pages">
        {list?.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => setOpen(item.id)}>
              {item.name || "Unnamed"}
              <small>{new Date(item.at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {words(item.words)}</small>
            </button>
            <Icon name="next" />
          </li>
        ))}
      </ul>
    </Sheet>
  );
}

/** What has changed since, paragraph by paragraph. Those that are the same are left out. */
function Changes({ before, after }: { before: string; after: string }) {
  const { rows, added, removed } = useMemo(() => compareProse(before, after), [before, after]);
  const changed = rows.filter((row) => row.op !== "same");
  if (!changed.length) return <><p className="hint">The chapter is the same now.</p><pre tabIndex={0}>{before}</pre></>;
  return (
    <>
      <p className="hint">Since then: {words(added)} added, {words(removed)} removed.</p>
      <div className="changes" tabIndex={0}>
        {changed.map((row, index) => (
          <p key={index}>
            {row.type === "picture" ? row.op === "gone" ? <del>Picture</del> : <ins>Picture</ins> : row.type === "scene" ? row.op === "gone" ? <del>* * *</del> : <ins>* * *</ins> : row.pieces.map((piece, at) => (piece.op === "gone" ? <del key={at}>{shownText(piece)}</del> : piece.op === "new" ? <ins key={at}>{shownText(piece)}</ins> : <span key={at}>{shownText(piece)}</span>))}
          </p>
        ))}
      </div>
    </>
  );
}
