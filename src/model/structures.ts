import { kept, t } from "../i18n";
import { MORE_STRUCTURES } from "./moreStructures";
import { outlineText, type Outline } from "./outlinePlan";

/** Universal first, then by genre. */
export const STRUCTURE_GROUPS = [kept("Universal"), kept("Journeys"), kept("Character Arcs"), kept("Romance"), kept("Mystery and Thriller"), kept("Fantasy and Science Fiction"), kept("Horror"), kept("Comedy and Coming-of-Age"), kept("Unusual Shapes"), kept("Serials"), kept("Yours")] as const;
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
    name: t("Three-Act Structure"),
    by: t("the classic shape"),
    group: "Universal",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Hook"), t("Open on a moment that shows who this is about and gives a reason to read on.")],
          [t("The Inciting Incident"), t("Something happens that upsets the hero’s ordinary life and won’t be ignored.")],
          [t("The First Plot Point"), t("The hero commits. From here there is no going back to how things were.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Rising Action"), t("The hero goes after what they want, and each attempt makes things harder.")],
          [t("The First Pinch Point"), t("A reminder of how strong the opposition is, and what it will cost.")],
          [t("The Midpoint"), t("A win, a loss or a discovery changes what the story is about.")],
          [t("The Second Pinch Point"), t("The pressure closes in, and allies or plans start to fail.")],
          [t("The Second Plot Point"), t("The lowest moment, and the last piece the hero needs to face the end.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The Final Push"), t("The hero gathers what is left and goes to meet the problem head on.")],
          [t("The Climax"), t("The central conflict is decided, by something the hero does.")],
          [t("The Resolution"), t("What the new normal looks like, and what it cost to get there.")],
        ],
      },
    ],
    turns: [[t("The Inciting Incident"), 12], [t("The First Plot Point"), 25], [t("The First Pinch Point"), 37], [t("The Midpoint"), 50], [t("The Second Pinch Point"), 62], [t("The Second Plot Point"), 75], [t("The Climax"), 90]],
  },
  {
    id: "freytags-pyramid",
    name: t("Freytag’s Pyramid"),
    by: t("Gustav Freytag"),
    group: "Universal",
    acts: [
      {
        title: t("Act One: Exposition"),
        beats: [
          [t("The World at Rest"), t("Who and where, and the balance that is about to be lost.")],
          [t("The Exciting Force"), t("An event or a decision sets the conflict going.")],
        ],
      },
      {
        title: t("Act Two: Rising Action"),
        beats: [
          [t("The First Complication"), t("The hero acts, and what stands against them shows itself.")],
          [t("The Stakes Climb"), t("Each step costs more than the last, and leaves fewer ways out.")],
        ],
      },
      {
        title: t("Act Three: Climax"),
        beats: [
          [t("The Climax"), t("The top of the pyramid: the struggle is at its height, and fortunes turn.")],
          [t("The Tragic Force"), t("What was done at the height starts to work against the one who did it.")],
        ],
      },
      {
        title: t("Act Four: Falling Action"),
        beats: [
          [t("The Fall"), t("The consequences come, one bringing on the next.")],
          [t("The Force of Last Suspense"), t("For a moment it looks as if the end could still be escaped.")],
        ],
      },
      {
        title: t("Act Five: Denouement"),
        beats: [
          [t("The Catastrophe"), t("The conflict ends for good. In a tragedy, with the hero’s ruin; in a comedy, with their happiness.")],
          [t("The New Balance"), t("What is left, and who has to live with it.")],
        ],
      },
    ],
    turns: [[t("The Exciting Force"), 12], [t("The Climax"), 50], [t("The Force of Last Suspense"), 80], [t("The Catastrophe"), 90]],
  },
  {
    id: "save-the-cat",
    name: t("Save the Cat"),
    by: t("Blake Snyder’s beat sheet"),
    group: "Universal",
    acts: [
      {
        title: t("Act One"),
        beats: [
          [t("Opening Image"), t("A snapshot of the hero and their world before anything changes.")],
          [t("Theme Stated"), t("Someone says, in passing, what the hero will have to learn. They don’t hear it yet.")],
          [t("Setup"), t("The hero’s life, the people in it, and everything that needs fixing.")],
          [t("Catalyst"), t("The event that knocks that life off course.")],
          [t("Debate"), t("Should they go? The hero hesitates, prepares or refuses.")],
        ],
      },
      {
        title: t("Act Two"),
        beats: [
          [t("Break into Two"), t("The hero chooses to step into a new and different world.")],
          ["B Story", t("A new person or relationship arrives, the one that will carry the theme.")],
          [t("Fun and Games"), t("The promise of the premise: what readers picked the book up for.")],
          [t("Midpoint"), t("A false victory or a false defeat. The stakes go up and the clock starts.")],
          [t("Bad Guys Close In"), t("Trouble tightens from outside, and doubt from within.")],
          [t("All Is Lost"), t("The worst happens. Something, or someone, is gone for good.")],
          [t("Dark Night of the Soul"), t("The hero sits with the loss, and finally sees what was wrong.")],
        ],
      },
      {
        title: t("Act Three"),
        beats: [
          [t("Break into Three"), t("The answer comes, from the B story and the lesson learned.")],
          [t("Finale"), t("The hero puts it to work, and the old world is made new.")],
          [t("Final Image"), t("The opening snapshot again, changed.")],
        ],
      },
    ],
    turns: [[t("Catalyst"), 10], [t("Break into Two"), 20], [t("Midpoint"), 50], [t("All Is Lost"), 75], [t("Break into Three"), 80]],
  },
  {
    id: "heros-journey",
    name: t("The Hero’s Journey"),
    by: t("Joseph Campbell, in Christopher Vogler’s twelve stages"),
    group: "Journeys",
    acts: [
      {
        title: t("Act One: Departure"),
        beats: [
          [t("The Ordinary World"), t("The hero at home, with something missing.")],
          [t("The Call to Adventure"), t("A challenge, a message or a loss asks them to leave.")],
          [t("Refusal of the Call"), t("Fear or duty holds them back.")],
          [t("Meeting the Mentor"), t("Someone gives them advice, a gift or the push they need.")],
          [t("Crossing the Threshold"), t("They leave the world they know behind.")],
        ],
      },
      {
        title: t("Act Two: Initiation"),
        beats: [
          [t("Tests, Allies and Enemies"), t("The hero learns the new world’s rules, and who can be trusted.")],
          [t("Approach to the Inmost Cave"), t("Getting ready for the place, or the truth, they fear most.")],
          [t("The Ordeal"), t("A brush with death, or something as final. Part of who they were doesn’t come back.")],
          [t("The Reward"), t("They take what they came for, and have a moment to feel it.")],
        ],
      },
      {
        title: t("Act Three: Return"),
        beats: [
          [t("The Road Back"), t("The way home is not safe. What they did follows them.")],
          [t("The Resurrection"), t("One last and greatest test, passed only by who they have become.")],
          [t("Return with the Elixir"), t("Home again, with something that heals the world they left.")],
        ],
      },
    ],
    turns: [[t("The Call to Adventure"), 10], [t("Crossing the Threshold"), 25], [t("The Ordeal"), 50], [t("The Road Back"), 75], [t("The Resurrection"), 90]],
  },
  {
    id: "seven-point",
    name: t("Seven-Point Structure"),
    by: t("popularized by Dan Wells"),
    group: "Universal",
    acts: [
      {
        title: t("Act One: Beginning"),
        beats: [
          [t("The Hook"), t("The hero as the opposite of who they will be at the end.")],
          [t("First Plot Turn"), t("Something new brings the conflict in and sets the hero moving.")],
        ],
      },
      {
        title: t("Act Two: Middle"),
        beats: [
          [t("First Pinch"), t("Pressure that forces the hero to act.")],
          [t("The Midpoint"), t("The hero stops reacting and starts to take charge.")],
          [t("Second Pinch"), t("The worst pressure of all: help is gone and the plan has failed.")],
        ],
      },
      {
        title: t("Act Three: End"),
        beats: [
          [t("Second Plot Turn"), t("The hero finds the last thing they need to win.")],
          [t("The Resolution"), t("The conflict is settled, and the hero is who they were meant to become.")],
        ],
      },
    ],
    turns: [[t("First Plot Turn"), 25], [t("First Pinch"), 37], [t("The Midpoint"), 50], [t("Second Pinch"), 62], [t("Second Plot Turn"), 75]],
  },
  {
    id: "story-circle",
    name: t("The Story Circle"),
    by: t("Dan Harmon"),
    group: "Universal",
    acts: [
      {
        title: t("Part One: The Familiar World"),
        beats: [
          [t("You"), t("Someone in their zone of comfort.")],
          [t("Need"), t("But they want something.")],
          [t("Go"), t("They step into an unfamiliar situation.")],
        ],
      },
      {
        title: t("Part Two: The Unfamiliar World"),
        beats: [
          [t("Search"), t("They adapt to it, the hard way.")],
          [t("Find"), t("They get what they wanted.")],
          [t("Take"), t("And pay a heavy price for it.")],
        ],
      },
      {
        title: t("Part Three: Home Again"),
        beats: [
          [t("Return"), t("They go back to where they started.")],
          [t("Change"), t("And they are not who they were.")],
        ],
      },
    ],
    turns: [[t("Need"), 12], [t("Go"), 25], [t("Search"), 37], [t("Find"), 50], [t("Take"), 62], [t("Return"), 75], [t("Change"), 87]],
  },
  {
    id: "romancing-the-beat",
    name: t("Romancing the Beat"),
    by: t("Gwen Hayes"),
    group: "Romance",
    acts: [
      {
        title: t("Part One: Setup"),
        beats: [
          [t("Meet the First Lead"), t("Who they are, and the wound that keeps love out.")],
          [t("Meet the Second Lead"), t("The same for the other half, who is just as guarded.")],
          [t("The Meet Cute"), t("They meet, or meet again, and something sparks.")],
          [t("No Way"), t("Each has a good reason why this will never happen.")],
          [t("Thrown Together"), t("The plot ties them to each other, like it or not.")],
        ],
      },
      {
        title: t("Part Two: Falling in Love"),
        beats: [
          [t("No Way, Again"), t("They argue against it once more, with less conviction.")],
          ["A First Inkling", t("Maybe there is more to this person.")],
          [t("Deepening Desire"), t("They let each other closer, a wall at a time.")],
          [t("Maybe This Could Work"), t("Hope, and the first plans made for two.")],
          [t("The Midpoint of Love"), t("A high point of closeness. For now, all the walls are down.")],
        ],
      },
      {
        title: t("Part Three: Retreating from Love"),
        beats: [
          ["A First Doubt", t("The old wound speaks up.")],
          [t("Deepening Doubt"), t("The fear finds its evidence.")],
          [t("The Retreat"), t("One or both start to pull away.")],
          [t("Shields Up"), t("They choose the safety of being alone.")],
          [t("The Breakup"), t("It ends, for the very reason they feared.")],
        ],
      },
      {
        title: t("Part Four: Fighting for Love"),
        beats: [
          [t("The Dark Night"), t("Life without the other, and it is worse than being hurt.")],
          [t("Waking Up"), t("They see the wound for what it is, and let it go.")],
          [t("The Grand Gesture"), t("Someone risks everything to say so.")],
          [t("Whole-Hearted"), t("Together, as people who can love and be loved.")],
          [t("Epilogue"), t("A glimpse of the happiness that lasts.")],
        ],
      },
    ],
    turns: [[t("The Meet Cute"), 10], [t("Thrown Together"), 25], [t("The Midpoint of Love"), 50], [t("The Breakup"), 75], [t("The Grand Gesture"), 90]],
  },
  {
    id: "story-spine",
    name: t("The Story Spine"),
    by: t("Kenn Adams"),
    group: "Universal",
    acts: [
      {
        title: t("The Beginning"),
        beats: [
          [t("Once Upon a Time"), t("Who this is about, and the world they live in.")],
          [t("Every Day"), t("How things usually go there, and what it costs them that nothing changes.")],
        ],
      },
      {
        title: t("The Event"),
        beats: [[t("But One Day"), t("Something breaks the routine, and there is no carrying on as before.")]],
      },
      {
        title: t("The Middle"),
        beats: [
          [t("Because of That"), t("What they do about it, and what that sets off.")],
          [t("Because of That, Again"), t("The trouble that follows, larger than the last and caused by it.")],
          [t("And Because of That"), t("The consequences run out of room. Only one thing is left to try.")],
        ],
      },
      {
        title: t("The Climax"),
        beats: [[t("Until Finally"), t("They face what the whole story has been leading to, and win or lose.")]],
      },
      {
        title: t("The End"),
        beats: [[t("And Ever Since Then"), t("How they live now, and what every day looks like from here.")]],
      },
    ],
    turns: [[t("But One Day"), 20], [t("Because of That, Again"), 50], [t("Until Finally"), 80]],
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
