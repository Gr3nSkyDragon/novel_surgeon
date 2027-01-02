import { many, t, tn, tx } from "../i18n";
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
  const undoable = (text: string) => studio.notify(text, { action: { label: t("Undo"), run: studio.undo } });
  /** The version's changes go into the page, and it is done with. */
  const finish = (merge: VersionMerge) => {
    const put = current && putWords(project, studio.texts, spot, settleMerge(merge, sides));
    setMerging(null);
    if (!put) return;
    studio.rewriteChapter(put.chapterId, put.prose, t("merging a version"), (book) => removeVersion(book, current.id));
    undoable(t("Merged “{nameOf}”", { nameOf: nameOf(current) }));
  };
  /** Only some of its paragraphs. */
  const take = (rows: number[]) => {
    const put = current && putWords(project, studio.texts, spot, takeRows(page, current.prose, rows));
    if (!put) return;
    studio.rewriteChapter(put.chapterId, put.prose, t("using a passage"));
    undoable(t("Put the passage on the page"));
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
      { label: t("a new version") },
    );
    setChosen(made);
    setEditing(true);
  };
  const name = (index: number) => {
    const words = chapter.beats[index]?.text.trim() || (scenes[index] ?? "").slice(0, 50).trim();
    return t("Scene {index}{x}", { index: index + 1, x: words ? `: ${words.length > 50 ? `${words.slice(0, 50)}…` : words}` : "" });
  };
  return (
    <Dialog title={t("Versions of “{title}”", { title: chapter.title || t("Untitled chapter") })} className="stack-dialog snapshots-dialog" onClose={onClose}>
      <div className="row versions-tools">
        <select
          value={scene}
          aria-label={t("Versions of")}
          onChange={(event) => {
            setScene(Number(event.target.value));
            setChosen(null);
          }}
        >
          <option value={-1}>{t("The whole chapter")}</option>
          {Array.from({ length: count }, (_, index) => (
            <option key={index} value={index}>
              {name(index)}
            </option>
          ))}
        </select>
        <button type="button" className="primary" onClick={() => add(now)}>
          <PlusIcon size={14} />{" "}{t("New version from the page")}
        </button>
        <button type="button" className="ghost" onClick={() => add("")}>
          {t("Start blank")}
        </button>
      </div>
      {!versions.length ? (
        <p className="muted">{t("Write it another way, then merge it, swap it in, or delete it.")}</p>
      ) : (
        <div className="snapshots">
          <ul className="snapshot-list" aria-label={t("Versions")}>
            {versions.map((version) => (
              <li key={version.id} className={version === current ? "on" : ""}>
                <button type="button" className="snapshot-pick" aria-pressed={version === current} onClick={() => setChosen(version.id)}>
                  <strong>{version.name || t("Untitled")}</strong>
                  <span className="muted small">{version.onPage ? t("On the page · {many}", { many: many(wordCount(now), "word") }) : many(wordCount(version.prose), "word")}</span>
                </button>
                {!version.onPage && (
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={t("Delete {name}", { name: version.name })}
                    title={t("Delete")}
                    onClick={() => {
                      studio.changeProject((book) => removeVersion(book, version.id), { label: t("deleting a version") });
                      studio.notify(t("Deleted “{name}”", { name: version.name }), { action: { label: t("Undo"), run: studio.undo } });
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
                <input value={current.name} maxLength={200} aria-label={t("Version name")} onChange={(event) => studio.changeProject((book) => updateVersion(book, current.id, { name: event.target.value }), { label: t("a version’s name"), coalesce: `version-name:${current.id}` })} />
                {!current.onPage && (
                  <>
                    <div className="segmented" role="group" aria-label={t("Show")}>
                      <button type="button" className={editing ? "" : "on"} aria-pressed={!editing} onClick={() => setEditing(false)}>
                        {t("Compare")}
                      </button>
                      <button type="button" className={editing ? "on" : ""} aria-pressed={editing} onClick={() => setEditing(true)}>
                        {t("Write")}
                      </button>
                    </div>
                    {!editing && others.length > 0 && (
                      <select aria-label={t("Compare with")} value={other?.id ?? ""} onChange={(event) => setAgainst(event.target.value)}>
                        <option value="">{t("Compare with the page")}</option>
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
                        title={t("Puts this version’s changes into the page, and keeps the page’s own")}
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
                        {t("Merge")}
                      </button>
                    )}
                    <button
                      type="button"
                      className="primary"
                      data-tour="put-on-page"
                      title={t("The words on the page now are kept as a version")}
                      onClick={() => {
                        studio.swapVersion(current.id);
                        setEditing(false);
                      }}
                    >
                      {t("Put on the page")}
                    </button>
                  </>
                )}
              </div>
              {current.onPage ? (
                <p className="muted small">{t("In the book now. Choose another to compare.")}</p>
              ) : editing ? (
                <>
                  <textarea className="version-text" value={current.prose} aria-label={t("Words of {name}", { name: current.name })} placeholder={t("Write it another way.")} onChange={(event) => studio.changeProject((book) => updateVersion(book, current.id, { prose: event.target.value }), { label: t("a version"), coalesce: `version:${current.id}` })} />
                  <p className="muted small">{scene >= 0 ? t("*italic*, **bold**") : t("*italic*, **bold**, --- scene break")}</p>
                </>
              ) : (
                <>
                  {clashes && clashes.length > 0 && (
                    <div className="merge-ask" role="group" aria-label={t("Changed in both")}>
                      <p>
                        <strong>{tx("{x} in both.", { x: tn(clashes.length, "1 paragraph changed", "{clashes} paragraphs changed", { clashes: clashes.length }) })}</strong>{" "}{t("Choose which to keep.")}
                      </p>
                      <div className="merge-list">
                        {clashes.map((clash) => (
                          <Sides key={clash.id} clash={clash} names={[t("On the page"), current.name || t("This version")]} picked={sides[clash.id] ?? "mine"} onPick={(side) => setSides({ ...sides, [clash.id]: side })} />
                        ))}
                      </div>
                      <div className="row">
                        <button type="button" className="primary" onClick={() => finish(merging!)}>
                          {t("Merge")}
                        </button>
                        <button type="button" className="ghost" onClick={() => setMerging(null)}>
                          {t("Cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                  {!merging &&
                    (other ? (
                      <CompareText key={other.id} before={other.prose} after={current.prose} from={t("From “{nameOf}” to “{nameOf2}”", { nameOf: nameOf(other), nameOf2: nameOf(current) })} sides={[nameOf(other), nameOf(current)]} whole={t("All of it")} />
                    ) : (
                      <CompareText before={page} after={current.prose} from={t("From the page to this version")} sides={[t("On the page"), nameOf(current)]} whole={t("All of it")} putLabel={t("Use")} onPutBack={take} />
                    ))}
                </>
              )}
            </div>
          )}
        </div>
      )}
      {lost.length > 0 && (
        <details className="small">
          <summary>{tn(lost.length, "1 version of a scene that is gone", "{lost} versions of scenes that are gone", { lost: lost.length })}</summary>
          {lost.map((version) => (
            <p key={version.id}>
              <strong>{version.name}</strong>{" "}
              <button type="button" className="link-button" onClick={() => void navigator.clipboard.writeText(version.prose).then(() => studio.notify(t("Copied")))}>
                {t("Copy its words")}
              </button>
            </p>
          ))}
        </details>
      )}
    </Dialog>
  );
}
