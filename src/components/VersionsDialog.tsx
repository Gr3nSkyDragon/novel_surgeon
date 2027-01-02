import { useEffect, useState } from "react";
import { sceneTexts, withBeat } from "../model/corkboard";
import { wordCount } from "../model/markdown";
import type { Side } from "../model/clashes";
import { takeRows } from "../model/compare";
import { addVersion, mergeVersion, pageWords, putWords, removeVersion, sceneOf, settleMerge, updateVersion, versionsOf, type VersionMerge, type VersionSpot } from "../model/versions";
import { listSnapshots, type Snapshot } from "../storage/snapshots";
import { settleTyping } from "../state/caret";
import { useStudio } from "../state/studio";
import { Sides } from "./ClashesDialog";
import { Dialog } from "./Dialog";
import { CloseIcon, PlusIcon } from "./Icons";
import { CompareText } from "./Snapshots";

const many = (count: number) => `${count.toLocaleString()} word${count === 1 ? "" : "s"}`;

/** Other versions of a chapter, or of one of its scenes: write them, compare them with the page, and swap them in. */
export function VersionsDialog({ id, beatId, onClose }: { id: string; beatId?: string; onClose: () => void }) {
  const studio = useStudio();
  useEffect(settleTyping, []);
  const project = studio.project!;
  const chapter = project.chapters.find((item) => item.id === id)!;
  const scenes = sceneTexts(studio.texts[id] ?? "");
  const count = Math.max(scenes.length, chapter.beats.length);
  /** -1 is the whole chapter. */
  const [scene, setScene] = useState(() => (beatId ? chapter.beats.findIndex((beat) => beat.id === beatId) : -1));
  const [chosen, setChosen] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const beat = chapter.beats[scene];
  const spot: VersionSpot = { chapterId: id, ...(beat ? { beatId: beat.id } : {}) };
  // A scene with no beat yet can have no versions either.
  const versions = scene >= 0 && !beat ? [] : versionsOf(project, spot);
  const now = scene >= 0 ? (scenes[scene] ?? "") : (studio.texts[id] ?? "");
  const current = versions.find((version) => version.id === chosen) ?? versions.find((version) => !version.onPage);
  const lost = (project.versions ?? []).filter((version) => version.beatId && !version.onPage && version.chapterId === id && !sceneOf(project, version.beatId));
  const page = pageWords(project, studio.texts, spot);
  const nameOf = (item: { name: string; at: number }) => item.name || new Date(item.at).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  /** What the version can be set against besides the page: the other versions, and the whole chapter's snapshots. */
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const { store } = studio;
  useEffect(() => {
    let here = true;
    if (store) void listSnapshots(store, id).then((found) => here && setSnapshots(found), () => {});
    return () => void (here = false);
  }, [store, id]);
  const [against, setAgainst] = useState("");
  const others = [...versions.filter((version) => version !== current && !version.onPage), ...(scene < 0 ? snapshots : [])];
  const other = others.find((item) => item.id === against);
  const [merging, setMerging] = useState<VersionMerge | null>(null);
  const [sides, setSides] = useState<Record<string, Side>>({});
  const clashes = merging?.clashes;
  useEffect(() => setMerging(null), [current?.id, scene]);
  const undoable = (text: string) => studio.notify(text, { action: { label: "Undo", run: studio.undo } });
  /** The version's changes go into the page, and it is done with. */
  const finish = (merge: VersionMerge) => {
    const put = current && putWords(project, studio.texts, spot, settleMerge(merge, sides));
    setMerging(null);
    if (!put) return;
    studio.rewriteChapter(put.chapterId, put.prose, "merging a version", (book) => removeVersion(book, current.id));
    undoable(`Merged “${nameOf(current)}”`);
  };
  /** Only some of its paragraphs. */
  const take = (rows: number[]) => {
    const put = current && putWords(project, studio.texts, spot, takeRows(page, current.prose, rows));
    if (!put) return;
    studio.rewriteChapter(put.chapterId, put.prose, "using a passage");
    undoable("Put the passage on the page");
  };
  const add = (prose: string) => {
    let made = "";
    studio.changeProject(
      (book) => {
        const held = scene >= 0 ? withBeat(book, id, scene) : { project: book, beatId: undefined };
        const result = addVersion(held.project, { chapterId: id, beatId: held.beatId }, "", prose);
        made = result.id;
        return result.project;
      },
      { label: "a new version" },
    );
    setChosen(made);
    setEditing(true);
  };
  const name = (index: number) => {
    const words = chapter.beats[index]?.text.trim() || (scenes[index] ?? "").slice(0, 50).trim();
    return `Scene ${index + 1}${words ? `: ${words.length > 50 ? `${words.slice(0, 50)}…` : words}` : ""}`;
  };
  return (
    <Dialog title={`Versions of “${chapter.title || "Untitled chapter"}”`} className="stack-dialog snapshots-dialog" onClose={onClose}>
      <div className="row versions-tools">
        <select
          value={scene}
          aria-label="Versions of"
          onChange={(event) => {
            setScene(Number(event.target.value));
            setChosen(null);
          }}
        >
          <option value={-1}>The whole chapter</option>
          {Array.from({ length: count }, (_, index) => (
            <option key={index} value={index}>
              {name(index)}
            </option>
          ))}
        </select>
        <button type="button" className="primary" onClick={() => add(now)}>
          <PlusIcon size={14} /> New version from the page
        </button>
        <button type="button" className="ghost" onClick={() => add("")}>
          Start blank
        </button>
      </div>
      {!versions.length ? (
        <p className="muted">Write it another way, then merge it, swap it in, or delete it.</p>
      ) : (
        <div className="snapshots">
          <ul className="snapshot-list" aria-label="Versions">
            {versions.map((version) => (
              <li key={version.id} className={version === current ? "on" : ""}>
                <button type="button" className="snapshot-pick" aria-pressed={version === current} onClick={() => setChosen(version.id)}>
                  <strong>{version.name || "Untitled"}</strong>
                  <span className="muted small">{version.onPage ? `On the page · ${many(wordCount(now))}` : many(wordCount(version.prose))}</span>
                </button>
                {!version.onPage && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Delete ${version.name}`}
                    title="Delete"
                    onClick={() => {
                      studio.changeProject((book) => removeVersion(book, version.id), { label: "deleting a version" });
                      studio.notify(`Deleted “${version.name}”`, { action: { label: "Undo", run: studio.undo } });
                    }}
                  >
                    <CloseIcon size={13} />
                  </button>
                )}
              </li>
            ))}
          </ul>
          {current && (
            <div className="snapshot-compare" key={current.id}>
              <div className="snapshot-compare-head">
                <input value={current.name} maxLength={200} aria-label="Version name" onChange={(event) => studio.changeProject((book) => updateVersion(book, current.id, { name: event.target.value }), { label: "a version’s name", coalesce: `version-name:${current.id}` })} />
                {!current.onPage && (
                  <>
                    <div className="segmented" role="group" aria-label="Show">
                      <button type="button" className={editing ? "" : "on"} aria-pressed={!editing} onClick={() => setEditing(false)}>
                        Compare
                      </button>
                      <button type="button" className={editing ? "on" : ""} aria-pressed={editing} onClick={() => setEditing(true)}>
                        Write
                      </button>
                    </div>
                    {!editing && others.length > 0 && (
                      <select aria-label="Compare with" value={other?.id ?? ""} onChange={(event) => setAgainst(event.target.value)}>
                        <option value="">Compare with the page</option>
                        {others.map((item) => (
                          <option key={item.id} value={item.id}>
                            {nameOf(item)}
                          </option>
                        ))}
                      </select>
                    )}
                    {current.base !== undefined && (
                      <button
                        type="button"
                        title="Puts this version’s changes into the page, and keeps the page’s own"
                        disabled={!!merging}
                        onClick={() => {
                          const merge = mergeVersion(project, studio.texts, current);
                          if (!merge) return;
                          setEditing(false);
                          setSides({});
                          if (merge.clashes.length) setMerging(merge);
                          else finish(merge);
                        }}
                      >
                        Merge
                      </button>
                    )}
                    <button
                      type="button"
                      className="primary"
                      data-tour="put-on-page"
                      title="The words on the page now are kept as a version"
                      onClick={() => {
                        studio.swapVersion(current.id);
                        setEditing(false);
                      }}
                    >
                      Put on the page
                    </button>
                  </>
                )}
              </div>
              {current.onPage ? (
                <p className="muted small">In the book now. Choose another to compare.</p>
              ) : editing ? (
                <>
                  <textarea className="version-text" value={current.prose} aria-label={`Words of ${current.name}`} placeholder="Write it another way." onChange={(event) => studio.changeProject((book) => updateVersion(book, current.id, { prose: event.target.value }), { label: "a version", coalesce: `version:${current.id}` })} />
                  <p className="muted small">*italic*, **bold**{scene >= 0 ? "" : ", --- scene break"}</p>
                </>
              ) : (
                <>
                  {clashes && clashes.length > 0 && (
                    <div className="merge-ask" role="group" aria-label="Changed in both">
                      <p>
                        <strong>{clashes.length === 1 ? "1 paragraph changed" : `${clashes.length} paragraphs changed`} in both.</strong> Choose which to keep.
                      </p>
                      <div className="merge-list">
                        {clashes.map((clash) => (
                          <Sides key={clash.id} clash={clash} names={["On the page", current.name || "This version"]} picked={sides[clash.id] ?? "mine"} onPick={(side) => setSides({ ...sides, [clash.id]: side })} />
                        ))}
                      </div>
                      <div className="row">
                        <button type="button" className="primary" onClick={() => finish(merging!)}>
                          Merge
                        </button>
                        <button type="button" className="ghost" onClick={() => setMerging(null)}>
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                  {!merging &&
                    (other ? (
                      <CompareText key={other.id} before={other.prose} after={current.prose} from={`From “${nameOf(other)}” to “${nameOf(current)}”`} sides={[nameOf(other), nameOf(current)]} whole="All of it" />
                    ) : (
                      <CompareText before={page} after={current.prose} from="From the page to this version" sides={["On the page", nameOf(current)]} whole="All of it" putLabel="Use" onPutBack={take} />
                    ))}
                </>
              )}
            </div>
          )}
        </div>
      )}
      {lost.length > 0 && (
        <details className="small">
          <summary>{lost.length === 1 ? "1 version of a scene that is gone" : `${lost.length} versions of scenes that are gone`}</summary>
          {lost.map((version) => (
            <p key={version.id}>
              <strong>{version.name}</strong>{" "}
              <button type="button" className="link-button" onClick={() => void navigator.clipboard.writeText(version.prose).then(() => studio.notify("Copied"))}>
                Copy its words
              </button>
            </p>
          ))}
        </details>
      )}
    </Dialog>
  );
}
