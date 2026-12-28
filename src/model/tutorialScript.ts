/**
 * Everything the tutorial says, in plain instructions. The words can be changed
 * here without touching how anything works.
 *
 * say: what Fleming says. goal: what to do, in seven words or fewer; it stays up
 * until it is done. {person} is the character the reader named, {old} the name
 * they had before Rename, and {word} the overused word.
 */
export type Lines = { say: string; goal?: string };

/** The projects page, the first time the app opens. */
export const OFFER = "New to Novel Surgeon? The tutorial covers the basics.";
export const QUESTION = "Do you plan first, write first, or have a draft to edit?";
export const WHOSE = "Edit a practice draft with mistakes in it, or your own writing?";
export const LEAVING = "Leave the tutorial? It stays in Settings > Tutorial, at the step you’re on.";
/** A step is done, and a window it needed is still open. */
export const CLOSE = "Done. Close this";

/** Beside Fleming's name, so it is plain what this is and when it is over. */
export const BADGE = { offer: "Tutorial", create: "Tutorial: Create", polish: "Tutorial: Polish", createEnd: "Create complete", end: "Tutorial complete" };

export const SCRIPT = {
  /* ---------- Create: planning first ---------- */
  planOutline: { say: "The Outline is your plan, chapter by chapter.", goal: "Open the Outline" },
  planStructure: { say: "Story structures give you a chapter for each turning point.", goal: "Pick a story structure" },
  planBeat: { say: "A beat is one thing that happens. Replace the first one with your own.", goal: "Say what happens first" },
  planShow: { say: "Beats can show on the page until you write them.", goal: "Show it in the chapter" },
  planMinimal: { say: "Minimal mode hides everything but the page. Esc brings it back.", goal: "Hide everything but the page" },
  planWrite: { say: "The faded line is your beat. It disappears as you write.", goal: "Write it. Name someone twice" },
  planBack: { say: "Minimal mode is always in the top bar.", goal: "Bring everything back" },

  /* ---------- Create: writing first ---------- */
  writeLine: { say: "Start with any sentence.", goal: "Write one sentence" },
  writeMinimal: { say: "Minimal mode hides everything but the page. Esc brings it back.", goal: "Hide everything but the page" },
  writeMore: { say: "Write a little more, and name a character.", goal: "Write more. Name someone twice" },
  writeBack: { say: "Minimal mode is always in the top bar.", goal: "Bring everything back" },
  writeChapters: { say: "Name them if you like.", goal: "Add two more chapters" },
  writeOutline: { say: "Your chapters are in the Outline, too.", goal: "Open the Outline" },
  writeWhich: { say: "Chapters appear in the Outline on their own. You add what happens in them. For the next one, which comes first?" },
  beatsBeat: { say: "A beat is one thing that happens.", goal: "Add a beat to an empty chapter" },
  beatsShow: { say: "Beats can show on the page until you write them.", goal: "Show it in the chapter" },
  beatsWrite: { say: "The faded line is your beat. It disappears as you write.", goal: "Write over the faded line" },
  wordsWrite: { say: "You can write first and outline afterward.", goal: "Write a sentence in an empty chapter" },
  wordsBeat: { say: "A beat records what happens in the chapter.", goal: "In the Outline, say what happened there" },

  /* ---------- Create: everyone ---------- */
  fill: { say: "The Story Bible can find who, where, and when in your pages.", goal: "Fill in the Story Bible" },
  fillByHand: { say: "A name needs a few mentions to be found. You can also add a character yourself.", goal: "Add a character by name" },
  sheetAsk: { say: "Make a sheet about {person}?" },
  sheet: { say: "Fill in as much or as little as you like." },
  rename: { say: "Renaming changes every mention in the book. You can undo it.", goal: "Rename {person} everywhere" },
  renamed: { say: "{old} is now {person} throughout the book. Put the old name back?" },
  drag: { say: "Moving a chapter in the Outline moves it in the book.", goal: "Drag a chapter in the Outline" },
  dragSide: { say: "You can move chapters in the sidebar, too.", goal: "Drag a chapter in the sidebar" },
  line: { say: "A plotline is a thread that runs through the book.", goal: "Name one plotline" },
  stops: { say: "Each stop is a chapter where the plotline appears.", goal: "Give it stops in two chapters" },
  snapshot: { say: "A snapshot saves a copy of a chapter. Take one before a big change.", goal: "Save a snapshot of this chapter" },
  scribe: { say: "Scribe turns missives, photos of your handwriting, into text. Apprentice, on your phone, can send them.", goal: "Open Scribe, in Tools" },
  createEnd: { say: "This book is yours to keep. What’s its title?" },

  /* ---------- Polish: the practice draft ---------- */
  which: { say: "This finished draft has mistakes in it. Which do you want to fix first?" },
  clash: { say: "Insights checks the whole book. One character is in two places at once.", goal: "Open Continuity, in Insights" },
  clashFix: { say: "Chapter 4 happens on 13 March at nine in the evening. Its details say otherwise.", goal: "Correct When, in chapter 4’s details" },
  thread: { say: "Miss Davenport’s plotline stops at chapter 3, but she returns in chapter 7.", goal: "Give her a stop at Gibraltar" },
  overused: { say: "Insights lists the words you use too often.", goal: "Find “{word}” in Insights" },
  overusedCut: { say: "All five are in this chapter.", goal: "Take out two of them" },
  opening: { say: "This chapter has a second opening. Versions keep both.", goal: "Swap in the other opening" },
  split: { say: "This chapter is really two. The ⋯ beside its name can split it.", goal: "Split it at the scene break" },
  splitAsk: { say: "Keep the split?" },
  ruined: { say: "Most of this chapter has been deleted. A snapshot has the rest.", goal: "Restore the chapter from its snapshot" },

  /* ---------- Polish: the reader's own writing ---------- */
  ownImport: { say: "Word, Markdown, rich text, and plain text all work. Your own file isn’t touched.", goal: "Import your writing" },
  ownFill: { say: "Continuity checks what it knows, so start with who, where, and when. Untick anything wrong.", goal: "Fill in from the manuscript" },
  ownInsights: { say: "“Worth a look” is what stands out. Not all of it needs fixing.", goal: "Open Insights, and look around" },
  ownClash: { say: "Contradictions in your plan appear here, if there are any.", goal: "Open Continuity" },
  ownSplitAsk: { say: "Is one of your chapters really two?" },
  ownSplit: { say: "The ⋯ beside a chapter has Split into chapters.", goal: "Split a chapter in two" },
  ownSnapshot: { say: "Take a snapshot before a big change.", goal: "Save a snapshot of this chapter" },
  ownChange: { say: "Change anything you like. The snapshot has the old words.", goal: "Change a line on the page" },
  ownRestore: { say: "Now put the old words back.", goal: "Restore the snapshot" },

  /* ---------- Polish: publishing ---------- */
  dress: { say: "Settings has ornaments and drop caps.", goal: "Choose an ornament or drop cap" },
  cover: { say: "A cover needs a picture of your own. If you don’t have one yet, skip this.", goal: "Add a cover, or skip it" },
  formats: { say: "Export as Word, EPUB, PDF, paperback, or audiobook.", goal: "See every format you can export" },
  pages: { say: "Book Preview shows the finished pages.", goal: "Turn the pages in Book Preview" },
  series: { say: "Books on a shelf can share a Story Bible, or be combined into one volume. Drag two onto a shelf, and Series appears beside its name." },
  polishEnd: { say: "Do you want to edit your own writing next?" },
  ownEnd: { say: "That’s the end of the tutorial." },
} satisfies Record<string, Lines>;

export const ANSWERS = {
  help: "Start the tutorial",
  notNow: "Not now",
  plan: "I plan first",
  write: "I write first",
  edit: "I’m here to edit",
  practice: "The practice draft",
  own: "My own writing",
  beats: "Beats first",
  words: "Words first",
  sheetYes: "Make a sheet",
  sheetDone: "I’m done",
  putBack: "Put it back",
  keepName: "Keep it",
  plot: "Plot first",
  prose: "Prose first",
  join: "Join them again",
  apart: "Keep them apart",
  splitOne: "Split one",
  stop: "Finish here and write",
  toPolish: "Continue to Polish",
  next: "Next",
  tryOwn: "Edit my own writing",
  keepWriting: "Keep writing",
  finish: "Finish",
};
