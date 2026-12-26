import { bible, newEntry, type Entry, type EntryKind } from "./bible";
import { cellKey } from "./plotting";
import { createEmptyProject, withFilenames } from "./project";
import { addRelation } from "./relations";
import { addSetup, updateSetup } from "./setups";
import type { Beat, Project } from "./types";
import { addVersion } from "./versions";
import otherOpening from "./practice/1-other-opening.md?raw";
import one from "./practice/1-the-time-bank.md?raw";
import ruined from "./practice/2-ruined.md?raw";
import two from "./practice/2-the-first-cheque.md?raw";
import three from "./practice/3-the-second-cheque.md?raw";
import four from "./practice/4-the-third-cheque.md?raw";
import five from "./practice/5-the-orange.md?raw";
import six from "./practice/6-the-lost-cheque.md?raw";
import seven from "./practice/7-gibraltar.md?raw";
import eight from "./practice/8-the-rigging.md?raw";
import epilogue from "./practice/cut-what-happened-next.md?raw";

/**
 * The practice draft for the tutorial's Polish part: "Tourmalin's Time
 * Cheques", retold from F. Anstey's novel of 1891, which is in the public
 * domain. The words are in practice/, one file for each chapter.
 *
 * Its mistakes are there to be found, and practiceDraft.test checks that the
 * app finds them: chapter 4 has the date of chapter 3, Miss Davenport's
 * plotline stops too soon, and chapter 5 overuses one word.
 */

const chapterId = (number: number) => `tt_ch${number}`;

/** What the tutorial needs to know its way around the draft. */
export const PRACTICE = {
  /** Has a second opening to swap in. */
  opening: chapterId(1),
  /** The page that gets ruined, and what it turns into. */
  spoiled: chapterId(2),
  ruined: ruined.trim(),
  /** Has the wrong date on its scene, and the date its first line gives. */
  misdated: chapterId(4),
  when: "13 March 1891, 9 pm",
  /** The plotline that is lost, and the chapter that picks it up again. */
  lostLine: "tt_l_maud",
  foundIn: chapterId(7),
  /** The word used too often, and where. */
  word: "suddenly",
  wordy: chapterId(5),
  /** Two chapters in one. */
  double: chapterId(7),
};

const CHAPTERS: [title: string, synopsis: string, prose: string][] = [
  ["The Time Bank", "Bored at sea, Peter banks his spare hours.", one],
  ["The First Cheque", "Miss Tyrrell thanks him for a rescue he can’t remember.", two],
  ["The Second Cheque", "He slips away from the carpets and meets the wrong girl.", three],
  ["The Third Cheque", "The night before his wedding, a stranger wants an explanation.", four],
  ["The Orange", "A married man, an astronomy lesson and a missing cheque.", five],
  ["The Lost Cheque", "Maud has told someone. Alfred knows.", six],
  ["Gibraltar", "Sophia sends him back to put it right.", seven],
  ["The Rigging", "Everyone he has wronged is on one deck.", eight],
];

const entry = (key: string, kind: EntryKind, name: string, more: Partial<Entry>): Entry => ({ ...newEntry(kind, name), id: `tt_${key}`, ...more });
const ENTRIES = (): Entry[] => [
  entry("peter", "character", "Peter Tourmalin", { aliases: ["Peter", "Tourmalin"], tier: "main", role: "Protagonist", summary: "Amiable, easily bored, and never quite where he should be.", values: { want: "A rest.", need: "To spend his time on purpose.", flaw: "He says yes to whoever is in front of him.", arc: "From saving his hours to using them." } }),
  entry("sophia", "character", "Sophia Pinceney", { aliases: ["Sophia"], tier: "main", role: "Foil", summary: "Engaged to Peter, then married to him. Notices everything.", values: { want: "A husband she can rely on.", need: "To be told the truth.", flaw: "She turns everything into an examination.", arc: "From testing Peter to trusting him." } }),
  entry("tyrrell", "character", "Miss Tyrrell", { aliases: ["Tyrrell"], tier: "side", summary: "Tall, fair, in navy blue. The judge’s daughter." }),
  entry("maud", "character", "Maud Davenport", { aliases: ["Maud", "Miss Davenport", "Davenport"], tier: "side", summary: "Dark, in pink. Engaged to Alfred, or she was." }),
  entry("perkins", "character", "Mr. Perkins", { aliases: ["Perkins"], tier: "side", summary: "Manages a bank in Melbourne. Walks forty laps before lunch." }),
  entry("crabbe", "character", "Mrs. Crabbe", { aliases: ["Crabbe"], tier: "side", role: "Antagonist", summary: "Her father was the most respected man in Melbourne." }),
  entry("judge", "character", "Sir William Tyrrell", { aliases: ["Sir William"], tier: "minor", summary: "A judge. Owes his notes to Peter, and a monkey." }),
  entry("alfred", "character", "Alfred", { tier: "minor", summary: "A captain with a temper and a sword." }),
  entry("ship", "place", "The Boomerang", { aliases: ["Boomerang"], summary: "The steamer home from Sydney." }),
  entry("rooms", "place", "Peter’s old rooms", { summary: "Where he lived before the wedding." }),
  entry("shop", "place", "The carpet shop", { aliases: ["Tottenham Court Road"], summary: "A top floor of rooms that nobody lives in." }),
  entry("flat", "place", "The flat", { summary: "Where Peter and Sophia live once they are married." }),
  entry("bank", "group", "The Time Bank", { aliases: ["Time Bank"], summary: "Looks after spare time, and pays it back in the wrong order." }),
  entry("book", "thing", "The green book", { aliases: ["green book"], summary: "Fifty cheques, payable to bearer." }),
];

const beatId = (chapter: number, scene = 1) => `tt_b${chapter}_${scene}`;
/** A scene of Peter's. The ones a cheque paid for have no date: he really is in two places then. */
const scene = (id: string, text: string, place: string, when: string, cast: string[]): Beat => ({
  id,
  text,
  scene: { pov: "tt_peter", place: `tt_${place}`, cast: cast.map((key) => `tt_${key}`), ...(when && { when }), status: "draft" },
});
const BEATS: Beat[][] = [
  [scene(beatId(1), "Peter is bored, and true to Sophia.", "ship", "9 October 1890, 10:30 am", ["tyrrell", "maud"]), scene(beatId(1, 2), "Mr. Perkins opens an account for him.", "ship", "9 October 1890, 11 am", ["perkins"])],
  [scene(beatId(2), "The first cheque. Friends with Miss Tyrrell, thanks to a monkey.", "rooms", "28 November 1890, 9 am", ["tyrrell"])],
  [scene(beatId(3), "The second cheque. He calls Maud by the wrong name.", "shop", "14 February 1891, 3 pm", ["sophia", "maud"])],
  // The planted mistake: PRACTICE.when is right.
  [scene(beatId(4), "The third cheque. Mrs. Crabbe, and a bridegroom’s hat.", "rooms", "14 February 1891, 3 pm", ["crabbe"])],
  [scene(beatId(5), "He nearly tells Miss Tyrrell the truth. A cheque goes missing.", "flat", "6 June 1891, 9 pm", ["sophia", "tyrrell"])],
  [scene(beatId(6), "Maud has written to Alfred. Sophia has been on board too.", "flat", "18 July 1891, 10 pm", ["sophia", "maud"])],
  [scene(beatId(7), "Sophia adds it up and sends him back.", "flat", "18 July 1891, 11 pm", ["sophia"]), scene(beatId(7, 2), "Gibraltar. Everyone is waiting for him.", "ship", "", ["tyrrell", "judge", "maud", "crabbe", "perkins"])],
  [scene(beatId(8), "Everyone meets, and Peter climbs.", "ship", "", ["sophia", "tyrrell", "maud", "alfred", "crabbe", "perkins", "judge"]), scene(beatId(8, 2), "He wakes, and the clock goes back again.", "ship", "", ["perkins"])],
];

const LINES: [key: string, name: string, hex: string, chapters: number[]][] = [
  ["us", "Peter and Sophia", "#c0632b", [1, 2, 3, 4, 5, 6, 7, 8]],
  ["tyrrell", "Miss Tyrrell", "#3d7cc9", [1, 2, 5, 7, 8]],
  // Lost after chapter 3, though she is back in chapter 7.
  ["maud", "Miss Davenport", "#d0487a", [3]],
  ["book", "The green book", "#4f9a5a", [1, 2, 3, 4, 5, 6, 7]],
  ["crabbe", "The slander", "#9b59b6", [4, 7, 8]],
];
const RELATIONS = [["peter", "sophia", "romance"], ["peter", "tyrrell", "ally"], ["peter", "maud", "ally"], ["maud", "alfred", "romance"], ["tyrrell", "judge", "family"], ["crabbe", "perkins", "enemy"]] as const;

export function createPracticeDraft(): { project: Project; texts: Record<string, string> } {
  const empty = createEmptyProject("Tourmalin’s Time Cheques").project;
  const texts: Record<string, string> = { tt_cut: epilogue.trim() };
  const chapters = CHAPTERS.map(([title, synopsis, prose], index) => {
    const id = chapterId(index + 1);
    texts[id] = prose.trim();
    return { id, title, filename: "", colorTagId: null, synopsis, beats: BEATS[index].map((beat) => ({ ...beat })) };
  });
  const act = (id: string, title: string, numbers: number[]) => ({ id, title, chapterIds: numbers.map(chapterId) });
  let project: Project = {
    ...empty,
    autoNumber: false,
    chapters: [...chapters, { id: "tt_cut", title: "What Happened Next", filename: "", colorTagId: null, synopsis: "An ending after the ending.", beats: [] }],
    acts: [act("tt_act1", "Saving", [1, 2, 3, 4]), act("tt_act2", "Spending", [5, 6, 7, 8])],
    cut: ["tt_cut"],
    front: { dedication: { text: "After *Tourmalin’s Time Cheques*\nby F. Anstey, 1891" } },
    bible: { ...bible(empty), entries: ENTRIES() },
    plotting: {
      lines: LINES.map(([key, name, hex]) => ({ id: `tt_l_${key}`, name, hex })),
      cells: {},
      stops: LINES.flatMap(([key, , , numbers]) => numbers.map((number) => cellKey(chapterId(number), `tt_l_${key}`))),
      when: {},
      events: [],
      order: [],
    },
  };
  for (const [from, to, kind] of RELATIONS) project = addRelation(project, `tt_${from}`, `tt_${to}`, kind).project;
  const setup = addSetup(project, beatId(5), "One of Peter’s cheques goes missing");
  project = updateSetup(setup.project, setup.id, { to: beatId(6) });
  const rest = texts[PRACTICE.opening].slice(texts[PRACTICE.opening].indexOf("\n\n---\n\n"));
  project = addVersion(project, { chapterId: PRACTICE.opening }, "Starts with the bell", otherOpening.trim() + rest).project;
  return { project: withFilenames(project).project, texts };
}
