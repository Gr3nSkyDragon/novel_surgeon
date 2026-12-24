import { parseProse } from "./markdown";
import { setShown } from "./project";
import type { Beat, Project } from "./types";

/**
 * A chapter's beats are its scenes, in order: the first beat is the first
 * scene, and a scene break starts the next. A beat can be shown in its scene
 * as a guide while the scene has no words; once the writer writes there, the
 * guide is turned off, and the beat stays in the outline.
 */

/** Whether each scene of a chapter has words in it, scene by scene. A chapter always has at least one. */
export function writtenScenes(prose: string): boolean[] {
  const scenes = [false];
  for (const block of parseProse(prose)) {
    if (block.type === "scene") scenes.push(false);
    else if (block.inlines.some((inline) => inline.text.trim())) scenes[scenes.length - 1] = true;
  }
  return scenes;
}

/** Whether a beat's scene has words in it yet. */
export function beatWritten(prose: string, index: number): boolean {
  return writtenScenes(prose)[index] === true;
}

/** The beats to show as guides in a chapter: shown, with words of their own, and their scene still empty. */
export function guideBeats(beats: Beat[], prose: string): { beat: Beat; scene: number }[] {
  const written = writtenScenes(prose);
  return beats.flatMap((beat, scene) => (beat.show && beat.text.trim() && !written[scene] ? [{ beat, scene }] : []));
}

/**
 * After the writer changes a chapter's words: a shown beat whose scene was
 * empty and now has words was written over, so it is no longer shown.
 * Returns the same project when nothing changes.
 */
export function settleBeats(project: Project, chapterId: string, before: string, after: string): Project {
  const chapter = project.chapters.find((item) => item.id === chapterId);
  if (!chapter?.beats.some((beat) => beat.show)) return project;
  const [was, now] = [writtenScenes(before), writtenScenes(after)];
  const done = new Set(chapter.beats.filter((beat, scene) => beat.show && !was[scene] && now[scene]).map((beat) => beat.id));
  if (done.size === 0) return project;
  return {
    ...project,
    chapters: project.chapters.map((item) =>
      item === chapter ? { ...item, beats: item.beats.map((beat) => (done.has(beat.id) ? setShown(beat, false) : beat)) } : item,
    ),
  };
}
