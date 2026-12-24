import { useEffect, useState } from "react";
import { sceneTexts, withBeat } from "../model/corkboard";
import { wordCount } from "../model/markdown";
import { addVersion, pageWords, removeVersion, sceneOf, updateVersion, versionsOf, type VersionSpot } from "../model/versions";
import { settleTyping } from "../state/caret";
import { useStudio } from "../state/studio";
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
        <p className="muted">Write it another way without losing this one. You can compare the two and swap them as often as you like.</p>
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
                    <button
                      type="button"
                      className="primary"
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
                <p className="muted small">This is the one in the book. Choose another to compare it with.</p>
              ) : editing ? (
                <>
                  <textarea className="version-text" value={current.prose} aria-label={`Words of ${current.name}`} placeholder="Write it another way." onChange={(event) => studio.changeProject((book) => updateVersion(book, current.id, { prose: event.target.value }), { label: "a version", coalesce: `version:${current.id}` })} />
                  <p className="muted small">A blank line starts a paragraph. *italic*, **bold**{scene >= 0 ? ". A scene break is left out: this is one scene." : ", --- scene break."}</p>
                </>
              ) : (
                <CompareText before={pageWords(project, studio.texts, spot)} after={current.prose} from="From the page to this version" whole="All of it" />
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
