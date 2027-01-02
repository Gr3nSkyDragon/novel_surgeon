import { t, tn } from "../i18n";
import { weigh, whole, type Fields, type Print } from "./phoneBible";
import { tidyScene } from "./scenes";
import type { Setup } from "./setups";
import type { Beat, PhoneMarks, Project, SceneDetails } from "./types";

/**
 * Scenes coming home from the phone: each one's beat and details, the order
 * they stand in, and the setups between them. One field at a time, as with the
 * Story Bible, so a status set on the phone and a place set here both stay.
 */

/** Marks this book's scenes as ones the phone has seen. Books opened by older phone apps have no such mark. */
export const SCENES = "scenes";
const sceneMark = (id: string, field?: string) => `scene:${id}${field ? `:${field}` : ""}`;
const layoutMark = (chapterId: string) => `${SCENES}:${chapterId}`;
const setupMark = (id: string, field?: string) => `setup:${id}${field ? `:${field}` : ""}`;

const DETAILS = ["pov", "place", "cast", "when", "label", "status", "marks", "irony", "link"] as const;
/** The mark says how much of a scene the phone kept a record of. The first apps left its time label out. */
const WITH_LABELS = "2";
type Placed = { chapterId: string; beat: Beat };

const filled = (fields: Record<string, string | undefined>): Fields => Object.fromEntries(Object.entries(fields).filter((pair): pair is [string, string] => !!pair[1]?.trim()));
const beatFields = ({ text, scene }: Beat): Fields => filled({ text, pov: scene?.pov, place: scene?.place, cast: [...(scene?.cast ?? [])].sort().join(","), when: scene?.when, label: scene?.label, status: scene?.status, marks: scene?.marks?.join(","), irony: scene?.irony, link: scene?.link });
const setupFields = ({ text, from, to, kind, twist, changes }: Setup): Fields => filled({ text, from, to, kind, twist, changes });
const layoutOf = (beats: Beat[]) => beats.map((beat) => beat.id).join(" ");

function withDetail(beat: Beat, field: string, value: string): Beat {
  if (field === "text") return { ...beat, text: value };
  const { scene, ...rest } = beat;
  const next = tidyScene({ ...scene, [field]: field === "cast" || field === "marks" ? value.split(",").filter(Boolean) : value || undefined } as SceneDetails);
  return next ? { ...rest, scene: next } : rest;
}

/** Every field of some items, by its mark. */
function marksFor(mark: (id: string, field?: string) => string, items: { id: string; fields: Fields }[], print: Print): PhoneMarks {
  return Object.fromEntries(
    items.flatMap(({ id, fields }) => [[mark(id), { text: print(whole(fields)), title: "" }], ...Object.entries(fields).map(([field, value]) => [mark(id, field), { text: print(value.trim()), title: "" }])]),
  );
}

export function sceneMarks(project: Project, print: Print): PhoneMarks {
  return {
    [SCENES]: { text: WITH_LABELS, title: "" },
    ...Object.fromEntries(project.chapters.map((chapter) => [layoutMark(chapter.id), { text: print(layoutOf(chapter.beats)), title: "" }])),
    ...marksFor(sceneMark, project.chapters.flatMap((chapter) => chapter.beats.map((beat) => ({ id: beat.id, fields: { ...beatFields(beat), in: chapter.id } }))), print),
    ...marksFor(setupMark, (project.setups ?? []).map((setup) => ({ id: setup.id, fields: setupFields(setup) })), print),
  };
}

const recorded = (base: PhoneMarks) => (beat: Beat): Fields => {
  const { label, ...rest } = beatFields(beat);
  return base[SCENES]?.text === WITH_LABELS && label ? { ...rest, label } : rest;
};

/** Whether a chapter's scenes were worked on since the phone had them, and that work has not been here before. */
export function scenesTouched(chapter: { id: string; beats: Beat[] }, base: PhoneMarks, brought: PhoneMarks, print: Print): boolean {
  if (!base[SCENES]) return false;
  const fieldsOf = recorded(base);
  const known = (mark: string, now: string) => base[mark]?.text === now || brought[mark]?.text === now;
  return !known(layoutMark(chapter.id), print(layoutOf(chapter.beats))) || chapter.beats.some((beat) => !known(sceneMark(beat.id), print(whole({ ...fieldsOf(beat), in: chapter.id }))));
}

/** One list's order, with what only the other has put in after whatever it follows there. */
function weave(spine: string[], other: string[]): string[] {
  const out = [...spine];
  other.forEach((id, index) => {
    if (out.includes(id)) return;
    const before = other.slice(0, index).reverse().find((item) => out.includes(item));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, id);
  });
  return out;
}

const scenes = (count: number) => tn(count, "{count} scene", "{count} scenes", { count });

/**
 * `desk` is the book as it was here, and `project` the same with the phone's
 * chapters in it already. In a chapter whose words were `clashed`, written in
 * both places, the scenes keep this book's order, since they stand beside its words.
 */
export function takeScenes(desk: Project, project: Project, phone: Project, clashed: Set<string>, base: PhoneMarks, brought: PhoneMarks, print: Print): { project: Project; news: string[] } {
  if (!base[SCENES]) return { project, news: [] };
  const fieldsOf = recorded(base);
  const placed = (book: Project) => new Map(book.chapters.flatMap((chapter) => chapter.beats.map((beat): [string, Placed] => [beat.id, { chapterId: chapter.id, beat }])));
  const mine = placed(desk);
  const theirs = placed(phone);
  const chapterIds = new Set(project.chapters.map((chapter) => chapter.id));
  const wasHere = new Set(desk.chapters.map((chapter) => chapter.id));
  const beats = new Map([...mine].map(([id, { beat }]) => [id, beat]));
  const home = new Map([...mine].map(([id, { chapterId }]) => [id, chapterId]));
  const count = { added: 0, updated: 0, both: 0, ordered: 0 };
  const seen = (mark: string, words: string) => void (brought[mark] = { text: print(words), title: "" });

  for (const [id, { chapterId, beat }] of theirs) {
    const now = { ...fieldsOf(beat), in: chapterId };
    const old = mine.get(id);
    if (!old) {
      const known = [base[sceneMark(id)]?.text, brought[sceneMark(id)]?.text].includes(print(whole(now)));
      // Deleted here, and nothing new said about it since. A chapter that has just come in brings all its scenes.
      if (!chapterIds.has(chapterId) || (known && wasHere.has(chapterId))) continue;
      beats.set(id, beat);
      home.set(id, chapterId);
      // An empty one only holds a place.
      if (wasHere.has(chapterId) && Object.keys(beatFields(beat)).length) count.added += 1;
      Object.assign(brought, marksFor(sceneMark, [{ id, fields: now }], print));
      continue;
    }
    const ours: Fields = { ...fieldsOf(old.beat), in: old.chapterId };
    let [updated, both] = [false, false];
    let next = old.beat;
    for (const field of ["text", ...DETAILS, "in"]) {
      const [value, held] = [(now as Fields)[field] ?? "", ours[field] ?? ""];
      const mark = sceneMark(id, field);
      const before = brought[mark]?.words;
      const verdict = weigh(mark, value, held, base, brought, print);
      if (field === "in") {
        if (verdict === "take" && chapterIds.has(value)) {
          home.set(id, value);
          count.ordered += 1;
        }
        continue;
      }
      if (verdict === "take") {
        // In the order they were put in there, which the comparing leaves out.
        next = withDetail(next, field, field === "cast" ? (beat.scene?.cast ?? []).join(",") : value);
        updated = true;
      }
      // Of two choices, the one here stands.
      if (verdict !== "both" || !value.trim() || ["pov", "place", "label", "status", "marks", "link"].includes(field)) continue;
      both = true;
      if (field === "cast") next = withDetail(next, field, [...new Set([...(old.beat.scene?.cast ?? []), ...(beat.scene?.cast ?? [])])].join(","));
      else {
        const said = (words: string) => t(" (from the phone: {words})", { words });
        next = withDetail(next, field, before && held.includes(said(before)) ? held.replace(said(before), () => said(value.trim())) : `${held}${said(value.trim())}`);
        brought[mark] = { ...brought[mark], words: value.trim() };
      }
    }
    seen(sceneMark(id), whole(now));
    beats.set(id, next);
    if (both) count.both += 1;
    else if (updated) count.updated += 1;
  }

  const chapters = project.chapters.map((chapter) => {
    const there = phone.chapters.find((item) => item.id === chapter.id);
    const here = desk.chapters.find((item) => item.id === chapter.id);
    const verdict = there && weigh(layoutMark(chapter.id), layoutOf(there.beats), here ? layoutOf(here.beats) : "", base, brought, print);
    const own = (list: Beat[] | undefined) => (list ?? []).map((beat) => beat.id).filter((id) => home.get(id) === chapter.id);
    const [ours, phones] = [own(here?.beats), own(there?.beats)];
    const order = (!here || verdict === "take") && !clashed.has(chapter.id) ? weave(phones, ours) : weave(ours, phones);
    if (here && order.filter((id) => ours.includes(id)).join(" ") !== ours.join(" ")) count.ordered += 1;
    const list = order.map((id) => beats.get(id)!);
    return list.length === chapter.beats.length && list.every((beat, index) => beat === chapter.beats[index]) ? chapter : { ...chapter, beats: list };
  });

  const { setups: _, ...rest } = project;
  const { setups, changed } = takeSetups(project.setups ?? [], phone.setups ?? [], new Set(chapters.flatMap((chapter) => chapter.beats.map((beat) => beat.id))), theirs, base, brought, print);
  const news: string[] = [];
  if (count.added) news.push(t("{scenes} added", { scenes: scenes(count.added) }));
  if (count.updated) news.push(t("{scenes} updated", { scenes: scenes(count.updated) }));
  if (count.both) news.push(t("{scenes} changed in both places, so both versions are kept", { scenes: scenes(count.both) }));
  if (count.ordered) news.push(t("scenes moved"));
  if (changed) news.push(t("setups updated"));
  return { project: { ...rest, chapters, ...(setups.length ? { setups } : {}) }, news };
}

function takeSetups(here: Setup[], phone: Setup[], scenesHere: Set<string>, scenesThere: Map<string, Placed>, base: PhoneMarks, brought: PhoneMarks, print: Print): { setups: Setup[]; changed: boolean } {
  let changed = false;
  // Removed on the phone, with nothing done to it here since. If its scene is gone there too, nobody chose to remove it.
  let setups = here.filter((setup) => {
    const gone = !phone.some((item) => item.id === setup.id) && scenesThere.has(setup.from) && base[setupMark(setup.id)]?.text === print(whole(setupFields(setup)));
    if (gone) changed = true;
    return !gone;
  });
  for (const setup of phone) {
    const now = setupFields(setup);
    const old = setups.find((item) => item.id === setup.id);
    if (!old) {
      const known = [base[setupMark(setup.id)]?.text, brought[setupMark(setup.id)]?.text].includes(print(whole(now)));
      if (known || !scenesHere.has(setup.from)) continue;
      setups = [...setups, setup];
      changed = true;
      Object.assign(brought, marksFor(setupMark, [{ id: setup.id, fields: now }], print));
      continue;
    }
    const ours = setupFields(old);
    let next = old;
    for (const field of ["text", "from", "to", "kind", "twist", "changes"] as const) {
      const verdict = weigh(setupMark(setup.id, field), now[field] ?? "", ours[field] ?? "", base, brought, print);
      if (verdict === "take" && !(field === "from" && !scenesHere.has(setup.from))) {
        const { [field]: _, ...others } = next;
        next = { ...others, ...(setup[field] || field === "text" ? { [field]: setup[field] ?? "" } : {}) } as Setup;
      }
      if (verdict === "both" && (field === "text" || field === "changes") && setup[field]?.trim()) next = { ...next, [field]: t("{x} (from the phone: {x2})", { x: old[field] ?? "", x2: setup[field].trim() }) };
    }
    brought[setupMark(setup.id)] = { text: print(whole(now)), title: "" };
    if (next !== old) {
      setups = setups.map((item) => (item === old ? next : item));
      changed = true;
    }
  }
  return { setups, changed };
}
