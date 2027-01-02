import { t } from "../i18n";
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
export const OFFER = t("New to Novel Surgeon? The tutorial covers the basics.");
export const QUESTION = t("Do you plan first, write first, or have a draft to edit?");
export const WHOSE = t("Edit a practice draft with mistakes in it, or your own writing?");
export const LEAVING = t("Leave the tutorial? It stays in Settings > Tutorial, at the step you’re on.");
/** A step is done, and a window it needed is still open. */
export const CLOSE = t("Done. Close this");

/** Beside Fleming's name, so it is plain what this is and when it is over. */
export const BADGE = { offer: t("Tutorial"), create: t("Tutorial: Create"), polish: t("Tutorial: Polish"), createEnd: t("Create complete"), end: t("Tutorial complete") };

export const SCRIPT = {
  /* ---------- Create: planning first ---------- */
  planStructure: { say: t("The Outline is your plan. A story structure gives it a chapter for each turning point."), goal: t("Pick a story structure") },
  planBeat: { say: t("A beat is one thing that happens. Replace the first one with your own."), goal: t("Say what happens first") },
  planShow: { say: t("Beats can show on the page until you write them."), goal: t("Show it in the chapter") },
  planMinimal: { say: t("Minimal mode hides everything but the page. Esc brings it back."), goal: t("Hide everything but the page") },
  planWrite: { say: t("The faded line is your beat. It disappears as you write."), goal: t("Write it. Name someone twice") },
  planBack: { say: t("Minimal mode is always in the top bar."), goal: t("Bring everything back") },

  /* ---------- Create: writing first ---------- */
  writeLine: { say: t("Start with any sentence."), goal: t("Write one sentence") },
  writeMinimal: { say: t("Minimal mode hides everything but the page. Esc brings it back."), goal: t("Hide everything but the page") },
  writeMore: { say: t("Write a little more, and name a character."), goal: t("Write more. Name someone twice") },
  writeBack: { say: t("Minimal mode is always in the top bar."), goal: t("Bring everything back") },
  writeChapters: { say: t("Name them if you like."), goal: t("Add two more chapters") },
  writeOutline: { say: t("Your chapters are in the Outline, too."), goal: t("Open the Outline") },
  writeWhich: { say: t("Chapters appear in the Outline on their own. You add what happens in them. For the next one, which comes first?") },
  beatsBeat: { say: t("A beat is one thing that happens."), goal: t("Add a beat to an empty chapter") },
  beatsShow: { say: t("Beats can show on the page until you write them."), goal: t("Show it in the chapter") },
  beatsWrite: { say: t("The faded line is your beat. It disappears as you write."), goal: t("Write over the faded line") },
  wordsWrite: { say: t("You can write first and outline afterward."), goal: t("Write a sentence in an empty chapter") },
  wordsBeat: { say: t("A beat records what happens in the chapter."), goal: t("In the Outline, say what happened there") },

  /* ---------- Create: everyone ---------- */
  fill: { say: t("The Story Bible can find who, where, and when in your pages."), goal: t("Fill in the Story Bible") },
  fillByHand: { say: t("A name needs a few mentions to be found. You can also add a character yourself."), goal: t("Add a character by name") },
  sheetAsk: { say: t("Make a sheet about {{person}?") },
  sheet: { say: t("Fill in as much or as little as you like.") },
  rename: { say: t("Renaming changes every mention in the book. You can undo it."), goal: "Rename {person} everywhere" },
  renamed: { say: "{old} is now {person} throughout the book. Put the old name back?" },
  drag: { say: t("Moving a chapter moves it in the book. You can do it in the sidebar, too."), goal: t("Drag a chapter in the Outline") },
  snapshot: { say: t("A snapshot saves a copy of a chapter. Take one before a big change."), goal: t("Save a snapshot of this chapter") },
  createEnd: { say: t("This book is yours to keep. What’s its title?") },

  /* ---------- Polish: the practice draft ---------- */
  which: { say: t("This finished draft has mistakes in it. Which do you want to fix first?") },
  clash: { say: t("Insights checks the whole book. One character is in two places at once."), goal: t("Open Continuity, in Insights") },
  clashFix: { say: t("Chapter 4 happens on 13 March at nine in the evening. Its details say otherwise."), goal: t("Correct When, in chapter 4’s details") },
  thread: { say: t("Miss Davenport’s plotline stops at chapter 3, but she returns in chapter 7."), goal: t("Give her a stop at Gibraltar") },
  overused: { say: t("Insights lists the words you use too often."), goal: t("Find “{{word}” in Insights") },
  overusedCut: { say: t("All five are in this chapter."), goal: t("Take out two of them") },
  split: { say: t("This chapter is really two. The ⋯ beside its name can split it."), goal: t("Split it at the scene break") },
  splitAsk: { say: t("Keep the split?") },
  ruined: { say: t("Most of this chapter has been deleted. A snapshot has the rest."), goal: t("Restore the chapter from its snapshot") },

  /* ---------- Polish: the reader's own writing ---------- */
  ownImport: { say: t("Word, Markdown, rich text, and plain text all work. Your own file isn’t touched."), goal: t("Import your writing") },
  ownFill: { say: t("Continuity checks what it knows, so start with who, where, and when. Untick anything wrong."), goal: t("Fill in from the manuscript") },
  ownInsights: { say: t("“Worth a look” is what stands out. Not all of it needs fixing."), goal: t("Open Insights, and look around") },
  ownClash: { say: t("Contradictions in your plan appear here, if there are any."), goal: t("Open Continuity") },
  ownSnapshot: { say: t("Take a snapshot before a big change."), goal: t("Save a snapshot of this chapter") },
  ownChange: { say: t("Change anything you like. The snapshot has the old words."), goal: t("Change a line on the page") },
  ownRestore: { say: t("Now put the old words back."), goal: t("Restore the snapshot") },

  /* ---------- Polish: publishing ---------- */
  dress: { say: t("Settings has ornaments and drop caps."), goal: t("Choose an ornament or drop cap") },
  cover: { say: t("A cover needs a picture of your own. If you don’t have one yet, skip this."), goal: t("Add a cover, or skip it") },
  formats: { say: t("Export as Word, EPUB, PDF, paperback, or audiobook."), goal: t("See every format you can export") },
  pages: { say: t("Book Preview shows the finished pages."), goal: t("Turn the pages in Book Preview") },
  polishEnd: { say: t("Books on a shelf can share a Story Bible, or be combined into one volume. Do you want to edit your own writing next?") },
  ownEnd: { say: t("That’s the end of the tutorial. Books on a shelf can share a Story Bible, or be combined into one volume.") },
} satisfies Record<string, Lines>;

export const ANSWERS = {
  help: t("Start the tutorial"),
  notNow: t("Not now"),
  plan: t("I plan first"),
  write: t("I write first"),
  edit: t("I’m here to edit"),
  practice: t("The practice draft"),
  own: t("My own writing"),
  beats: t("Beats first"),
  words: t("Words first"),
  sheetYes: t("Make a sheet"),
  sheetDone: t("I’m done"),
  putBack: t("Put it back"),
  keepName: t("Keep it"),
  plot: t("Plot first"),
  prose: t("Prose first"),
  join: t("Join them again"),
  apart: t("Keep them apart"),
  stop: t("Finish here and write"),
  toPolish: t("Continue to Polish"),
  tryOwn: t("Edit my own writing"),
  keepWriting: t("Keep writing"),
  finish: t("Finish"),
};
