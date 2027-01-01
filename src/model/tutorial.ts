import { bible, entryById } from "./bible";
import { storyChecks } from "./continuity";
import { lineStops, plotting } from "./plotting";
import { PRACTICE } from "./practiceDraft";
import { cutOrder, manuscriptOrder } from "./project";
import { ANSWERS, SCRIPT, type Lines } from "./tutorialScript";
import type { Project } from "./types";
import { cachedWordCount } from "./wordcache";

/**
 * Fleming's tutorial: what comes after what, what to light up, and how the app
 * knows a thing was done. It looks at the book itself, so any way of doing it
 * counts. The words are in tutorialScript.
 *
 * There are two parts, each in a book of its own. Create starts empty, and the
 * reader keeps it. Polish has a practice draft with mistakes in it, or the
 * reader's own writing.
 */

export type Part = "create" | "polish";
export type SceneId = keyof typeof SCRIPT;
/** How a part begins. */
export type Start = "plan" | "write" | "practice" | "own";
export const partOf = (start: Start): Part => (start === "plan" || start === "write" ? "create" : "polish");

/** What the book was like when a scene began. */
export type Marks = { order: string; chapters: number; words: number; beats: string[]; shown: number; filled: number; people: { id: string; name: string }[]; look: string };

/** A page as it was, and as it was spoiled. After is empty when the reader changed it themselves. */
export type Spoiled = { id: string; before: string; after: string };

export type Run = {
  status: "going" | "left" | "done";
  start: Start;
  /** When its book was made, which goes with it when it is renamed, and its place in the library. */
  made: number;
  book?: string;
  scene: SceneId;
  before?: Marks;
  /** The character the reader named. */
  person?: string;
  /** Which half of the edit came first. */
  proseFirst?: boolean;
  spoiled?: Spoiled;
};
export type Tutorial = { /** Offered once, to someone with nothing here yet. */ offered: boolean; runs: Partial<Record<Part, Run>>; /** Lessons finished, from More to try. */ learned?: string[]; /** The practice draft that lessons open from the projects page. */ draft?: string };
export const NEW_TUTORIAL: Tutorial = { offered: false, runs: {} };

export const FIRST: Record<Start, SceneId> = { plan: "planOutline", write: "writeLine", practice: "which", own: "ownImport" };

/** What the window shows, besides the book. */
export type Here = {
  view: string;
  minimal: boolean;
  /** The open tab of Insights. */
  tab: string;
  /** Words highlighted on the page. */
  marked: string[];
  covered: boolean;
  /** Seen in this scene: snapshots listed, a list with nothing to fill in, the export menu, a page turned, Scribe. */
  snapshots: number;
  nothingFound: boolean;
  formats: boolean;
  turned: boolean;
  scribe: boolean;
  /** The chapter that is open. */
  chapter: string | null;
};
export type Now = { project: Project; texts: Record<string, string>; marks: Marks; run: Run; here: Here };

/** Something to light up: where it is, and what "Show me" does with it when that isn't a click. */
export type Light = {
  at: string;
  /** Only one whose words begin with this. */
  says?: string;
  /** Types over what is there. */
  type?: string;
  choose?: string;
  /** Clicks this inside it instead. */
  press?: string;
  /** Only the reader can do this: "Show me" stops here. */
  theirs?: true;
};

/** What a scene does to the window as it begins. */
export type Opening = { chapter?: string; entry?: string; spoil?: string; /** Takes the last highlight off the page. */ unmark?: true };
export type Answer = { label: string; to?: SceneId; run?: Partial<Run>; does?: "unrename" | "join" | "stop" | "keepWriting" | "toPolish" | "ownWriting" | "finish" };

type Step = {
  /** Deepest first: the first one on the screen is lit. */
  lights?: (now: Now) => Light[];
  done?: (now: Now) => boolean;
  /** Changes made by typing are left to settle first. */
  typed?: true;
  /** Try it alone first: no light for a while. */
  unlit?: true;
  /** "Show me" can't do it by clicking. */
  shows?: "cutWords";
  opens?: (now: Now) => Opening;
  answers?: (now: Pick<Now, "run">) => Answer[];
  next: (now: Now) => SceneId;
  /** Where Skip goes, when not to `next`. */
  skip?: (now: Now) => SceneId;
};

/* ---------- Reading the book ---------- */

/** Not what the app calls a new plotline. */
const isOwnName = (name: string) => !!name.trim() && !/^new plotline$/i.test(name.trim());
const filledBeats = (project: Project) => project.chapters.flatMap((chapter) => chapter.beats).filter((beat) => beat.text.trim());
const written = (texts: Record<string, string>, id: string) => cachedWordCount(texts[id] ?? "");
const inBook = (project: Project) => manuscriptOrder(project);
const beatsOf = (project: Project, id: string) => project.chapters.find((chapter) => chapter.id === id)?.beats ?? [];

export function marksOf(project: Project, texts: Record<string, string>): Marks {
  const { entries } = bible(project);
  const beats = project.chapters.flatMap((chapter) => chapter.beats);
  return {
    order: inBook(project).join(" "),
    chapters: inBook(project).length,
    words: inBook(project).reduce((sum, id) => sum + written(texts, id), 0),
    beats: filledBeats(project).map((beat) => beat.text),
    shown: beats.filter((beat) => beat.show).length,
    filled: entries.length + beats.filter((beat) => beat.scene).length,
    people: entries.filter((entry) => entry.kind === "character" && entry.name.trim()).map(({ id, name }) => ({ id, name: name.trim() })),
    look: JSON.stringify(project.theme.page ?? {}),
  };
}

/** Whether the page stops at the end of a sentence, however short. */
export const endsSentence = (prose: string): boolean => /[.!?…][\p{P}\s]*$/u.test(prose);
/** Words that count as a sentence without its full stop. */
const PLENTY = 8;

/** Capitalized words that open a sentence so often that they are no one's name. */
const NOT_NAMES = new Set("I A An And As At But By Do For From He Her His How If In Is It Its My No Not Now Of On Once One Or Our She So Some That The Their Then There They This To We What When Where Who Why With You Your".split(" "));
/** Whether someone seems to be named twice. Writing plenty is enough too: not every name looks like one. */
export function namesSomeone(prose: string): boolean {
  if (cachedWordCount(prose) >= 60) return true;
  const seen = new Set<string>();
  for (const [word] of prose.matchAll(/\p{Lu}[\p{L}’'-]+/gu)) {
    const name = word.replace(/[’']s$/, "");
    if (NOT_NAMES.has(name)) continue;
    if (seen.has(name)) return true;
    seen.add(name);
  }
  return false;
}

const added = ({ run, marks }: Now) => run.before && { words: marks.words - run.before.words, chapters: marks.chapters - run.before.chapters, beats: marks.beats.filter((text) => !run.before!.beats.includes(text)).length, shown: marks.shown - run.before.shown, filled: marks.filled - run.before.filled };
/** The chapter whose beat was written last, or else the first with one. */
const beatChapter = ({ project }: Now) => {
  const holds = (test: (beat: { text: string; show?: boolean }) => boolean) => inBook(project).find((id) => beatsOf(project, id).some(test));
  return holds((beat) => !!beat.show) ?? holds((beat) => !!beat.text.trim()) ?? inBook(project)[0];
};
/** The first chapter with nothing on its page. */
const emptyChapter = ({ project, texts }: Now) => inBook(project).find((id) => !written(texts, id)) ?? inBook(project).at(-1)!;
/** The chapter to show off: the open one if it has words, or else the first that does. */
const fullChapter = ({ project, texts, here }: Now) => (here.chapter && inBook(project).includes(here.chapter) && written(texts, here.chapter) ? here.chapter : (inBook(project).find((id) => written(texts, id)) ?? inBook(project)[0]));
const nameBefore = ({ run }: Now) => run.before?.people.find(({ id }) => id === run.person)?.name;
const nameNow = ({ project, run }: Now) => (run.person && entryById(project, run.person)?.name.trim()) || "";
const mentions = (texts: Record<string, string>, name: string) => (name ? Object.values(texts).reduce((sum, text) => sum + text.split(name).length - 1, 0) : 0);
const counted = (texts: Record<string, string>, word: string) => Object.values(texts).reduce((sum, text) => sum + (text.match(new RegExp(`\\b${word}\\b`, "gi"))?.length ?? 0), 0);
const contradicts = ({ project, texts }: Now, kind: "places" | "line") => storyChecks(project, texts).some((check) => check.kind === kind);
const bare = (prose: string | undefined) => (prose ?? "").replace(/\s+/g, " ").trim();
/** Whether the spoiled page has its own words again, however they got there. */
export const isBack = ({ spoiled }: Run, texts: Record<string, string>): boolean => !!spoiled && bare(texts[spoiled.id]) === bare(spoiled.before);
/** Whether a page is still just as it was spoiled. */
export const isSpoiled = ({ spoiled }: Run, texts: Record<string, string>): boolean => !!spoiled?.after && bare(texts[spoiled.id]) === bare(spoiled.after);

/* ---------- Where things are on the screen ---------- */

const nav = (view: string): Light => ({ at: `[data-nav="${view}"]` });
/** The pages folded under the Idea Garden. */
const garden = (view: string): Light[] => [nav(view), nav("garden")];
const tools: Light = { at: '[data-tour="tools"]' };
/** Out of minimal mode and on to a view, if it isn't open. */
const inView = (now: Now, view: string, lights: Light[], way: Light[] = [nav(view)]): Light[] => (now.here.view === view ? lights : [...way]);
const page = (id: string): Light => ({ at: `#chapter-${id} .ProseMirror`, theirs: true });
/** Index cards and tag groups draw the Outline another way: back to the plain one. */
const plainOutline: Light[] = [{ at: '[data-tour="by-tags"].on' }, { at: '[data-tour="cards"].on' }];
const outline = (now: Now, lights: Light[]) => inView(now, "outline", [...lights, ...plainOutline]);
const card = (id: string) => `[data-outline-chapter="${id}"]`;
const revisions = (item: string): Light[] => [{ at: `[data-tour="revisions-${item}"]` }, { at: '[data-tour="menu-revisions"]' }, tools];
const saveSnapshot: Light[] = [{ at: ".snapshot-new .primary:not(:disabled)" }, ...revisions("snapshots")];
const restoreSnapshot: Light[] = [{ at: '.snapshots-dialog [data-tour="restore"]:not(:disabled)' }, { at: '.snapshots-dialog ul[aria-label="Snapshots"] .snapshot-pick' }, ...revisions("snapshots")];
const settings = (...sections: string[]): Light[] => [...sections.map((section) => ({ at: `[data-tour="settings-${section}"]:not(.on)` })), { at: '.topbar [aria-label="Settings"]' }];
/** Names the app isn't sure of start unticked: someone has to be ticked before it is worth filling in. */
const fillIn: Light[] = [{ at: '.rename-dialog details:has([aria-label="All characters"]):not(:has(.autofill-row input:checked)) .autofill-row', press: "input" }, { at: '.rename-dialog [data-tour="fill-in"]:not(:disabled)' }, { at: ".autofill-row:has(input:not(:checked))", press: "input" }, { at: ".rename-dialog summary:has(input:not(:checked))", press: "input" }, { at: ".bible-autofill" }];
const leaveMinimal: Light = { at: ".minimal-exit" };

const beatStep = (chapter: (now: Now) => string, next: SceneId): Step => ({
  typed: true,
  lights: (now) => {
    const id = chapter(now);
    return outline(now, [{ at: `${card(id)} .beat-row input.card-text`, theirs: true }, { at: `${card(id)} [data-tour="add-beat"]` }]);
  },
  done: (now) => (added(now)?.beats ?? 0) > 0,
  next: () => next,
});
const showStep = (next: SceneId): Step => ({
  lights: (now) => outline(now, [{ at: `${card(beatChapter(now))} .beat-show input:not(:checked)` }]),
  done: (now) => (added(now)?.shown ?? 0) > 0,
  next: () => next,
});
const minimalStep = (next: SceneId, chapter: (now: Now) => string): Step => ({
  opens: (now) => ({ chapter: chapter(now) }),
  lights: () => [{ at: '.topbar [aria-label="Minimal mode"]' }],
  done: ({ here }) => here.minimal,
  next: () => next,
});
const backStep = (next: SceneId): Step => ({ lights: () => [leaveMinimal], done: ({ here }) => !here.minimal, next: () => next });
const writeStep = (next: SceneId, chapter: (now: Now) => string, enough: (now: Now) => boolean = () => true): Step => ({
  typed: true,
  lights: (now) => inView(now, "manuscript", [page(chapter(now))]),
  done: (now) => {
    const more = added(now)?.words ?? 0;
    return more > 0 && (more >= PLENTY || endsSentence(now.texts[now.here.chapter ?? chapter(now)] ?? "")) && enough(now);
  },
  next: () => next,
});
const named = (now: Now) => namesSomeone(inBook(now.project).map((id) => now.texts[id] ?? "").join("\n\n"));
const splitLights = (id?: string): Light[] => [
  { at: ".split-dialog .primary:not(:disabled)" },
  { at: '[data-tour="split-scenes"]' },
  { at: ".split-dialog .split-here:not(.on)" },
  { at: '[data-tour="chapter-split"]' },
  { at: id ? `[data-chapter-row="${id}"]` : ".chapter-link.active[data-chapter-row]", press: ".chapter-more" },
];
/** Plot and prose, whichever the reader chose first, and then the other. */
const otherHalf = (half: "plot" | "prose") => ({ run }: Now): SceneId => {
  if (half === "plot") return run.proseFirst ? "split" : "overused";
  return run.proseFirst ? "clash" : "split";
};

const endOf = ({ start }: Run): SceneId => (start === "own" ? "ownEnd" : "polishEnd");

export const STEPS: Record<SceneId, Step> = {
  planOutline: { lights: () => [nav("outline")], done: ({ here }) => here.view === "outline", next: () => "planStructure" },
  planStructure: {
    lights: (now) => outline(now, [{ at: ".outline-dialog .primary:not(:disabled)" }, { at: '.outline-dialog [aria-label="Start from a story structure"]', choose: "three-act" }, { at: '[data-tour="from-outline"]' }]),
    done: (now) => (added(now)?.chapters ?? 0) >= 2,
    next: () => "planBeat",
  },
  planBeat: beatStep(({ project }) => inBook(project)[0], "planShow"),
  planShow: showStep("planMinimal"),
  planMinimal: minimalStep("planWrite", beatChapter),
  planWrite: writeStep("planBack", beatChapter, named),
  planBack: backStep("fill"),

  writeLine: { ...writeStep("writeMinimal", ({ project }) => inBook(project)[0]), opens: ({ project }) => ({ chapter: inBook(project)[0] }) },
  writeMinimal: minimalStep("writeMore", fullChapter),
  writeMore: writeStep("writeBack", fullChapter, named),
  writeBack: backStep("writeChapters"),
  writeChapters: {
    // Time to name them, for whoever wants to.
    typed: true,
    lights: () => [{ at: '.sidebar [aria-label="New chapter"]' }],
    done: (now) => (added(now)?.chapters ?? 0) >= 2,
    next: () => "writeOutline",
  },
  writeOutline: { lights: () => [nav("outline")], done: ({ here }) => here.view === "outline", next: () => "writeWhich" },
  writeWhich: {
    answers: () => [
      { label: ANSWERS.beats, to: "beatsBeat" },
      { label: ANSWERS.words, to: "wordsWrite" },
    ],
    next: () => "fill",
  },
  beatsBeat: beatStep(emptyChapter, "beatsShow"),
  beatsShow: showStep("beatsWrite"),
  beatsWrite: { ...writeStep("fill", beatChapter), opens: (now) => ({ chapter: beatChapter(now) }) },
  wordsWrite: { ...writeStep("wordsBeat", ({ project, here }) => here.chapter ?? inBook(project)[0]), opens: (now) => ({ chapter: emptyChapter(now) }) },
  wordsBeat: beatStep(fullChapter, "fill"),

  fill: {
    lights: (now) => inView(now, "bible", fillIn),
    done: (now) => (added(now)?.filled ?? 0) > 0 || now.here.nothingFound,
    next: ({ marks }) => (marks.people.length ? "sheetAsk" : "fillByHand"),
    skip: ({ marks }) => (marks.people.length ? "drag" : "fillByHand"),
  },
  fillByHand: {
    typed: true,
    lights: (now) => inView(now, "bible", [{ at: '.bible-entry-name[data-entry-name]', theirs: true }, { at: '[data-tour="add-character"] + .bible-add-menu button' }, { at: '[data-tour="add-character"]' }, { at: '[data-tab="characters"]' }, { at: '[data-tab-group="Characters"]' }]),
    done: ({ marks }) => marks.people.length > 0,
    next: () => "sheetAsk",
    skip: () => "drag",
  },
  sheetAsk: {
    answers: () => [
      { label: ANSWERS.sheetYes, to: "sheet" },
      { label: ANSWERS.notNow, to: "rename" },
    ],
    next: () => "rename",
  },
  sheet: { opens: ({ run }) => ({ entry: run.person }), answers: () => [{ label: ANSWERS.sheetDone, to: "rename" }], next: () => "rename" },
  rename: {
    typed: true,
    opens: ({ run }) => ({ entry: run.person }),
    lights: (now) => inView(now, "bible", [{ at: '.rename-dialog [data-tour="rename-go"]:not(:disabled)' }, { at: '.rename-dialog [data-tour="new-name"]', theirs: true }, { at: '[data-tour="rename-everywhere"]' }, { at: '.bible-entry [aria-label="More"]' }]),
    done: (now) => {
      const old = nameBefore(now);
      return !!old && !!nameNow(now) && nameNow(now) !== old && !mentions(now.texts, old);
    },
    next: () => "renamed",
    skip: () => "drag",
  },
  renamed: {
    opens: (now) => ({ chapter: inBook(now.project).find((id) => (now.texts[id] ?? "").includes(nameNow(now))) }),
    answers: () => [
      { label: ANSWERS.putBack, to: "drag", does: "unrename" },
      { label: ANSWERS.keepName, to: "drag" },
    ],
    next: () => "drag",
  },
  drag: {
    lights: (now) => outline(now, [{ at: ".chapter-card", press: '[data-tour="move-down"]' }]),
    done: ({ run, marks }) => !!run.before && marks.order !== run.before.order,
    next: () => "dragSide",
  },
  dragSide: {
    lights: () => [{ at: ".sidebar [data-chapter-row]", theirs: true }, { at: '.sidebar [aria-label="Show the sidebar"]' }],
    done: ({ run, marks }) => !!run.before && marks.order !== run.before.order,
    next: () => "line",
  },
  line: {
    typed: true,
    lights: (now) => inView(now, "plotlines", [{ at: ".plot-empty .primary" }, { at: "[data-plotline-name]", theirs: true }, { at: '[data-tour="add-plotline"]' }], garden("plotlines")),
    done: ({ project }) => plotting(project).lines.some((line) => isOwnName(line.name)),
    next: () => "stops",
    skip: () => "snapshot",
  },
  stops: {
    lights: (now) => inView(now, "plotlines", [{ at: ".subway-spot" }], garden("plotlines")),
    done: ({ project }) => plotting(project).lines.some((line) => lineStops(project, line.id).length >= 2),
    next: () => "snapshot",
  },
  snapshot: {
    opens: (now) => ({ chapter: fullChapter(now) }),
    lights: () => saveSnapshot,
    done: ({ here }) => here.snapshots > 0,
    next: () => "scribe",
  },
  scribe: { lights: () => [{ at: '[data-tour="scribe"]' }, tools], done: ({ here }) => here.scribe, next: () => "createEnd" },
  createEnd: {
    answers: () => [
      { label: ANSWERS.stop, does: "stop" },
      { label: ANSWERS.toPolish, does: "toPolish" },
    ],
    next: () => "createEnd",
  },

  which: {
    answers: () => [
      { label: ANSWERS.plot, to: "clash", run: { proseFirst: false } },
      { label: ANSWERS.prose, to: "overused", run: { proseFirst: true } },
    ],
    next: () => "clash",
  },
  clash: {
    lights: (now) => inView(now, "analysis", [{ at: '[data-tab="continuity"]' }, { at: '[data-tab-group="Story"]' }]),
    done: ({ here }) => here.view === "analysis" && here.tab === "continuity",
    next: () => "clashFix",
  },
  clashFix: {
    typed: true,
    lights: (now) => outline(now, [{ at: `${card(PRACTICE.misdated)} [data-tour="when"]`, type: PRACTICE.when }, { at: `${card(PRACTICE.misdated)} [data-tour="details"]` }]),
    done: (now) => !contradicts(now, "places"),
    next: () => "thread",
  },
  thread: {
    lights: (now) => inView(now, "plotlines", [{ at: `[data-stop="${PRACTICE.lostLine}|${PRACTICE.foundIn}"]` }, { at: '[data-tour="subway-map"]:not(.on)' }], garden("plotlines")),
    done: (now) => !contradicts(now, "line"),
    next: otherHalf("plot"),
  },
  overused: {
    lights: (now) => (now.here.view === "analysis" ? [{ at: `.show-button[title*="${PRACTICE.word}"]` }, { at: '[data-tab-group="Overview"]' }] : [nav("analysis")]),
    done: ({ here }) => here.view === "manuscript" && here.marked.includes(PRACTICE.word),
    next: () => "overusedCut",
    skip: () => "opening",
  },
  overusedCut: {
    typed: true,
    shows: "cutWords",
    opens: () => ({ chapter: PRACTICE.wordy }),
    lights: (now) => inView(now, "manuscript", [{ at: `#chapter-${PRACTICE.wordy} .spotlight-mark`, theirs: true }, { at: `#chapter-${PRACTICE.wordy} .ProseMirror`, theirs: true }]),
    done: ({ texts }) => counted(texts, PRACTICE.word) <= 3,
    next: () => "opening",
  },
  opening: {
    opens: () => ({ chapter: PRACTICE.opening, unmark: true }),
    lights: () => [{ at: '[data-tour="put-on-page"]' }, ...revisions("versions")],
    done: ({ project }) => !!project.versions?.some((version) => version.chapterId === PRACTICE.opening && version.onPage && version.name === "Starts with the bell"),
    next: otherHalf("prose"),
  },
  split: {
    opens: () => ({ chapter: PRACTICE.double }),
    lights: () => splitLights(PRACTICE.double),
    done: (now) => (added(now)?.chapters ?? 0) > 0,
    next: () => "splitAsk",
    skip: () => "ruined",
  },
  splitAsk: {
    answers: () => [
      { label: ANSWERS.join, to: "ruined", does: "join" },
      { label: ANSWERS.apart, to: "ruined" },
    ],
    next: () => "ruined",
  },
  ruined: {
    unlit: true,
    opens: () => ({ spoil: PRACTICE.spoiled }),
    lights: () => restoreSnapshot,
    done: ({ run, texts }) => isBack(run, texts),
    next: () => "dress",
  },

  ownImport: {
    lights: () => [{ at: ".modal .choices button", theirs: true }, { at: '[data-tour="import"]', theirs: true }, { at: '.sidebar [aria-label="Show the sidebar"]' }],
    done: ({ marks }) => marks.words >= 50,
    typed: true,
    next: () => "ownFill",
  },
  ownFill: {
    lights: (now) => inView(now, "bible", fillIn),
    done: (now) => (added(now)?.filled ?? 0) > 0 || now.here.nothingFound,
    next: () => "ownInsights",
  },
  ownInsights: {
    typed: true,
    lights: (now) => (now.here.view === "analysis" ? [{ at: '[data-tab-group="Overview"]' }] : [nav("analysis")]),
    done: ({ here }) => here.view === "analysis",
    next: () => "ownClash",
  },
  ownClash: {
    typed: true,
    lights: (now) => inView(now, "analysis", [{ at: '[data-tab="continuity"]' }, { at: '[data-tab-group="Story"]' }]),
    done: ({ here }) => here.view === "analysis" && here.tab === "continuity",
    next: () => "ownSplitAsk",
  },
  ownSplitAsk: {
    answers: () => [
      { label: ANSWERS.splitOne, to: "ownSplit" },
      { label: ANSWERS.notNow, to: "ownSnapshot" },
    ],
    next: () => "ownSnapshot",
  },
  ownSplit: { opens: (now) => ({ chapter: fullChapter(now) }), lights: () => splitLights(), done: (now) => (added(now)?.chapters ?? 0) > 0, next: () => "ownSnapshot" },
  ownSnapshot: { opens: (now) => ({ chapter: fullChapter(now) }), lights: () => saveSnapshot, done: ({ here }) => here.snapshots > 0, next: () => "ownChange", skip: () => "dress" },
  ownChange: {
    typed: true,
    lights: (now) => inView(now, "manuscript", [page(now.run.spoiled?.id ?? fullChapter(now))]),
    done: ({ run, texts }) => !!run.spoiled && !isBack(run, texts),
    next: () => "ownRestore",
    skip: () => "dress",
  },
  ownRestore: { lights: () => restoreSnapshot, done: ({ run, texts }) => isBack(run, texts), next: () => "dress" },

  dress: {
    typed: true,
    lights: () => [{ at: '.settings-dialog:has([data-tour="settings-dropcap"].on) [aria-label="Style"] button:not(.on)' }, { at: ".settings-dialog .ornament-tile:not(.on)" }, ...settings("dropcap")],
    done: ({ run, marks }) => !!run.before && marks.look !== run.before.look,
    next: () => "cover",
  },
  cover: {
    lights: () => [{ at: ".cover-dialog .primary:not(:disabled)" }, { at: ".cover-dialog .cover-drop", theirs: true }, { at: ".cover-dialog", theirs: true }, { at: '[data-tour="add-cover"]', theirs: true }, ...settings("book")],
    done: ({ here }) => here.covered,
    next: () => "formats",
  },
  formats: {
    typed: true,
    lights: (now) => inView(now, "manuscript", [{ at: '[data-tour="menu-export"]' }, tools]),
    done: ({ here }) => here.formats,
    next: () => "pages",
  },
  pages: {
    typed: true,
    lights: (now) => [{ at: '.book-turner [aria-label="Next pages"]' }, ...inView(now, "manuscript", [{ at: '[data-tour="book-preview"]' }, tools])],
    done: ({ here }) => here.turned,
    next: () => "series",
  },
  series: {
    lights: () => [
      { at: ".shelf-series", theirs: true },
      { at: ".shelf-add", theirs: true },
      { at: ".shelf:has([data-shelf]) .shelf-row:not([data-shelf]) .book-card:not(.new-book)", theirs: true },
      { at: "[data-shelf] .new-book", theirs: true },
      { at: '[data-tour="add-shelf"]', theirs: true },
    ],
    answers: ({ run }) => [{ label: ANSWERS.next, to: endOf(run) }],
    next: ({ run }) => endOf(run),
  },
  polishEnd: {
    answers: () => [
      { label: ANSWERS.tryOwn, does: "ownWriting" },
      { label: ANSWERS.keepWriting, does: "keepWriting" },
      { label: ANSWERS.finish, does: "finish" },
    ],
    next: () => "polishEnd",
  },
  ownEnd: {
    answers: () => [
      { label: ANSWERS.keepWriting, does: "keepWriting" },
      { label: ANSWERS.finish, does: "finish" },
    ],
    next: () => "ownEnd",
  },
};

/** Asks rather than tells: nothing goes on until one is picked. */
export const isLast = (scene: SceneId) => scene === "createEnd" || scene === "polishEnd" || scene === "ownEnd";

/** Played on the projects page, with no book open. */
export const atHome = (scene: SceneId) => scene === "series" || scene === "polishEnd" || scene === "ownEnd";

/** Where skipping goes. Null at the end. */
export const skipTo = (now: Now): SceneId | null => (isLast(now.run.scene) ? null : (STEPS[now.run.scene].skip ?? STEPS[now.run.scene].next)(now));

/** What Fleming says, with the names in it. */
export function linesOf(now: Now): Lines {
  const lines: Lines = SCRIPT[now.run.scene];
  const said: Record<string, string> = { person: nameNow(now) || "them", old: nameBefore(now) || "The old name", word: PRACTICE.word };
  const fill = (line: string) => line.replace(/\{(person|old|word)\}/g, (_, key: string) => said[key]);
  return { say: fill(lines.say), goal: lines.goal && fill(lines.goal) };
}

/** Who the reader wrote about: the character named most. */
export function mostNamed(marks: Marks, texts: Record<string, string>): string | undefined {
  const times = ({ name }: { name: string }) => Math.max(mentions(texts, name), mentions(texts, name.split(" ")[0]));
  return [...marks.people].sort((left, right) => times(right) - times(left))[0]?.id;
}

/** On to a scene, remembering how the book is as it begins. */
export function enter(now: Now, scene: SceneId, patch: Partial<Run> = {}): Run {
  const run: Run = { ...now.run, ...patch, scene };
  // Whoever was named when the renaming began is who it was about.
  const before = scene === "renamed" ? now.run.before : now.marks;
  if (scene === "sheetAsk") run.person = mostNamed(now.marks, now.texts);
  if (scene === "ownChange") run.spoiled = { id: fullChapter(now), before: now.texts[fullChapter(now)] ?? "", after: "" };
  return { ...run, before };
}

/** A chapter the split made, and the one it came from. */
export function splitPair({ project }: Now): string[] | null {
  const order = inBook(project);
  const at = order.indexOf(PRACTICE.double);
  const next = order[at + 1];
  return at >= 0 && next && !next.startsWith("tt_") ? [PRACTICE.double, next] : null;
}

/** Whether the chapter is still in the book, to be spoiled. */
export const hasChapter = (project: Project, id: string) => project.chapters.some((chapter) => chapter.id === id) && !cutOrder(project).includes(id);

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
function parseRun(value: unknown, part: Part): Run | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Partial<Run>;
  if (!["going", "left", "done"].includes(raw.status ?? "") || typeof raw.made !== "number") return undefined;
  if (typeof raw.start !== "string" || !Object.hasOwn(FIRST, raw.start) || partOf(raw.start) !== part) return undefined;
  const { before, spoiled } = raw;
  const marks = before && [before.order, before.look].every((item) => typeof item === "string") && [before.chapters, before.words, before.shown, before.filled].every((item) => typeof item === "number") && strings(before.beats) && Array.isArray(before.people) && before.people.every((item) => typeof item?.id === "string" && typeof item.name === "string");
  return {
    status: raw.status!,
    start: raw.start,
    made: raw.made,
    book: typeof raw.book === "string" ? raw.book : undefined,
    scene: typeof raw.scene === "string" && Object.hasOwn(STEPS, raw.scene) ? raw.scene : FIRST[raw.start],
    before: marks ? before : undefined,
    person: typeof raw.person === "string" ? raw.person : undefined,
    proseFirst: raw.proseFirst === true,
    spoiled: [spoiled?.id, spoiled?.before, spoiled?.after].every((item) => typeof item === "string") ? spoiled : undefined,
  };
}

export function parseTutorial(value: unknown): Tutorial {
  if (!value || typeof value !== "object") return NEW_TUTORIAL;
  const raw = value as { offered?: unknown; status?: unknown; runs?: Partial<Record<Part, unknown>>; learned?: unknown; draft?: unknown };
  // The first tutorial kept one status: anyone who answered it isn't asked again.
  if (!raw.runs) return typeof raw.status === "string" && raw.status !== "new" ? { offered: true, runs: {} } : { offered: raw.offered === true, runs: {} };
  const learned = Array.isArray(raw.learned) ? raw.learned.filter((id): id is string => typeof id === "string") : [];
  const create = parseRun(raw.runs.create, "create");
  const polish = parseRun(raw.runs.polish, "polish");
  return { offered: raw.offered === true, runs: { ...(create && { create }), ...(polish && { polish }) }, ...(learned.length && { learned }), ...(typeof raw.draft === "string" && { draft: raw.draft }) };
}
