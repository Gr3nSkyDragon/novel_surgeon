/**
 * Everything the tutorial says. Text in [brackets] is a stand-in for Puck's own words.
 *
 * Each scene is a list of lines, shown one at a time. The last line of a scene
 * with something to do is the one the reader can open again while doing it.
 * {landlord} is the name the reader gave the landlord, {rent} their daily goal,
 * and {you} and {puck} the words each wrote in the race. {page} is the page
 * the reader called a forgery, and {tidied} the one Puck improved.
 */
export const SCRIPT = {
  // The projects page, the first time the app opens.
  offer: ["[Puck introduces himself. He has lost his story and needs somewhere to stay.]", "[He asks for help. The tutorial is recommended.]"],
  // Skip was pressed.
  leave: ["[Leave the tutorial? Staying is recommended. It can be played later from Settings > Tutorial.]"],

  // What kind of writer?
  kind: ["[Puck has moved in, and brought five loose pages.]", "[What kind of writer are you?]"],
  which: ["[Which would you like to explore first?]"],

  // Waypoint one: Plan.
  outline: ["[Plan: find out what Puck remembers.]", "[Open the Outline, in the sidebar.]"],
  sort: ["[These are Puck’s five pages, in no particular order.]", "[In the Outline, drag them into an order that makes a story. Any order works.]"],
  sorted: ["[The chapters in the sidebar moved too. The plan and the book are the same thing.]"],
  fill: ["[The plan can also come from the writing.]", "[In the Outline, press From the manuscript, and keep what looks right.]"],
  filled: ["[The people, places, and scenes came from the pages.]"],
  clue: ["[Puck has a clue about where his story went.]", "[Open the Board, in the Idea Garden, and add an idea.]"],
  clued: ["[The clue is pinned.]"],
  landlord: ["[The lodgings need a landlord.]", "[Open the Story Bible and add a character. Give them a name.]"],
  named: ["[{landlord} is the landlord now.]"],
  hub: ["[What next?]"],
  planned: ["[Plan is finished. It is checked off under Milestones, in Tools > Goals.]"],

  // Waypoint two: Write.
  room: ["[Write: Puck’s room is empty.]", "[On the Write page, open The Room and describe it. Anything will do.]"],
  roomed: ["[Puck moves in.]"],
  race: ["[Puck bets that he can write more than you in five minutes.]", "[Start a five-minute sprint in Tools > Sprints. Ctrl+Shift+M hides everything but the page, and Esc brings it back.]"],
  won: ["[You wrote {you} words and Puck wrote {puck}. You win.]"],
  lost: ["[You wrote {you} words and Puck wrote {puck}. Puck wins.]"],
  scrap: ["[Puck remembers a line of his story, and his hands are full.]", "[Take it down: “There was a road that only went one way, and I was on it.” Tools > Dictate types what you say, after an 80 MB download. Typing it works too.]"],
  scrapped: ["[One line of the story is back.]"],
  rent: ["[The rent is paid in words.]", "[Set a daily goal in Tools > Goals. It counts words in all your books.]"],
  rented: ["[The rent is {rent} words a day.]"],
  desk: ["[What next?]"],
  written: ["[Write is finished. It is checked off under Milestones.]"],

  // Waypoint three: Edit.
  suspect: ["[Edit: one of Puck’s pages is a forgery.]", "[Open Insights, in the sidebar.]"],
  accuse: [
    "[Every writer has habits. The forger’s are easy to count.]",
    "[Look in Filter words, Word choice, and Rhythm & dialogue, then open this box again to name the page.]",
    "[Which page is the forgery?]",
  ],
  wrong: ["[{page} is real. The forger can’t describe a thing without someone seeing it, feeling it, or knowing it.]"],
  caught: ["[{page} is the forgery.]", "[Insights finds habits in your own pages the same way.]", "[What should happen to it?]"],
  bench: ["[What next?]"],
  voice: ["[Puck has lost his voice.]", "[Open a page and press Tools > Read Aloud. One of the natural voices is Puck’s. They need a 340 MB download, and the computer’s own voices need none.]"],
  voiced: ["[Hearing a page is a good way to find what the eye skips.]"],
  tidy: ["[Puck has improved {tidied}. He saved a snapshot first.]", "[Put it back: Tools > Revisions > Snapshots shows what he changed, and Restore undoes it.]"],
  tidied: ["[{tidied} is as it was.]"],
  edited: ["[Edit is finished. It is checked off under Milestones.]"],

  // Waypoint four: Publish.
  pack: ["[Publish: the pages are whole again, and Puck can go. He needs them as a book.]"],
  counter: ["[What next?]"],
  dress: ["[Puck’s book looks plain.]", "[Dress it up in Settings, the gear at the top right: Drop cap for the first letter of each chapter, Ornaments for art above, below, and between scenes.]"],
  dressed: ["[The book looks like one now.]"],
  cover: ["[The book has no cover.]", "[Add any picture in Settings > This book > Add a cover.]"],
  covered: ["[The book has a cover.]"],
  guestbook: ["[Puck asks you to sign the guestbook.]", "[Open Tools > Mood Log and add today.]"],
  signed: ["[The guestbook is signed. The Mood Log in Tools keeps one entry a day. It never goes out with a book.]"],
  book: ["[Time to make the book.]", "[Tools > Book Preview shows it as it will print. From the Write page, Tools > Export makes a Word file, an e-book, or a PDF.]"],
  booked: ["[Puck holds his book.]"],
  farewell: ["[The story he lost is the one you have just made together. {landlord} waves from the door.]", "[Publish is finished. It is checked off under Milestones, and so is everything else.]"],
  end: ["[The room is yours now. What is your book called?]"],
} satisfies Record<string, string[]>;

/** What the buttons say. */
export const ANSWERS = {
  start: "Help Puck",
  planner: "I plan first",
  planster: "A bit of both",
  pantser: "I just write",
  planning: "Planning",
  writing: "Writing",
  sort: "Put the pages in order",
  fill: "Make a plan from the pages",
  clue: "Pin up a clue",
  landlord: "Name the landlord",
  planned: "Finish planning",
  race: "Race Puck",
  scrap: "Take down a line",
  rent: "Settle the rent",
  written: "Finish writing",
  keep: "Keep it anyway",
  cut: "Move it to Cut Content",
  voice: "Give Puck his voice",
  tidy: "Let Puck tidy up",
  edited: "Finish editing",
  dress: "Dress it up",
  cover: "Give it a cover",
  guestbook: "Sign the guestbook",
  book: "Make the book",
  farewell: "Say goodbye",
  begin: "Start writing",
  later: "Not yet",
};

export const TUTORIAL_TITLE = "Puck’s Lodgings";
export const WAYPOINTS = ["Plan", "Write", "Edit", "Publish"];

/** What Puck does to a page when he tidies it. Swaps are whole words, in lower case. */
export const TIDYING = {
  snapshot: "Before Puck tidied",
  first: "[Puck adds a grand opening here.]",
  swaps: { room: "palace", bed: "throne", candle: "chandelier", window: "balcony", door: "gate", chair: "throne", floor: "marble", spoon: "scepter", button: "medal" } as Record<string, string>,
  last: "[Puck adds a grand ending here.]",
};

export type PageKey = "room" | "search" | "door" | "pocket" | "storm";
/** The page that Puck didn't write. */
export const FORGERY: PageKey = "pocket";

/**
 * The pages Puck brings, out of order. From the manuscript reads the names in them.
 *
 * Puck’s own pages are plain: short sentences, and nobody “saw” or “felt”
 * anything. The forgery is full of filter words, “very”, and long sentences, so
 * that Insights can tell. The tests check that it still can.
 */
export const PAGES: { key: PageKey; title: string; synopsis: string; prose: string }[] = [
  {
    key: "room",
    title: "The Room",
    synopsis: "[Puck sees his room.]",
    // Left for the reader to write.
    prose: "",
  },
  {
    key: "search",
    title: "The Search",
    synopsis: "[Puck and Moth look for the story.]",
    prose:
      "In the morning, Puck and Moth searched Thistle Lane from one end to the other. They looked under the carts. They looked in the well. They turned out every bin.\n\nThey found a button, a spoon, and no story.\n\n“It was longer than a spoon,” said Puck.\n\n“Most are,” said Moth.\n\nPuck kept the button. Moth kept the spoon. The baker wanted to know who would pay for the bins.",
  },
  {
    key: "door",
    title: "The Door",
    synopsis: "[Puck knocks and Moth answers.]",
    prose:
      "It was late when Puck came to Thistle Lane. Rain ran down his neck. He knocked until Moth opened the door.\n\n“We’re full,” said Moth.\n\n“You’re empty,” said Puck. “I looked in the window.”\n\nMoth held the candle higher. Water dripped from Puck’s hat onto the step.\n\n“It’s one night,” said Puck.\n\n“It’s never one night,” said Moth, and let him in.",
  },
  {
    key: "pocket",
    title: "The Empty Pocket",
    synopsis: "[Puck finds that his story is gone.]",
    prose:
      "That night, Puck felt very tired, and he noticed that his coat seemed very light, and he wondered whether he had left something behind. He reached into the pocket and felt nothing there, and he realized that his very own story was gone. He saw Moth in the doorway, and he knew that Moth had seen his face.\n\n“I am very sorry to hear of it,” said Moth. “When did you last have it?”\n\n“I do not know,” said Puck. “I believe that it was in the storm.”\n\nHe heard the rain on the roof, and he felt that it was very sad.",
  },
  {
    key: "storm",
    title: "The Storm",
    synopsis: "[Puck runs through a storm with his story.]",
    prose:
      "The storm followed Puck over the hill. It took a fence, two hats, and most of a barn. Puck held his story inside his coat with both hands.\n\n“You can’t have it,” he told the wind.\n\nThe wind took his hat instead. Puck ran after it, down the hill and through a ditch. At the bottom, he needed one hand for the hat.\n\nHe caught it on the third try.",
  },
];
