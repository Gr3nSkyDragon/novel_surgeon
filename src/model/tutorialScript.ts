/**
 * Everything the tutorial says. These are plain words standing in for Puck's
 * own, so the story can be changed here without touching how anything works.
 *
 * say: what Puck says. goal: what to do, in seven words or fewer; it stays up
 * until it is done. {person} is the character the reader named, {old} the name
 * they had before Rename, and {word} the overused word.
 */
export type Lines = { say: string; goal?: string };

/** The projects page, the first time the app opens. */
export const OFFER = "Hello. I’m Puck. I’ve lost my story, and I need a draft to stay in until I find it. Will you help me build one?";
export const QUESTION = "Do you plan or write first? Or are you here to edit?";
export const WHOSE = "Edit whose pages? There’s a practice draft with mistakes in it, or bring your own.";
export const LEAVING = "Leave the tutorial? It stays in Settings > Tutorial, at the step you’re on.";
/** A step is done, and a window it needed is still open. */
export const CLOSE = "Done. Close this";

/** Beside Puck's name, so it is plain what this is and when it is over. */
export const BADGE = { offer: "Tutorial", create: "Tutorial: Create", polish: "Tutorial: Polish", createEnd: "Create complete", end: "Tutorial complete" };

export const SCRIPT = {
  /* ---------- Create: planning first ---------- */
  planOutline: { say: "A draft starts with a frame.", goal: "Open the Outline" },
  planStructure: { say: "Story structures give you a chapter for each turning point.", goal: "Pick a story structure" },
  planBeat: { say: "A beat is one thing that happens. Write your own over the first one.", goal: "Say what happens first" },
  planShow: { say: "Beats can wait on the page until you write them.", goal: "Show it in the chapter" },
  planMinimal: { say: "Now, some quiet. This fills the screen, and Esc brings everything back.", goal: "Hide everything but the page" },
  planWrite: { say: "The faded line is your beat. It goes as you write.", goal: "Write it. Name someone twice" },
  planBack: { say: "Minimal mode is there whenever you want it.", goal: "Bring everything back" },

  /* ---------- Create: writing first ---------- */
  writeLine: { say: "Any first line will do.", goal: "Write one sentence" },
  writeMinimal: { say: "Now, some quiet. This fills the screen, and Esc brings everything back.", goal: "Hide everything but the page" },
  writeMore: { say: "Keep going. Who is this about?", goal: "Write more. Name someone twice" },
  writeBack: { say: "Minimal mode is there whenever you want it.", goal: "Bring everything back" },
  writeChapters: { say: "One room isn’t a draft. Name them if you like.", goal: "Add two more chapters" },
  writeOutline: { say: "Your chapters have been busy elsewhere, too.", goal: "Open the Outline" },
  writeWhich: { say: "Your chapters come over by themselves. What happens in them is up to you. For the next one, which comes first?" },
  beatsBeat: { say: "A beat is one thing that happens.", goal: "Add a beat to an empty chapter" },
  beatsShow: { say: "Beats can wait on the page until you write them.", goal: "Show it in the chapter" },
  beatsWrite: { say: "The faded line is your beat. It goes as you write.", goal: "Write over the faded line" },
  wordsWrite: { say: "An empty chapter, and no plan. Your favorite.", goal: "Write a sentence in an empty chapter" },
  wordsBeat: { say: "The Outline doesn’t read the chapter for you. A line will help you later.", goal: "In the Outline, say what happened there" },

  /* ---------- Create: everyone ---------- */
  fill: { say: "The Story Bible can find who, where and when in your pages. The rest is yours to fill in.", goal: "Fill in the Story Bible" },
  fillByHand: { say: "It takes a few mentions to be noticed. You can add people yourself.", goal: "Add a character by name" },
  sheetAsk: { say: "Make a sheet about {person}?" },
  sheet: { say: "Take your time. Fill in as much or as little as you like." },
  rename: { say: "It’s easy to rename someone through the whole book, and just as easy to undo.", goal: "Rename {person} everywhere" },
  renamed: { say: "{old} is {person} now, on the page too. Want to put it back?" },
  drag: { say: "The plan and the book are the same thing. Move one, and the other follows.", goal: "Drag a chapter in the Outline" },
  dragSide: { say: "It works from the sidebar, too.", goal: "Drag a chapter in the sidebar" },
  line: { say: "A plotline is a thread that runs through the book.", goal: "Name one plotline" },
  stops: { say: "Each stop is a chapter that moves it along.", goal: "Give it stops in two chapters" },
  snapshot: { say: "A snapshot is a copy to come back to. Take one before anything drastic.", goal: "Save a snapshot of this chapter" },
  createEnd: { say: "That’s a draft shelter. It’s yours to keep. What’s it called?" },

  /* ---------- Polish: the practice draft ---------- */
  which: { say: "This draft is finished, and it has things wrong with it. Where do we start?" },
  clash: { say: "Insights reads the whole book. Someone is in two places at once.", goal: "Open Continuity, in Insights" },
  clashFix: { say: "Chapter 4 happens on 13 March at nine in the evening. Its details say otherwise.", goal: "Correct When, in chapter 4’s details" },
  thread: { say: "Miss Davenport’s plotline stops at chapter 3. She’s back in chapter 7, but nobody told the map.", goal: "Give her a stop at Gibraltar" },
  overused: { say: "Every writer has a word they lean on.", goal: "Find “{word}” in Insights" },
  overusedCut: { say: "All five are in this chapter.", goal: "Take out two of them" },
  opening: { say: "There’s another way to open this book. Versions keep both.", goal: "Swap in the other opening" },
  split: { say: "This chapter is really two. The ⋯ beside its name can split it.", goal: "Split it at the scene break" },
  splitAsk: { say: "Changed your mind?" },
  ruined: { say: "Oh dear. A monkey got at this chapter. Good thing there’s a snapshot.", goal: "Get the old page back" },

  /* ---------- Polish: the reader's own writing ---------- */
  ownImport: { say: "Word, Markdown, rich text and plain text all work. Your own file isn’t touched.", goal: "Import your writing" },
  ownFill: { say: "Continuity checks what it knows, so start with who, where and when. Untick anything wrong.", goal: "Fill in from the manuscript" },
  ownInsights: { say: "“Worth a look” is what stands out. Not all of it needs fixing.", goal: "Open Insights, and look around" },
  ownClash: { say: "If the plan contradicts itself, it says so here. If not, good.", goal: "Open Continuity" },
  ownSplitAsk: { say: "Is one of your chapters really two?" },
  ownSplit: { say: "The ⋯ beside a chapter has Split into chapters.", goal: "Split a chapter in two" },
  ownSnapshot: { say: "Now something drastic, safely.", goal: "Save a snapshot of this chapter" },
  ownChange: { say: "Change anything you like. The snapshot has the old words.", goal: "Change a line on the page" },
  ownRestore: { say: "And back.", goal: "Restore the snapshot" },

  /* ---------- Polish: publishing ---------- */
  dress: { say: "Now, how it looks. Settings has ornaments and drop caps.", goal: "Choose an ornament or drop cap" },
  cover: { say: "A cover needs a picture of yours. If you haven’t one yet, skip this.", goal: "Add a cover, or skip it" },
  formats: { say: "Word, EPUB, PDF, paperback, audiobook.", goal: "See every format you can export" },
  pages: { say: "Here it is as a book.", goal: "Turn the pages in Book Preview" },
  series: { say: "Writing more than one? Books on a shelf can share a Story Bible, or become one big volume. Drag two onto a shelf, and Series appears beside its name." },
  polishEnd: { say: "Want to try all this on your own writing?" },
  ownEnd: { say: "That’s everything. It’s your book now." },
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

/** What "Show me" types, and calls things. */
export const SHOWN = {
  sentence: "The door had been locked since spring.",
  passage: " Ada tried the handle anyway. It turned, and Ada stepped into the dark with one candle and no plan.",
  second: "By morning the house had moved three feet to the left, and nobody at breakfast would say so.",
  beat: "Ada opens the locked door",
  secondBeat: "The house moves in the night",
  person: "Ada",
  rename: "Wren",
  line: "The locked door",
  change: " And that was that.",
};
