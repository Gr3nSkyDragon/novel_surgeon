import { MORE_STRUCTURES } from "./moreStructures";
import { outlineText, type Outline } from "./outlinePlan";

/** Universal first, then by genre. */
export const STRUCTURE_GROUPS = ["Universal", "Journeys", "Character Arcs", "Romance", "Mystery and Thriller", "Fantasy and Science Fiction", "Horror", "Comedy and Coming-of-Age", "Unusual Shapes", "Serials", "Yours"] as const;
export type StructureGroup = (typeof STRUCTURE_GROUPS)[number];

/**
 * Story structures to start an outline from: a chapter for each beat, with what
 * usually happens there as its synopsis. Its scenes are left to the writer.
 * The descriptions are Novel Surgeon's own words; whose structure each one is
 * is said in `by` (and in the README's credits).
 */
export type Structure = { id: string; name: string; by?: string; group: StructureGroup; acts: { title: string; beats: [name: string, about: string][] }[]; /** Its turning points, and about how far into the book each falls, in percent of its words. Rules of thumb. */ turns: [name: string, at: number][] };

export const STRUCTURES: Structure[] = [
  {
    id: "three-act",
    name: "Three-Act Structure",
    by: "the classic shape",
    group: "Universal",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Hook", "Open on a moment that shows who this is about and gives a reason to read on."],
          ["The Inciting Incident", "Something happens that upsets the hero’s ordinary life and won’t be ignored."],
          ["The First Plot Point", "The hero commits. From here there is no going back to how things were."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Rising Action", "The hero goes after what they want, and each attempt makes things harder."],
          ["The First Pinch Point", "A reminder of how strong the opposition is, and what it will cost."],
          ["The Midpoint", "A win, a loss or a discovery changes what the story is about."],
          ["The Second Pinch Point", "The pressure closes in, and allies or plans start to fail."],
          ["The Second Plot Point", "The lowest moment, and the last piece the hero needs to face the end."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The Final Push", "The hero gathers what is left and goes to meet the problem head on."],
          ["The Climax", "The central conflict is decided, by something the hero does."],
          ["The Resolution", "What the new normal looks like, and what it cost to get there."],
        ],
      },
    ],
    turns: [["The Inciting Incident", 12], ["The First Plot Point", 25], ["The First Pinch Point", 37], ["The Midpoint", 50], ["The Second Pinch Point", 62], ["The Second Plot Point", 75], ["The Climax", 90]],
  },
  {
    id: "freytags-pyramid",
    name: "Freytag’s Pyramid",
    by: "Gustav Freytag",
    group: "Universal",
    acts: [
      {
        title: "Act One: Exposition",
        beats: [
          ["The World at Rest", "Who and where, and the balance that is about to be lost."],
          ["The Exciting Force", "An event or a decision sets the conflict going."],
        ],
      },
      {
        title: "Act Two: Rising Action",
        beats: [
          ["The First Complication", "The hero acts, and what stands against them shows itself."],
          ["The Stakes Climb", "Each step costs more than the last, and leaves fewer ways out."],
        ],
      },
      {
        title: "Act Three: Climax",
        beats: [
          ["The Climax", "The top of the pyramid: the struggle is at its height, and fortunes turn."],
          ["The Tragic Force", "What was done at the height starts to work against the one who did it."],
        ],
      },
      {
        title: "Act Four: Falling Action",
        beats: [
          ["The Fall", "The consequences come, one bringing on the next."],
          ["The Force of Last Suspense", "For a moment it looks as if the end could still be escaped."],
        ],
      },
      {
        title: "Act Five: Denouement",
        beats: [
          ["The Catastrophe", "The conflict ends for good. In a tragedy, with the hero’s ruin; in a comedy, with their happiness."],
          ["The New Balance", "What is left, and who has to live with it."],
        ],
      },
    ],
    turns: [["The Exciting Force", 12], ["The Climax", 50], ["The Force of Last Suspense", 80], ["The Catastrophe", 90]],
  },
  {
    id: "save-the-cat",
    name: "Save the Cat",
    by: "Blake Snyder’s beat sheet",
    group: "Universal",
    acts: [
      {
        title: "Act One",
        beats: [
          ["Opening Image", "A snapshot of the hero and their world before anything changes."],
          ["Theme Stated", "Someone says, in passing, what the hero will have to learn. They don’t hear it yet."],
          ["Setup", "The hero’s life, the people in it, and everything that needs fixing."],
          ["Catalyst", "The event that knocks that life off course."],
          ["Debate", "Should they go? The hero hesitates, prepares or refuses."],
        ],
      },
      {
        title: "Act Two",
        beats: [
          ["Break into Two", "The hero chooses to step into a new and different world."],
          ["B Story", "A new person or relationship arrives, the one that will carry the theme."],
          ["Fun and Games", "The promise of the premise: what readers picked the book up for."],
          ["Midpoint", "A false victory or a false defeat. The stakes go up and the clock starts."],
          ["Bad Guys Close In", "Trouble tightens from outside, and doubt from within."],
          ["All Is Lost", "The worst happens. Something, or someone, is gone for good."],
          ["Dark Night of the Soul", "The hero sits with the loss, and finally sees what was wrong."],
        ],
      },
      {
        title: "Act Three",
        beats: [
          ["Break into Three", "The answer comes, from the B story and the lesson learned."],
          ["Finale", "The hero puts it to work, and the old world is made new."],
          ["Final Image", "The opening snapshot again, changed."],
        ],
      },
    ],
    turns: [["Catalyst", 10], ["Break into Two", 20], ["Midpoint", 50], ["All Is Lost", 75], ["Break into Three", 80]],
  },
  {
    id: "heros-journey",
    name: "The Hero’s Journey",
    by: "Joseph Campbell, in Christopher Vogler’s twelve stages",
    group: "Journeys",
    acts: [
      {
        title: "Act One: Departure",
        beats: [
          ["The Ordinary World", "The hero at home, with something missing."],
          ["The Call to Adventure", "A challenge, a message or a loss asks them to leave."],
          ["Refusal of the Call", "Fear or duty holds them back."],
          ["Meeting the Mentor", "Someone gives them advice, a gift or the push they need."],
          ["Crossing the Threshold", "They leave the world they know behind."],
        ],
      },
      {
        title: "Act Two: Initiation",
        beats: [
          ["Tests, Allies and Enemies", "The hero learns the new world’s rules, and who can be trusted."],
          ["Approach to the Inmost Cave", "Getting ready for the place, or the truth, they fear most."],
          ["The Ordeal", "A brush with death, or something as final. Part of who they were doesn’t come back."],
          ["The Reward", "They take what they came for, and have a moment to feel it."],
        ],
      },
      {
        title: "Act Three: Return",
        beats: [
          ["The Road Back", "The way home is not safe. What they did follows them."],
          ["The Resurrection", "One last and greatest test, passed only by who they have become."],
          ["Return with the Elixir", "Home again, with something that heals the world they left."],
        ],
      },
    ],
    turns: [["The Call to Adventure", 10], ["Crossing the Threshold", 25], ["The Ordeal", 50], ["The Road Back", 75], ["The Resurrection", 90]],
  },
  {
    id: "seven-point",
    name: "Seven-Point Structure",
    by: "popularized by Dan Wells",
    group: "Universal",
    acts: [
      {
        title: "Act One: Beginning",
        beats: [
          ["The Hook", "The hero as the opposite of who they will be at the end."],
          ["First Plot Turn", "Something new brings the conflict in and sets the hero moving."],
        ],
      },
      {
        title: "Act Two: Middle",
        beats: [
          ["First Pinch", "Pressure that forces the hero to act."],
          ["The Midpoint", "The hero stops reacting and starts to take charge."],
          ["Second Pinch", "The worst pressure of all: help is gone and the plan has failed."],
        ],
      },
      {
        title: "Act Three: End",
        beats: [
          ["Second Plot Turn", "The hero finds the last thing they need to win."],
          ["The Resolution", "The conflict is settled, and the hero is who they were meant to become."],
        ],
      },
    ],
    turns: [["First Plot Turn", 25], ["First Pinch", 37], ["The Midpoint", 50], ["Second Pinch", 62], ["Second Plot Turn", 75]],
  },
  {
    id: "story-circle",
    name: "The Story Circle",
    by: "Dan Harmon",
    group: "Universal",
    acts: [
      {
        title: "Part One: The Familiar World",
        beats: [
          ["You", "Someone in their zone of comfort."],
          ["Need", "But they want something."],
          ["Go", "They step into an unfamiliar situation."],
        ],
      },
      {
        title: "Part Two: The Unfamiliar World",
        beats: [
          ["Search", "They adapt to it, the hard way."],
          ["Find", "They get what they wanted."],
          ["Take", "And pay a heavy price for it."],
        ],
      },
      {
        title: "Part Three: Home Again",
        beats: [
          ["Return", "They go back to where they started."],
          ["Change", "And they are not who they were."],
        ],
      },
    ],
    turns: [["Need", 12], ["Go", 25], ["Search", 37], ["Find", 50], ["Take", 62], ["Return", 75], ["Change", 87]],
  },
  {
    id: "romancing-the-beat",
    name: "Romancing the Beat",
    by: "Gwen Hayes",
    group: "Romance",
    acts: [
      {
        title: "Part One: Setup",
        beats: [
          ["Meet the First Lead", "Who they are, and the wound that keeps love out."],
          ["Meet the Second Lead", "The same for the other half, who is just as guarded."],
          ["The Meet Cute", "They meet, or meet again, and something sparks."],
          ["No Way", "Each has a good reason why this will never happen."],
          ["Thrown Together", "The plot ties them to each other, like it or not."],
        ],
      },
      {
        title: "Part Two: Falling in Love",
        beats: [
          ["No Way, Again", "They argue against it once more, with less conviction."],
          ["A First Inkling", "Maybe there is more to this person."],
          ["Deepening Desire", "They let each other closer, a wall at a time."],
          ["Maybe This Could Work", "Hope, and the first plans made for two."],
          ["The Midpoint of Love", "A high point of closeness. For now, all the walls are down."],
        ],
      },
      {
        title: "Part Three: Retreating from Love",
        beats: [
          ["A First Doubt", "The old wound speaks up."],
          ["Deepening Doubt", "The fear finds its evidence."],
          ["The Retreat", "One or both start to pull away."],
          ["Shields Up", "They choose the safety of being alone."],
          ["The Breakup", "It ends, for the very reason they feared."],
        ],
      },
      {
        title: "Part Four: Fighting for Love",
        beats: [
          ["The Dark Night", "Life without the other, and it is worse than being hurt."],
          ["Waking Up", "They see the wound for what it is, and let it go."],
          ["The Grand Gesture", "Someone risks everything to say so."],
          ["Whole-Hearted", "Together, as people who can love and be loved."],
          ["Epilogue", "A glimpse of the happiness that lasts."],
        ],
      },
    ],
    turns: [["The Meet Cute", 10], ["Thrown Together", 25], ["The Midpoint of Love", 50], ["The Breakup", 75], ["The Grand Gesture", 90]],
  },
  {
    id: "story-spine",
    name: "The Story Spine",
    by: "Kenn Adams",
    group: "Universal",
    acts: [
      {
        title: "The Beginning",
        beats: [
          ["Once Upon a Time", "Who this is about, and the world they live in."],
          ["Every Day", "How things usually go there, and what it costs them that nothing changes."],
        ],
      },
      {
        title: "The Event",
        beats: [["But One Day", "Something breaks the routine, and there is no carrying on as before."]],
      },
      {
        title: "The Middle",
        beats: [
          ["Because of That", "What they do about it, and what that sets off."],
          ["Because of That, Again", "The trouble that follows, larger than the last and caused by it."],
          ["And Because of That", "The consequences run out of room. Only one thing is left to try."],
        ],
      },
      {
        title: "The Climax",
        beats: [["Until Finally", "They face what the whole story has been leading to, and win or lose."]],
      },
      {
        title: "The End",
        beats: [["And Ever Since Then", "How they live now, and what every day looks like from here."]],
      },
    ],
    turns: [["But One Day", 20], ["Because of That, Again", 50], ["Until Finally", 80]],
  },
  ...MORE_STRUCTURES,
];

/** The structures under their headings, for choosing one. */
export const structuresByGroup = STRUCTURE_GROUPS.map((group) => ({ group, structures: STRUCTURES.filter((structure) => structure.group === group) })).filter(({ structures }) => structures.length);

export const structureById = (id: string) => STRUCTURES.find((structure) => structure.id === id);

export const beatCount = (structure: Structure) => structure.acts.reduce((sum, act) => sum + act.beats.length, 0);

export const structureOutline = (structure: Structure): Outline =>
  structure.acts.map((act) => ({ title: act.title, chapters: act.beats.map(([name, about]) => ({ title: name, synopsis: about, beats: [] })) }));

/** A structure as an outline to read, change and lay out. Reads back with parseOutline. */
export const structureText = (structure: Structure): string => outlineText(structureOutline(structure));
