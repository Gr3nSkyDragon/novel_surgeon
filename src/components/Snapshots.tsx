import { shownText } from "../model/markdown";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { compareProse, type CompareRow } from "../model/compare";
import { deleteSnapshot, listSnapshots, renameSnapshot, saveSnapshot, type Snapshot } from "../storage/snapshots";
import { settleTyping } from "../state/caret";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { CloseIcon } from "./Icons";

const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const label = (snapshot: Snapshot) => snapshot.name || when(snapshot.at);
const many = (count: number, word: string) => `${count.toLocaleString()} ${word}${count === 1 ? "" : "s"}`;

/** A chapter's snapshots: save one, see word by word what has changed since, and go back to it. */
export function SnapshotsDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const studio = useStudio();
  const { store } = studio;
  // The words as they are when the dialog opens, the last few typed included.
  useEffect(settleTyping, []);
  const prose = studio.texts[id] ?? "";
  const title = studio.project!.chapters.find((chapter) => chapter.id === id)?.title || "Untitled chapter";
  const [snapshots, setSnapshots] = useState<Snapshot[] | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);

  const load = useCallback(async () => {
    const found = store ? await listSnapshots(store, id) : [];
    if (!open.current) return;
    setSnapshots(found);
    setChosen((old) => (found.some((item) => item.id === old) ? old : (found[0]?.id ?? null)));
  }, [store, id]);
  /** Runs one change to the snapshots at a time, and says so if it could not be saved. */
  const run = async (work: () => Promise<unknown>, failed: string) => {
    if (busy) return;
    setBusy(true);
    setProblem("");
    try {
      await work();
      await load();
    } catch {
      if (open.current) setProblem(failed);
    } finally {
      if (open.current) setBusy(false);
    }
  };
  useEffect(() => {
    load().catch(() => {
      if (!open.current) return;
      setSnapshots([]);
      setProblem("The snapshots could not be read.");
    });
  }, [load]);

  const current = snapshots?.find((item) => item.id === chosen);
  const save = () =>
    run(async () => {
      const saved = await saveSnapshot(store!, id, name, prose);
      if (!open.current) return;
      setName("");
      setChosen(saved.id);
    }, "The snapshot could not be saved.");
  const remove = (snapshot: Snapshot) =>
    run(async () => {
      await deleteSnapshot(store!, id, snapshot.id);
      studio.notify(`Deleted “${label(snapshot)}”`, {
        action: {
          label: "Undo",
          run: () =>
            void saveSnapshot(store!, id, snapshot.name, snapshot.prose, snapshot.at)
              .then(() => (open.current ? load() : undefined))
              .catch(() => studio.notify("The snapshot could not be put back.")),
        },
      });
    }, "The snapshot could not be deleted.");

  return (
    <Dialog title={`Snapshots of “${title}”`} className="stack-dialog snapshots-dialog" onClose={onClose}>
      <form
        className="snapshot-new"
        onSubmit={(event) => {
          event.preventDefault();
          if (prose.trim()) void save();
        }}
      >
        <input value={name} maxLength={120} placeholder="Name it, such as “Before the big cut”" aria-label="Snapshot name" onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="primary" disabled={busy || !prose.trim()}>
          Save snapshot
        </button>
      </form>
      {problem && (
        <p className="danger-text small" role="alert">
          {problem}
        </p>
      )}
      {snapshots === null ? (
        <p className="muted">Opening…</p>
      ) : snapshots.length === 0 ? (
        <p className="muted">Save the chapter as it is now, then revise freely. You can compare the two word by word, or go back.</p>
      ) : (
        <div className="snapshots">
          <ul className="snapshot-list" aria-label="Snapshots">
            {snapshots.map((snapshot) => (
              <li key={snapshot.id} className={snapshot.id === chosen ? "on" : ""}>
                <button type="button" className="snapshot-pick" aria-pressed={snapshot.id === chosen} onClick={() => setChosen(snapshot.id)}>
                  <strong>{label(snapshot)}</strong>
                  <span className="muted small">
                    {snapshot.name && `${when(snapshot.at)} · `}
                    {many(snapshot.words, "word")}
                  </span>
                </button>
                <button type="button" className="icon-button" aria-label={`Delete ${label(snapshot)}`} title="Delete" disabled={busy} onClick={() => void remove(snapshot)}>
                  <CloseIcon size={13} />
                </button>
              </li>
            ))}
          </ul>
          {current && (
            <Compare
              key={current.id}
              snapshot={current}
              prose={prose}
              busy={busy}
              onRename={(next) => void run(() => renameSnapshot(store!, id, current, next), "The snapshot could not be renamed.")}
              onRestore={() =>
                void run(async () => {
                  if (await studio.restoreSnapshot(id, current)) onClose();
                }, "The snapshot could not be restored.")
              }
            />
          )}
        </div>
      )}
    </Dialog>
  );
}

function Compare({ snapshot, prose, busy, onRename, onRestore }: { snapshot: Snapshot; prose: string; busy: boolean; onRename: (name: string) => void; onRestore: () => void }) {
  const same = useMemo(() => compareProse(snapshot.prose, prose).rows.every((row) => row.op === "same"), [snapshot.prose, prose]);
  return (
    <div className="snapshot-compare">
      <div className="snapshot-compare-head">
        <input
          key={snapshot.name}
          defaultValue={snapshot.name}
          placeholder={label(snapshot)}
          maxLength={120}
          aria-label="Rename this snapshot"
          onBlur={(event) => event.target.value.trim() !== snapshot.name && onRename(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
        />
        <button type="button" disabled={busy || same} onClick={onRestore} title="The words there now are saved as a snapshot first">
          Restore
        </button>
      </div>
      <CompareText before={snapshot.prose} after={prose} from="Since then" whole="Whole chapter" />
    </div>
  );
}

/** Two versions of some words, with what changed between them marked. */
export function CompareText({ before, after, from, whole }: { before: string; after: string; from: string; whole: string }) {
  const [all, setAll] = useState(false);
  const { rows, added, removed } = useMemo(() => compareProse(before, after), [before, after]);
  const same = rows.every((row) => row.op === "same");
  return (
    <>
      <div className="snapshot-sum small">
        {same ? (
          <span className="muted">They are the same now.</span>
        ) : (
          <>
            <span>
              {from}: <ins>{many(added, "word")} added</ins>, <del>{many(removed, "word")} removed</del>
            </span>
            <label>
              <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} /> {whole}
            </label>
          </>
        )}
      </div>
      <div className="split-text compare-text" tabIndex={0} role="region" aria-label="What changed">
        {(same || all ? rows.map((row) => ({ row })) : folded(rows)).map((item, index) => ("row" in item ? <Row key={index} row={item.row} /> : <Skipped key={index} count={item.skipped} />))}
      </div>
    </>
  );
}

/** Only what changed, with a paragraph on either side to place it. */
function folded(rows: CompareRow[]): ({ row: CompareRow } | { skipped: number })[] {
  const out: ({ row: CompareRow } | { skipped: number })[] = [];
  let skipped = 0;
  const flush = () => {
    if (skipped) out.push({ skipped });
    skipped = 0;
  };
  rows.forEach((row, index) => {
    if ([index - 1, index, index + 1].some((at) => rows[at] && rows[at].op !== "same")) {
      flush();
      out.push({ row });
    } else skipped += 1;
  });
  flush();
  return out;
}

const Skipped = ({ count }: { count: number }) => <p className="compare-skipped">{many(count, "paragraph")} unchanged</p>;

function Row({ row }: { row: CompareRow }) {
  if (row.type === "scene") {
    const mark = <span aria-label="Scene break">* * *</span>;
    return <p className="compare-scene">{row.op === "gone" ? <del>{mark}</del> : row.op === "new" ? <ins>{mark}</ins> : mark}</p>;
  }
  const words = row.pieces.map((piece, index) => {
    const styled = piece.italic ? <em>{piece.text}</em> : shownText(piece);
    const text = piece.bold ? <strong>{styled}</strong> : styled;
    return piece.op === "gone" ? <del key={index}>{text}</del> : piece.op === "new" ? <ins key={index}>{text}</ins> : <span key={index}>{text}</span>;
  });
  if (row.type === "verse") return <p className={row.stanza ? "verse-line stanza" : "verse-line"}>{words}</p>;
  return row.type === "quote" ? <blockquote>{words}</blockquote> : <p>{words}</p>;
}
