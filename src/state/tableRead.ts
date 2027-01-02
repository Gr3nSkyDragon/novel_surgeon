import { t } from "../i18n";
import { useMemo, useRef } from "react";
import { addEntry, entriesOf, entryById, updateEntry } from "../model/bible";
import { bookText, entryMentions } from "../model/bibleMentions";
import { tierFor, withNames, type NamePick } from "../model/autofill";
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
    return { on: !!read.on, cast, speeches, voices, name: (id) => entryById(project, id)?.name.trim() || t("Unnamed") };
  }, [project, texts, cast, read, wanted]); // eslint-disable-line react-hooks/exhaustive-deps
}

const EVERY = VOICE_GROUPS.flatMap((group) => group.voices);
// The rougher ones last, once the better ones are taken.
const ALL = [...EVERY.filter((voice) => !voice.rough), ...EVERY.filter((voice) => voice.rough)];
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

/** Puts people the book names into the Story Bible, and gives each a voice, the most named first. */
export function castNames(project: Project, texts: Record<string, string>, picks: NamePick[], narrator: string): Project {
  const order = [...picks].sort((a, b) => b.found.count - a.found.count).map((pick) => pick.id);
  return cast(withNames(project, picks, () => ({ kind: "character" })), texts, order, narrator);
}

/** The same for someone the writer named themselves. */
export function castNew(project: Project, texts: Record<string, string>, name: string, narrator: string): Project {
  const there = entriesOf(project, "character").find((entry) => entry.name.trim().toLowerCase() === name.toLowerCase());
  if (there) return project;
  const added = addEntry(project, "character", name);
  return cast(added.project, texts, [added.id], narrator);
}

function cast(project: Project, texts: Record<string, string>, ids: string[], narrator: string): Project {
  const book = bookText(project, texts);
  const counts = new Map(entriesOf(project, "character").map((entry) => [entry.id, entryMentions(book, entry).count]));
  const top = Math.max(1, ...counts.values());
  const next = ids.reduce((now, id) => updateEntry(now, id, { tier: tierFor(counts.get(id) ?? 0, top) }), project);
  const people = castOf(next, texts);
  const read = tableRead(next);
  const voices = suggestVoices(ids.map((id) => ({ id, gender: people.find((person) => person.id === id)?.gender })), read.voices, narrator);
  return { ...next, tableRead: { ...read, on: true, voices } };
}
