import { useMemo, useRef } from "react";
import { entryById } from "../model/bible";
import { castOf, chapterSpeeches, tableRead, type Cast, type Speech } from "../model/speakers";
import type { Project } from "../model/types";
import { VOICE_GROUPS, voiceById } from "../voice/voices";

/** The book's cast and speeches, worked out once and again only when the words or the scenes change. */
export type TableCast = { on: boolean; cast: Cast; speeches: (chapterId: string) => Speech[]; voices: Record<string, string>; name: (id: string) => string };

export function useTableRead(project: Project | null, texts: Record<string, string>, needed: boolean): TableCast | null {
  const read = project ? tableRead(project) : null;
  const wanted = needed || !!read?.on;
  const entries = project?.bible?.entries;
  const cast = useMemo(() => (project && wanted ? castOf(project, texts) : []), [entries, project?.acts, texts, wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  const kept = useRef(new Map<string, { of: unknown[]; speeches: Speech[] }>());
  return useMemo(() => {
    if (!project || !read || !wanted) return null;
    const speeches = (chapterId: string) => {
      const of = [texts[chapterId], cast, project.chapters.find((chapter) => chapter.id === chapterId)?.beats, read.fixes];
      const before = kept.current.get(chapterId);
      if (before && before.of.every((item, index) => item === of[index])) return before.speeches;
      const found = chapterSpeeches(project, chapterId, texts[chapterId] ?? "", cast);
      kept.current.set(chapterId, { of, speeches: found });
      return found;
    };
    // A voice this version doesn't have is the narrator's.
    const voices = Object.fromEntries(Object.entries(read.voices).filter(([, voice]) => voiceById(voice)));
    return { on: !!read.on, cast, speeches, voices, name: (id) => entryById(project, id)?.name.trim() || "Unnamed" };
  }, [project, texts, cast, read, wanted]); // eslint-disable-line react-hooks/exhaustive-deps
}

const ALL = VOICE_GROUPS.flatMap((group) => group.voices);
const isWoman = (id: string) => id[1] === "f";

/**
 * A voice for everyone who has none, those who speak most first. Women's and
 * men's voices go by how the prose speaks of each character, and nobody shares
 * one until they run out.
 */
export function suggestVoices(speakers: { id: string; gender?: string }[], voices: Record<string, string>, narrator: string): Record<string, string> {
  const next = { ...voices };
  for (const { id, gender } of speakers) {
    if (next[id]) continue;
    const uses = (voice: string) => (voice === narrator ? 1 : 0) + Object.values(next).filter((other) => other === voice).length;
    const fits = ALL.filter((voice) => (gender === "she" ? isWoman(voice.id) : gender === "he" ? !isWoman(voice.id) : true));
    next[id] = fits.reduce((best, voice) => (uses(voice.id) < uses(best.id) ? voice : best)).id;
  }
  return next;
}
