import { t } from "../../i18n";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { adaptScenes, novelScenes, type NovelScene } from "../../model/adapt";
import { bookAuthor } from "../../model/frontPages";
import type { Project } from "../../model/types";
import { useStudio } from "../../state/studio";
import { libraryStore, type LibraryProject } from "../../storage/library";
import { loadStudio } from "../../storage/projectIO";
import type { ProjectStore } from "../../storage/store";
import { Dialog } from "../Dialog";

type Novel = { project: Project; texts: Record<string, string>; store: ProjectStore };

/** Starts a screenplay from the scenes of a novel. */
export function AdaptDialog({ novels, onClose }: { novels: LibraryProject[]; onClose: () => void }) {
  const studio = useStudio();
  const [id, setId] = useState(novels[0].id);
  const [novel, setNovel] = useState<Novel | null>(null);
  const [problem, setProblem] = useState("");
  const [left, setLeft] = useState<Set<string>>(new Set());
  const [words, setWords] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false;
    setNovel(null);
    setProblem("");
    setLeft(new Set());
    const store = libraryStore(novels.find((item) => item.id === id)!);
    loadStudio(store)
      .then(({ project, texts }) => gone || setNovel({ project, texts, store }))
      .catch(() => gone || setProblem(t("That novel could not be opened.")));
    return () => {
      gone = true;
    };
  }, [id, novels]);
  const chapters = useMemo(() => {
    const found = new Map<string, NovelScene[]>();
    for (const scene of novel ? novelScenes(novel.project, novel.texts) : []) found.set(scene.chapterId, [...(found.get(scene.chapterId) ?? []), scene]);
    return [...found];
  }, [novel]);
  const all = chapters.flatMap(([, scenes]) => scenes.map((scene) => scene.key));
  const picked = all.filter((key) => !left.has(key));
  const set = (keys: string[], on: boolean) => setLeft((now) => new Set(on ? [...now].filter((key) => !keys.includes(key)) : [...now, ...keys]));
  const begin = async () => {
    if (!novel || busy) return;
    setBusy(true);
    const { project, texts, store } = novel;
    const author = bookAuthor(project);
    const titlePage = { title: project.title, source: `Based on the novel “${project.title}”${author ? ` by ${author}` : ""}` };
    await studio.newScript(project.title, { titlePage, lines: adaptScenes(project, texts, new Set(picked), words), omitted: [] }, { project, store });
    setBusy(false);
  };
  const box = (keys: string[], label: string, className: string) => (
    <label key={keys[0]} className={className}>
      <input
        type="checkbox"
        checked={keys.every((key) => !left.has(key))}
        ref={(input) => {
          if (input) input.indeterminate = keys.some((key) => left.has(key)) && keys.some((key) => !left.has(key));
        }}
        onChange={(event) => set(keys, event.target.checked)}
      />
      <span title={label}>{label}</span>
    </label>
  );
  return createPortal(
    <Dialog title={t("Adapt a Novel")} className="stack-dialog adapt-dialog" onClose={onClose}>
      <select aria-label={t("Novel")} value={id} onChange={(event) => setId(event.target.value)}>
        {novels.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
      {problem && <p className="danger-text small" role="alert">{problem}</p>}
      {!novel ? !problem && <p className="muted">{t("Opening…")}</p> : !all.length ? <p className="muted">{t("No scenes in this novel yet.")}</p> : (
        <div className="adapt-scenes" role="group" aria-label={t("Scenes")}>
          {chapters.map(([chapterId, scenes]) => (
            <div key={chapterId}>
              {box(scenes.map((scene) => scene.key), novel.project.chapters.find((chapter) => chapter.id === chapterId)?.title.trim() || t("Untitled Chapter"), "adapt-chapter")}
              {scenes.length > 1 && scenes.map((scene) => box([scene.key], scene.name, "adapt-scene"))}
            </div>
          ))}
        </div>
      )}
      <div className="segmented" role="group" aria-label={t("What to Bring")}>
        <button type="button" className={words ? "on" : ""} aria-pressed={words} onClick={() => setWords(true)}>{t("Dialogue and Action")}</button>
        <button type="button" className={words ? "" : "on"} aria-pressed={!words} onClick={() => setWords(false)}>{t("Scene Cards Only")}</button>
      </div>
      <div className="row">
        <span className="muted small">{all.length > 0 && t("{picked} of {all} scenes", { picked: picked.length.toLocaleString(), all: all.length.toLocaleString() })}</span>
        <span className="spacer" />
        <button type="button" className="ghost" onClick={onClose}>{t("Cancel")}</button>
        <button type="button" className="primary" disabled={!picked.length || busy} onClick={() => void begin()}>{t("Start Screenplay")}</button>
      </div>
    </Dialog>,
    document.body,
  );
}
