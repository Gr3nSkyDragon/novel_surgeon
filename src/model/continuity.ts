import { t, tn } from "../i18n";
import type { StoryCalendar } from "./calendar";
import { entryAppearance, LONG_GAP } from "./appearances";
import { bible, entryById } from "./bible";
import { bookText, entryMentions } from "./bibleMentions";
import { bookBeats, lastWhere } from "./corkboard";
import { isMoment, onLine, plotting, storyOrder } from "./plotting";
import { manuscriptOrder } from "./project";
import { otherEnd, relationKind, relationsOf } from "./relations";
import { sceneIds } from "./scenes";
import { earlierClues, placedSetups, setupName, type PlacedSetup } from "./setups";
import { showAmount, statClashes } from "./statTracker";
import { compareMoments, readMoment, type Moment } from "./storyTime";
import { isPast } from "./timeLabels";
import type { Beat, Project } from "./types";

/**
 * Places where the plan contradicts itself. Every check works from what the
 * writer filled in (scene details, the Timeline, the Plot Grid, relationships),
 * never from guessing at the prose, and each says why it was raised, so a
 * deliberate flashback or loose end is easy to wave through.
 */
export type StoryCheck = {
  /** Changes when what it found changes, so one that was hidden comes back if things get worse. */
  key: string;
  /** What sort of thing it is, and the ids it is about besides its chapters: how the series page tells which are between books. */
  kind: "exit" | "places" | "order" | "early" | "gone" | "open" | "line" | "vanished" | "apart" | "facts" | "twist" | "links" | "stats";
  about?: string[];
  /** Marks its key words with **two stars**, as Insights' suggestions do. */
  text: string;
  detail: string;
  chapterIds: string[];
};

type Scene = { chapterId: string; index: number; beat: Beat };

/**
 * Which book an id is from, when several are read as one. "Day 3" and "June" start
 * over in each book, so between two books only dates with a year are compared.
 */
export type SeriesReading = { bookOf: (id: string) => string; /** The calendar its book goes by. */ calendarOf: (id: string) => StoryCalendar | undefined };

export function storyChecks(project: Project, texts: Record<string, string>, series?: SeriesReading): StoryCheck[] {
  const order = manuscriptOrder(project);
  const beats = bookBeats(project);
  const names = new Map(project.chapters.map((chapter) => [chapter.id, chapter.title.trim() || t("Untitled Chapter")]));
  const chapter = (id: string) => `“${names.get(id)}”`;
  const person = (id: string) => entryById(project, id)?.name.trim() || t("Unnamed");
  const byChapter = new Map<string, Scene[]>();
  for (const scene of beats) byChapter.set(scene.chapterId, [...(byChapter.get(scene.chapterId) ?? []), scene]);
  /** Scenes in the order they happen, as the Timeline has the chapters. */
  const happening = storyOrder(project).flatMap((id) => byChapter.get(id) ?? []);
  return [
    ...backFromLeaving(project, happening, person, chapter),
    ...twoPlaces(project, happening, person, chapter, series),
    ...backwards(project, byChapter, chapter, series),
    ...setupChecks(placedSetups(project), chapter),
    ...unearnedTwists(placedSetups(project), beats, chapter),
    ...andThen(beats, chapter),
    ...droppedLines(project, order, texts, chapter),
    ...vanished(project, order, texts, beats, chapter),
    ...neverMeet(project, beats, person),
    ...statChecks(project, texts, person, chapter),
  ];
}

/** Game stats whose numbers no longer agree with each other or with the page. */
function statChecks(project: Project, texts: Record<string, string>, person: (id: string) => string, chapter: (id: string) => string): StoryCheck[] {
  return statClashes(project, texts).map((clash): StoryCheck => {
    if (clash.kind === "formula") {
      return { kind: "stats", key: `story-stat-formula-${clash.statId}-${clash.error}`, text: t("The formula for **{name}** can’t be worked out.", { name: clash.name }), detail: clash.error, chapterIds: [] };
    }
    const about = [clash.entryId];
    if (clash.kind === "short") {
      return {
        kind: "stats",
        about,
        key: `story-stat-short-${clash.entryId}-${clash.name}-${clash.has}`,
        text: t("**{person}** uses more **{name}** in {x} than they have.", { person: person(clash.entryId), name: clash.name, x: clash.chapterId ? chapter(clash.chapterId) : t("the start") }),
        detail: t("It would leave {showAmount}.", { showAmount: showAmount(clash.has) }),
        chapterIds: clash.chapterId ? [clash.chapterId] : [],
      };
    }
    return {
      kind: "stats",
      about,
      key: `story-stat-${clash.entryId}-${clash.chapterId}-${clash.name}-${clash.says}-${clash.has}`,
      text: t("**{person}**’s {name} is **{showAmount}** in a system box in {chapter}, but their stats make it **{showAmount2}**.", { person: person(clash.entryId), name: clash.name, showAmount: showAmount(clash.says), chapter: chapter(clash.chapterId), showAmount2: showAmount(clash.has) }),
      detail: t("Change the box, or their stats in the Story Bible."),
      chapterIds: [clash.chapterId],
    };
  });
}

const uniq = (ids: string[]) => [...new Set(ids)];
const list = (items: string[]) => (items.length > 3 ? t("{items} and {items2} more", { items: items.slice(0, 3).join(", "), items2: items.length - 3 }) : items.join(", "));
const people = (beat: Beat) => uniq([beat.scene?.pov, ...(beat.scene?.cast ?? [])].filter((id): id is string => !!id));

function backFromLeaving(project: Project, happening: Scene[], person: (id: string) => string, chapter: (id: string) => string): StoryCheck[] {
  const left = new Map<string, { scene: Scene; after: Scene[] }>();
  const { labels } = plotting(project);
  for (const scene of happening) {
    // Seen again in a flashback or a dream, they haven't come back.
    if (isPast(scene.beat.scene?.label ?? labels?.[scene.chapterId])) continue;
    for (const id of people(scene.beat)) left.get(id)?.after.push(scene);
    for (const id of scene.beat.scene?.leaves ?? []) if (!left.has(id)) left.set(id, { scene, after: [] });
  }
  return [...left].flatMap(([id, { scene, after }]) => {
    if (!after.length) return [];
    const chapters = uniq(after.map((item) => item.chapterId));
    return [
      {
        kind: "exit",
        about: [id],
        key: `story-exit-${id}-${after.length}`,
        text: t("**{person}** leaves the story in {chapter} but is in {tn} after that.", { person: person(id), chapter: chapter(scene.chapterId), tn: tn(after.length, "a scene", "{after} scenes", { after: after.length }) }),
        detail: t("In {list}. If one is a flashback, label it as one on the Timeline.", { list: list(chapters.map(chapter)) }),
        chapterIds: uniq([scene.chapterId, ...chapters]),
      },
    ];
  });
}

/** The same person in two places at one moment. A part of the day is only a clash between chapters: an evening has room for two places. */
function twoPlaces(project: Project, happening: Scene[], person: (id: string) => string, chapter: (id: string) => string, series?: SeriesReading): StoryCheck[] {
  const calendarOf = series?.calendarOf ?? (() => project.calendar);
  const found: StoryCheck[] = [];
  const seen = new Map<string, { scene: Scene; moment: Moment }[]>();
  for (const scene of happening) {
    const { when, place } = scene.beat.scene ?? {};
    const moment = readMoment(when, calendarOf(scene.beat.id));
    if (!place || !entryById(project, place) || !moment?.dated || moment.time === undefined) continue;
    const key = when!.trim().toLowerCase().replace(/[^\p{L}\p{N}:]+/gu, " ");
    const others = seen.get(key) ?? [];
    for (const other of others) {
      if (other.scene.beat.scene!.place === place || (!moment.exact && other.scene.chapterId === scene.chapterId)) continue;
      if (moment.year === undefined && series && series.bookOf(other.scene.beat.id) !== series.bookOf(scene.beat.id)) continue;
      const both = people(scene.beat).filter((id) => entryById(project, id) && people(other.scene.beat).includes(id));
      if (!both.length) continue;
      found.push({
        kind: "places",
        key: `story-places-${other.scene.beat.id}-${scene.beat.id}`,
        text: tn(both.length, "**{list}** is in two places at once: {person} and {person2}.", "**{list}** are in two places at once: {person} and {person2}.", { list: list(both.map(person)), person: person(other.scene.beat.scene!.place!), person2: person(place) }),
        detail: t("Both scenes are set at “{when}”, in {map}.", { when: when!.trim(), map: uniq([other.scene.chapterId, scene.chapterId]).map(chapter).join(" and ") }),
        chapterIds: uniq([other.scene.chapterId, scene.chapterId]),
      });
    }
    seen.set(key, [...others, { scene, moment }]);
  }
  return found;
}

/** Story order says one thing comes after another, and their dates say the reverse. */
function backwards(project: Project, byChapter: Map<string, Scene[]>, chapter: (id: string) => string, series?: SeriesReading): StoryCheck[] {
  const calendarOf = series?.calendarOf ?? (() => project.calendar);
  const { when, events } = plotting(project);
  const stops = storyOrder(project).flatMap((id): { id: string; name: string; when: string; chapterId?: string }[] => {
    const event = events.find((item) => item.id === id);
    if (event) return event.when ? [{ id, name: `“${event.title.trim() || t("Untitled Event")}”`, when: event.when }] : [];
    const scenes = (byChapter.get(id) ?? []).flatMap((scene) => (scene.beat.scene?.when && !scene.beat.scene.label ? [{ id: scene.beat.id, name: chapter(id), when: scene.beat.scene.when, chapterId: id }] : []));
    // A scene with a label of its own, such as a flashback, is meant to be out of its chapter's time.
    // The chapter's own date stands in for scenes that have none.
    return scenes.some((scene) => readMoment(scene.when, calendarOf(scene.id))) ? scenes : when[id] ? [{ id, name: chapter(id), when: when[id], chapterId: id }] : [];
  });
  const found: StoryCheck[] = [];
  let last: { stop: (typeof stops)[number]; moment: Moment } | null = null;
  for (const stop of stops) {
    const moment = readMoment(stop.when, calendarOf(stop.id));
    if (!moment) continue;
    const apart = !!last && !!series && series.bookOf(last.stop.id) !== series.bookOf(stop.id);
    if (last && !(apart && (moment.year === undefined || last.moment.year === undefined)) && compareMoments(moment, last.moment) < 0) {
      const inside = stop.chapterId && stop.chapterId === last.stop.chapterId;
      found.push({
        kind: "order",
        about: [last.stop.id, stop.id],
        key: `story-order-${last.stop.id}-${stop.id}`,
        text: inside
          ? t("Time runs backwards inside **{name}**: “{when}”, then “{when2}”.", { name: stop.name, when: last.stop.when.trim(), when2: stop.when.trim() })
          : t("**{name}** (“{when}”) comes after {name2} (“{when2}”) on the Timeline.", { name: stop.name, when: stop.when.trim(), name2: last.stop.name, when2: last.stop.when.trim() }),
        detail: inside ? t("If one is a flashback, label its scene as one on the Timeline.") : t("One of the dates, or the order on the Timeline, may need changing."),
        chapterIds: uniq([last.stop.chapterId, stop.chapterId].filter((id): id is string => !!id)),
      });
    }
    last = { stop, moment };
  }
  return found;
}

/** Setups with no payoff are normal in a book still being written, so they are one line together, not one each. */
function setupChecks(setups: PlacedSetup[], chapter: (id: string) => string): StoryCheck[] {
  const name = ({ setup }: PlacedSetup) => `“${setupName(setup)}”`;
  const open = setups.filter((item) => item.state === "open");
  return [
    ...setups.flatMap((item): StoryCheck[] =>
      item.state === "early"
        ? [{ kind: "early", about: [item.setup.from, item.to?.beat.id ?? item.setup.to ?? ""].filter(Boolean), key: `story-early-${item.setup.id}`, text: t("**{name}** is paid off before it is set up.", { name: name(item) }), detail: t("Set up in {chapter}, paid off in {chapter2}.", { chapter: chapter(item.from.chapterId), chapter2: chapter(item.to!.chapterId) }), chapterIds: uniq([item.from.chapterId, item.to!.chapterId]) }]
        : item.state === "gone"
          ? [{ kind: "gone", about: [item.setup.from, item.to?.beat.id ?? item.setup.to ?? ""].filter(Boolean), key: `story-gone-${item.setup.id}`, text: t("**{name}** was paid off in a scene that is no longer in the book.", { name: name(item) }), detail: t("Set up in {chapter}.", { chapter: chapter(item.from.chapterId) }), chapterIds: [item.from.chapterId] }]
          : [],
    ),
    ...(open.length
      ? [
          {
            kind: "open" as const,
            key: `story-open-${open.length}`,
            text: tn(open.length, "**{name}** is set up but not paid off yet.", "**{open} setups** are not paid off yet.", { name: name(open[0]), open: open.length }),
            detail: open.length === 1 ? t("Set up in {chapter}.", { chapter: chapter(open[0].from.chapterId) }) : `${list(open.map(name))}.`,
            chapterIds: uniq(open.map((item) => item.from.chapterId)).slice(0, 3),
          },
        ]
      : []),
  ];
}

/** A twist nobody could have seen coming: no clue is linked to it, or none comes before it. */
function unearnedTwists(setups: PlacedSetup[], beats: Scene[], chapter: (id: string) => string): StoryCheck[] {
  const order = new Map(beats.map((scene, index) => [scene.beat.id, index]));
  return setups.flatMap((item) => {
    if (item.setup.kind !== "twist" || item.state === "gone" || item.state === "elsewhere" || earlierClues(setups, item, order).length) return [];
    const linked = setups.some(({ setup }) => setup.kind === "clue" && setup.twist === item.setup.id);
    const at = (item.to ?? item.from).chapterId;
    return [
      {
        kind: "twist" as const,
        about: [item.from.beat.id, (item.to ?? item.from).beat.id],
        key: `story-twist-${item.setup.id}`,
        text: t("The twist **“{setupName}”** has no clue before it.", { setupName: setupName(item.setup) }),
        detail: linked ? t("It comes out in {chapter}, and its clues are no earlier.", { chapter: chapter(at) }) : t("It comes out in {chapter}. Link one by choosing the twist as a clue’s payoff.", { chapter: chapter(at) }),
        chapterIds: [at],
      },
    ];
  });
}

/** How many scenes in a row may follow on from each other with nothing causing them. */
const AND_THEN = 3;

/** Scenes that only come after one another, by the writer's own account of how each follows the last. */
function andThen(beats: Scene[], chapter: (id: string) => string): StoryCheck[] {
  const found: StoryCheck[] = [];
  let run: Scene[] = [];
  const close = () => {
    if (run.length >= AND_THEN) {
      const chapters = uniq(run.map((scene) => scene.chapterId));
      found.push({
        kind: "links",
        about: [run[0].beat.id],
        key: `story-then-${run[0].beat.id}-${run.length}`,
        text: t("**{run} scenes in a row** follow with “And then”.", { run: run.length }),
        detail: t("In {list}. A “But” or a “So” would make one cause the next.", { list: list(chapters.map(chapter)) }),
        chapterIds: chapters.slice(0, 3),
      });
    }
    run = [];
  };
  for (const scene of beats) {
    if (scene.beat.scene?.link === "then") run.push(scene);
    else close();
  }
  close();
  return found;
}

const written = (texts: Record<string, string>, id: string) => !!texts[id]?.trim();

/** A plotline that stops well before the book does. Chapters nobody has written or planned yet don't count as silence. */
function droppedLines(project: Project, order: string[], texts: Record<string, string>, chapter: (id: string) => string): StoryCheck[] {
  const grid = plotting(project);
  const end = lastWhere(order, (id) => written(texts, id) || grid.lines.some((line) => onLine(grid, id, line.id)));
  return grid.lines.flatMap((line) => {
    const last = lastWhere(order, (id) => onLine(grid, id, line.id));
    const silent = end - last;
    if (last < 0 || silent < Math.max(LONG_GAP, Math.ceil((end + 1) / 4))) return [];
    // A last stop marked as a key moment is where the writer means it to end.
    if (isMoment(grid, order[last], line.id)) return [];
    return [
      {
        kind: "line" as const,
        about: [line.id],
        key: `story-line-${line.id}-${order[last]}`,
        text: t("The plotline **{name}** drops off after {chapter} and doesn’t come back.", { name: line.name.trim() || t("Untitled"), chapter: chapter(order[last]) }),
        detail: t("{silent} chapters follow without it. If it ends there, mark that stop as a key moment on Plotlines.", { silent }),
        chapterIds: [order[last]],
      },
    ];
  });
}

/** A main character who is simply not there for the last stretch of the book, with no scene that sees them off. */
function vanished(project: Project, order: string[], texts: Record<string, string>, beats: Scene[], chapter: (id: string) => string): StoryCheck[] {
  const main = bible(project).entries.filter((entry) => entry.kind === "character" && entry.tier === "main" && entry.name.trim());
  if (!main.length) return [];
  const end = lastWhere(order, (id) => written(texts, id));
  const book = bookText(project, texts);
  const told = order.slice(0, end + 1);
  return main.flatMap((entry) => {
    // Whoever says "I" is there without being named.
    if (/\bnarrator\b/i.test(entry.role ?? "") || beats.some(({ beat }) => beat.scene?.leaves?.includes(entry.id))) return [];
    const { chapters, since } = entryAppearance(project, told, entry, entryMentions(book, entry));
    if (chapters < 2 || since < Math.max(LONG_GAP + 1, Math.ceil(told.length / 4))) return [];
    const last = told[told.length - 1 - since];
    return [
      {
        kind: "vanished" as const,
        about: [entry.id],
        key: `story-vanish-${entry.id}-${last}`,
        text: t("**{name}** is a main character but isn’t seen or named after {chapter}.", { name: entry.name.trim(), chapter: chapter(last) }),
        detail: t("{since} chapters follow. If they are gone for good, say so in that scene’s details.", { since }),
        chapterIds: [last],
      },
    ];
  });
}

/** Two people said to be allies, enemies or in love who never share a scene, once there are scenes enough to tell. */
function neverMeet(project: Project, beats: Scene[], person: (id: string) => string): StoryCheck[] {
  const cast = beats.map(({ beat }) => new Set(sceneIds(beat.scene)));
  const scenes = (id: string) => cast.filter((ids) => ids.has(id)).length;
  return relationsOf(project).flatMap((relation) => {
    if (["family", "knows", "parent", "member"].includes(relation.kind)) return [];
    const [a, b] = [relation.from, otherEnd(relation, relation.from)];
    if (scenes(a) < 3 || scenes(b) < 3 || cast.some((ids) => ids.has(a) && ids.has(b))) return [];
    return [
      {
        kind: "apart" as const,
        about: [a, b],
        key: `story-apart-${relation.id}`,
        text: t("**{person}** and **{person2}** never share a scene.", { person: person(a), person2: person(b) }),
        detail: t("The Story Bible has them as {label}. {person} is in {scenes} scenes, {person2} in {scenes2}.", { label: relationKind(relation.kind).label.toLowerCase(), person: person(a), scenes: scenes(a), person2: person(b), scenes2: scenes(b) }),
        chapterIds: [],
      },
    ];
  });
}
