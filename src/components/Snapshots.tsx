import { many, t, tx } from "../i18n";
import { isBox, shownText } from "../model/markdown";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { compareProse, putBackRows, type CompareRow } from "../model/compare";
import { paperOf, PROSE, type Paper } from "../model/paper";
import { versionsOf } from "../model/versions";
import { deleteSnapshot, listSnapshots, renameSnapshot, saveSnapshot, type Snapshot } from "../storage/snapshots";
import { settleTyping } from "../state/caret";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";
import { CloseIcon } from "./Icons";

const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const label = (snapshot: Snapshot) => snapshot.name || when(snapshot.at);

/** A chapter's snapshots: save one, see word by word what has changed since, and go back to it. */
export function SnapshotsDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const studio = useStudio();
  const { store } = studio;
  // The words as they are when the dialog opens, the last few typed included.
  useEffect(settleTyping, []);
  const prose = studio.texts[id] ?? "";
  const title = studio.project!.chapters.find((chapter) => chapter.id === id)?.title || t("Untitled chapter");
  const shown = studio.project!.kind === "screenplay" ? studio.project!.title : title;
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
      setProblem(t("The snapshots could not be read."));
    });
  }, [load]);

  const current = snapshots?.find((item) => item.id === chosen);
  const save = () =>
    run(async () => {
      const saved = await saveSnapshot(store!, id, name, prose);
      if (!open.current) return;
      setName("");
      setChosen(saved.id);
    }, t("The snapshot could not be saved."));
  const remove = (snapshot: Snapshot) =>
    run(async () => {
      await deleteSnapshot(store!, id, snapshot.id);
      studio.notify(t("Deleted “{label}”", { label: label(snapshot) }), {
        action: {
          label: t("Undo"),
          run: () =>
            void saveSnapshot(store!, id, snapshot.name, snapshot.prose, snapshot.at)
              .then(() => (open.current ? load() : undefined))
              .catch(() => studio.notify(t("The snapshot could not be put back."))),
        },
      });
    }, t("The snapshot could not be deleted."));

  return (
    <Dialog title={t("Snapshots of “{shown}”", { shown })} className="stack-dialog snapshots-dialog" onClose={onClose}>
      <form
        className="snapshot-new"
        onSubmit={(event) => {
          event.preventDefault();
          if (prose.trim()) void save();
        }}
      >
        <input value={name} maxLength={120} placeholder={t("Name it, such as “Before the big cut”")} aria-label={t("Snapshot name")} onChange={(event) => setName(event.target.value)} />
        <button type="submit" className="primary" disabled={busy || !prose.trim()}>
          {t("Save snapshot")}
        </button>
      </form>
      {problem && (
        <p className="danger-text small" role="alert">
          {problem}
        </p>
      )}
      {snapshots === null ? (
        <p className="muted">{t("Opening…")}</p>
      ) : snapshots.length === 0 ? (
        <p className="muted">{t("No snapshots yet.")}</p>
      ) : (
        <div className="snapshots">
          <ul className="snapshot-list" aria-label={t("Snapshots")}>
            {snapshots.map((snapshot) => (
              <li key={snapshot.id} className={snapshot.id === chosen ? "on" : ""}>
                <button type="button" className="snapshot-pick" aria-pressed={snapshot.id === chosen} onClick={() => setChosen(snapshot.id)}>
                  <strong>{label(snapshot)}</strong>
                  <span className="muted small">
                    {snapshot.name && `${when(snapshot.at)} · `}
                    {many(snapshot.words, "word")}
                  </span>
                </button>
                <button type="button" className="icon-button" aria-label={t("Delete {label}", { label: label(snapshot) })} title={t("Delete")} disabled={busy} onClick={() => void remove(snapshot)}>
                  <CloseIcon size={13} />
                </button>
              </li>
            ))}
          </ul>
          {current && (
            <Compare
              key={current.id}
              id={id}
              snapshot={current}
              others={snapshots.filter((item) => item !== current)}
              prose={prose}
              busy={busy}
              onRename={(next) => void run(() => renameSnapshot(store!, id, current, next), t("The snapshot could not be renamed."))}
              onRestore={() =>
                void run(async () => {
                  if (await studio.restoreSnapshot(id, current)) onClose();
                }, t("The snapshot could not be restored."))
              }
            />
          )}
        </div>
      )}
    </Dialog>
  );
}

function Compare({ id, snapshot, others, prose, busy, onRename, onRestore }: { id: string; snapshot: Snapshot; others: Snapshot[]; prose: string; busy: boolean; onRename: (name: string) => void; onRestore: () => void }) {
  const studio = useStudio();
  const [againstId, setAgainst] = useState("");
  // The chapter's other versions can be compared too. They hold words, and a time, as a snapshot does.
  const versions = useMemo(() => versionsOf(studio.project!, { chapterId: id }).filter((version) => !version.onPage).map((version): Snapshot => ({ ...version, words: 0 })), [studio.project, id]);
  const against = [...others, ...versions].find((item) => item.id === againstId);
  const paper = paperOf(studio.project);
  const whole = paper === PROSE ? t("Whole chapter") : t("Whole script");
  const same = useMemo(() => compareProse(snapshot.prose, prose, paper).rows.every((row) => row.op === "same"), [snapshot.prose, prose]);
  // Whichever is older is what it said before.
  const [older, newer] = against && against.at < snapshot.at ? [against, snapshot] : [snapshot, against];
  const putBack = (rows: number[]) => {
    studio.rewriteChapter(id, putBackRows(snapshot.prose, prose, rows, paper), t("restoring a passage"));
    studio.notify(t("Restored the passage"), { action: { label: t("Undo"), run: studio.undo } });
  };
  return (
    <div className="snapshot-compare">
      <div className="snapshot-compare-head">
        <input
          key={snapshot.name}
          defaultValue={snapshot.name}
          placeholder={label(snapshot)}
          maxLength={120}
          aria-label={t("Rename this snapshot")}
          onBlur={(event) => event.target.value.trim() !== snapshot.name && onRename(event.target.value)}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
        />
        {others.length + versions.length > 0 && (
          <select aria-label={t("Compare with")} value={against?.id ?? ""} onChange={(event) => setAgainst(event.target.value)}>
            <option value="">{t("Compare with now")}</option>
            {others.map((item) => (
              <option key={item.id} value={item.id}>
                {label(item)}
              </option>
            ))}
            {versions.length > 0 && (
              <optgroup label={t("Versions")}>
                {versions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {label(item)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
        <button type="button" data-tour="restore" disabled={busy || same} onClick={onRestore} title={t("The words there now are saved as a snapshot first")}>
          {t("Restore")}
        </button>
      </div>
      {against ? (
        <CompareText before={older.prose} after={newer!.prose} from={t("From “{label}” to “{label2}”", { label: label(older), label2: label(newer!) })} sides={[label(older), label(newer!)]} whole={whole} paper={paper} />
      ) : (
        <CompareText before={snapshot.prose} after={prose} from={t("Since then")} sides={[label(snapshot), t("Now")]} whole={whole} paper={paper} onPutBack={putBack} />
      )}
    </div>
  );
}

let inColumns = (() => {
  try {
    return localStorage.getItem("novel-surgeon.compare") === "beside";
  } catch {
    return false;
  }
})();
const besideWatchers = new Set<() => void>();
const watchBeside = (watch: () => void) => (besideWatchers.add(watch), () => void besideWatchers.delete(watch));
function setBeside(on: boolean) {
  inColumns = on;
  try {
    localStorage.setItem("novel-surgeon.compare", on ? "beside" : "inline");
  } catch {
    // Kept until the app closes.
  }
  besideWatchers.forEach((watch) => watch());
}

/** One paragraph as each version has it, its changed words marked. */
function Beside({ row }: { row: CompareRow }) {
  const side = (without: "gone" | "new") => <div>{row.op !== without && <Row row={{ ...row, pieces: row.pieces.filter((piece) => piece.op !== without) }} />}</div>;
  return (
    <div className="compare-sides">
      {side("new")}
      {side("gone")}
    </div>
  );
}

/** Two versions of some words, with what changed between them marked. With `onPutBack`, each change can be put back on its own. */
export function CompareText({ before, after, from, sides, whole, paper = PROSE, onPutBack, putLabel = "Restore" }: { before: string; after: string; from: string; /** What each column is, side by side. */ sides: [string, string]; whole: string; paper?: Paper; onPutBack?: (rows: number[]) => void; /** What the button beside a change says. */ putLabel?: string }) {
  const [all, setAll] = useState(false);
  const beside = useSyncExternalStore(watchBeside, () => inColumns);
  const { rows, added, removed } = useMemo(() => compareProse(before, after, paper), [before, after, paper]);
  const same = rows.every((row) => row.op === "same");
  /** Changed paragraphs one after another are a passage, put back together from its first. */
  const passage = (index: number): number[] => {
    if (rows[index - 1] && rows[index - 1].op !== "same") return [];
    let end = index;
    while (rows[end] && rows[end].op !== "same") end += 1;
    return Array.from({ length: end - index }, (_, at) => index + at);
  };
  return (
    <>
      <div className="snapshot-sum small">
        {same ? (
          <span className="muted">{t("They are the same now.")}</span>
        ) : (
          <>
            <span>
              {from}: <ins>{t("{many} added", { many: many(added, "word") })}</ins>, <del>{t("{many} removed", { many: many(removed, "word") })}</del>
            </span>
            <span className="row">
              <label>
                <input type="checkbox" checked={beside} onChange={(event) => setBeside(event.target.checked)} />{" "}{t("Side by side")}
              </label>
              <label>
                <input type="checkbox" checked={all} onChange={(event) => setAll(event.target.checked)} /> {whole}
              </label>
            </span>
          </>
        )}
      </div>
      <div className={beside && !same ? "split-text compare-text beside" : "split-text compare-text"} tabIndex={0} role="region" aria-label={t("What changed")}>
        {beside && !same && (
          <div className="compare-sides compare-names small">
            <strong>{sides[0]}</strong>
            <strong>{sides[1]}</strong>
          </div>
        )}
        {(same || all ? rows.map((row, index) => ({ row, index })) : folded(rows)).map((item, key) => {
          if (!("row" in item)) return <Skipped key={key} count={item.skipped} what={paper === PROSE ? "paragraph" : "line"} />;
          const words = beside && !same ? <Beside row={item.row} /> : <Row row={item.row} />;
          if (!onPutBack || item.row.op === "same") return <Fragment key={key}>{words}</Fragment>;
          const run = passage(item.index);
          return (
            <div key={key} className="compare-change">
              {words}
              <span className="compare-put">
                {run.length > 1 && (
                  <button type="button" className="ghost small" onClick={() => onPutBack(run)}>
                    {tx("{putLabel} all {run}", { putLabel, run: run.length })}
                  </button>
                )}
                <button type="button" className="ghost small" aria-label={t("{putLabel} this paragraph", { putLabel })} onClick={() => onPutBack([item.index])}>
                  {putLabel}
                </button>
              </span>
            </div>
          );
        })}
      </div>
    </>
  );
}

type Folded = { row: CompareRow; index: number } | { skipped: number };

/** Only what changed, with a paragraph on either side to place it. */
function folded(rows: CompareRow[]): Folded[] {
  const out: Folded[] = [];
  let skipped = 0;
  const flush = () => {
    if (skipped) out.push({ skipped });
    skipped = 0;
  };
  rows.forEach((row, index) => {
    if ([index - 1, index, index + 1].some((at) => rows[at] && rows[at].op !== "same")) {
      flush();
      out.push({ row, index });
    } else skipped += 1;
  });
  flush();
  return out;
}

const Skipped = ({ count, what }: { count: number; what: string }) => <p className="compare-skipped">{t("{many} unchanged", { many: many(count, what) })}</p>;

export function Row({ row }: { row: CompareRow }) {
  if (row.type === "scene") {
    const mark = <span aria-label={t("Scene break")}>* * *</span>;
    return <p className="compare-scene">{row.op === "gone" ? <del>{mark}</del> : row.op === "new" ? <ins>{mark}</ins> : mark}</p>;
  }
  if (row.type === "picture") return <p className="compare-scene">{row.op === "gone" ? <del>{t("Picture")}</del> : row.op === "new" ? <ins>{t("Picture")}</ins> : t("Picture")}</p>;
  const words = row.pieces.map((piece, index) => {
    const styled = piece.italic ? <em>{piece.text}</em> : shownText(piece);
    let text = piece.bold ? <strong>{styled}</strong> : styled;
    if (piece.underline) text = <u>{text}</u>;
    if (piece.strike) text = <s>{text}</s>;
    return piece.op === "gone" ? <del key={index}>{text}</del> : piece.op === "new" ? <ins key={index}>{text}</ins> : <span key={index}>{text}</span>;
  });
  if (row.line) return <p className={`compare-line ${row.line}`}>{words}</p>;
  if (isBox(row.type)) return <p className={`box-line ${row.type}${row.stanza ? " stanza" : ""}`}>{words}</p>;
  if (row.type === "cell") return <p className="box-line cell">{words}</p>;
  if (row.type === "verse") return <p className={row.stanza ? "verse-line stanza" : "verse-line"}>{words}</p>;
  return row.type === "quote" ? <blockquote>{words}</blockquote> : <p>{words}</p>;
}
