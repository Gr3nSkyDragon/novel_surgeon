import { t } from "../i18n";
import type { Structure } from "./structures";

/** More structures, by the shape of the plot, the arc of its hero, and genre. Those with no `by` are common shapes, not one person’s. */
export const MORE_STRUCTURES: Structure[] = [
  {
    id: "fichtean-curve",
    name: t("Fichtean Curve"),
    by: t("described by John Gardner"),
    group: "Universal",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Opening Crisis"), t("Start in the middle of a crisis already underway, and show who the protagonist is by how they react under pressure.")],
          [t("Breather"), t("A short lull where backstory and character come out through action and dialogue.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Complication"), t("The first crisis turns into a bigger problem, and new opponents or obstacles appear.")],
          [t("Escalation"), t("The stakes jump and the protagonist’s first strategies fail.")],
          [t("Personal Stakes"), t("The conflict turns personal: someone they care about is threatened, or their beliefs are challenged.")],
          [t("All-Out"), t("The opposing force attacks at full strength, often with a major loss.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Climactic Crisis"), t("The final confrontation, won with everything learned across the earlier crises.")],
          [t("Quick Resolution"), t("A brief aftermath. Once the tension breaks, the story ends quickly.")],
        ],
      },
    ],
    turns: [[t("Complication"), 25], [t("Escalation"), 40], [t("Personal Stakes"), 55], [t("All-Out"), 70], [t("Climactic Crisis"), 85]],
  },
  {
    id: "four-act",
    name: t("Four-Act Structure"),
    by: t("common in television"),
    group: "Universal",
    acts: [
      {
        title: t("Part One: Setup"),
        beats: [
          [t("Setup"), t("Introduce the protagonist, their world, and what is missing.")],
          [t("Inciting Incident"), t("An event upsets the balance and poses the story’s question.")],
        ],
      },
      {
        title: t("Part Two: Response"),
        beats: [
          [t("First Act Turn"), t("The protagonist is pushed or chooses into the main conflict.")],
          [t("Rising Complications"), t("They react to the new situation and try old solutions that stop working.")],
          [t("Midpoint Reversal"), t("A revelation or reversal changes the goal or the stakes, and the protagonist starts acting instead of reacting.")],
        ],
      },
      {
        title: t("Part Three: Attack"),
        beats: [
          [t("Escalation"), t("They go on the offensive, and the opposition pushes back harder.")],
          [t("Crisis"), t("Plans collapse and the protagonist faces a hard choice.")],
        ],
      },
      {
        title: t("Part Four: Resolution"),
        beats: [
          [t("Climax"), t("The final confrontation decides the story’s question.")],
          [t("Resolution"), t("The aftermath and the new balance.")],
        ],
      },
    ],
    turns: [[t("Inciting Incident"), 12], [t("First Act Turn"), 25], [t("Midpoint Reversal"), 50], [t("Crisis"), 75], [t("Climax"), 90]],
  },
  {
    id: "kishotenketsu",
    name: t("Kishōtenketsu"),
    by: t("the East Asian four-part form"),
    group: "Unusual Shapes",
    acts: [
      {
        title: t("Part One: Introduction"),
        beats: [
          [t("Ki"), t("Introduce the characters, place, and situation without setting up a conflict.")],
        ],
      },
      {
        title: t("Part Two: Development"),
        beats: [
          [t("Shō"), t("Develop the situation further, deepening the characters and their relationships.")],
        ],
      },
      {
        title: t("Part Three: Twist"),
        beats: [
          [t("Ten"), t("Bring in an unexpected element, shift in perspective, or surprise that recontextualizes what came before.")],
        ],
      },
      {
        title: t("Part Four: Conclusion"),
        beats: [
          [t("Ketsu"), t("Reconcile the twist with the earlier parts, showing how they fit together and what it means.")],
        ],
      },
    ],
    turns: [[t("Shō"), 20], [t("Ten"), 60], [t("Ketsu"), 85]],
  },
  {
    id: "27-chapter",
    name: "27-Chapter Method",
    by: t("Kat O’Keeffe"),
    group: "Universal",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Introduction"), t("The hero in their normal life, before anything changes.")],
          [t("Inciting Incident"), t("Something disrupts that life and can’t be ignored.")],
          [t("Immediate Fallout"), t("The first shock of it, and what it has already changed.")],
          [t("Reaction"), t("The hero takes in what happened and what it means for them.")],
          [t("Action"), t("They decide to do something about it, and try.")],
          [t("Consequence"), t("What they did makes a new problem.")],
          [t("Pressure"), t("The new problem closes in.")],
          [t("The Pinch"), t("A twist shows how strong the opposition is.")],
          [t("The Push"), t("The hero is pushed out of the old life for good.")],
        ],
      },
      {
        title: t("Act Two: Conflict"),
        beats: [
          [t("The New World"), t("Unfamiliar ground, with rules the hero doesn’t know.")],
          [t("Fun and Games"), t("The premise gives readers what they came for.")],
          [t("The Old Contrast"), t("How far this is from the life they left.")],
          [t("The Build-Up"), t("Secrets, plans, and struggles gather toward something.")],
          [t("The Midpoint"), t("A discovery or reversal changes what the story is about.")],
          [t("The Reversal"), t("The hero’s understanding of the fight is turned over.")],
          [t("Second Reaction"), t("They reckon with what they now know.")],
          [t("Second Action"), t("They stop reacting and go on the attack.")],
          [t("Dedication"), t("They commit, whatever it costs.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Trials"), t("The attack meets its hardest resistance.")],
          [t("The Second Pinch"), t("A twist turns the plan against them.")],
          [t("The Darkest Moment"), t("All seems lost, and the hero is alone with it.")],
          [t("The Power Within"), t("They find the strength or the truth to go on.")],
          [t("The Rally"), t("They gather who and what is left.")],
          [t("Convergence"), t("Every storyline comes together in one place.")],
          [t("The Battle"), t("The last fight begins.")],
          [t("The Climax"), t("The central conflict is decided.")],
          [t("The Resolution"), t("What the changed world looks like, and who the hero is in it.")],
        ],
      },
    ],
    turns: [[t("Inciting Incident"), 5], [t("The Push"), 30], [t("The Midpoint"), 50], [t("The Darkest Moment"), 75], [t("The Climax"), 93]],
  },
  {
    id: "pulp-formula",
    name: t("Pulp Formula"),
    by: t("Lester Dent"),
    group: "Universal",
    acts: [
      {
        title: t("Part One: Trouble"),
        beats: [
          [t("Trouble at Once"), t("The hero is in trouble from the first line, with a mystery or a menace behind it.")],
          [t("The Cast in Action"), t("The hero fights back, and everyone who matters arrives doing something.")],
          [t("The First Twist"), t("A physical fight, and a surprise that turns the plot.")],
        ],
      },
      {
        title: t("Part Two: More Trouble"),
        beats: [
          [t("More Grief"), t("The trouble doubles, and the hero struggles on.")],
          [t("The Second Twist"), t("Another fight, and another surprise.")],
        ],
      },
      {
        title: t("Part Three: Headway"),
        beats: [
          [t("Headway"), t("The hero corners a villain, or learns something that matters.")],
          [t("The Third Twist"), t("It goes badly wrong, and the hero is worse off than ever.")],
        ],
      },
      {
        title: t("Part Four: The Way Out"),
        beats: [
          [t("Buried in Trouble"), t("No escape is left that anyone can see.")],
          [t("By Their Own Skill"), t("The hero gets out by what they alone can do.")],
          [t("The Final Twist"), t("The mystery is solved, with one last surprise.")],
          [t("The Snapper"), t("A closing line that lands.")],
        ],
      },
    ],
    turns: [[t("The First Twist"), 22], [t("The Second Twist"), 47], [t("The Third Twist"), 72], [t("The Final Twist"), 93]],
  },
  {
    id: "heroines-journey",
    name: t("The Heroine’s Journey"),
    by: t("Maureen Murdock"),
    group: "Journeys",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Separation from the Feminine"), t("The heroine distances herself from the feminine and from the mother figure.")],
          [t("Identification with the Masculine"), t("She identifies with masculine values and finds a mentor.")],
          [t("Road of Trials"), t("She meets trials and challenges myths about women’s limits.")],
        ],
      },
      {
        title: t("Act Two: The Way Down"),
        beats: [
          [t("Illusory Boon of Success"), t("She achieves outward success but feels empty.")],
          [t("Strong Women Can Say No"), t("Awakening: she recognizes the emptiness and begins to say no.")],
          [t("Descent to the Goddess"), t("A descent inward, often through loss or depression, to find lost parts of herself.")],
          [t("Yearning to Reconnect"), t("She seeks to reconnect with feminine strength and intuition.")],
          [t("Healing the Mother/Daughter Split"), t("She heals old wounds and restores bonds with her community.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Healing the Wounded Masculine"), t("She integrates her inner masculine with heart.")],
          [t("Integration"), t("She balances all parts of herself and becomes whole.")],
        ],
      },
    ],
    turns: [[t("Road of Trials"), 20], [t("Illusory Boon of Success"), 35], [t("Descent to the Goddess"), 50], [t("Healing the Mother/Daughter Split"), 70], [t("Integration"), 90]],
  },
  {
    id: "virgins-promise",
    name: t("The Virgin’s Promise"),
    by: t("Kim Hudson"),
    group: "Journeys",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Dependent World"), t("The protagonist depends on their community, whose expectations clash with their dreams.")],
          [t("Price of Conformity"), t("They try to conform and suppress their true self.")],
          [t("Opportunity to Shine"), t("Something lets them express their true self, usually in secret.")],
          [t("Dress the Part"), t("They acknowledge the true self by dressing or acting the part.")],
        ],
      },
      {
        title: t("Act Two: Two Lives"),
        beats: [
          [t("Secret World"), t("They practice being themselves in secret while appeasing the community.")],
          [t("No Longer Fits Her World"), t("Growing confidence makes the old role impossible to keep.")],
          [t("Caught Shining"), t("The secret and dependent worlds collide, bringing shame or exile.")],
          [t("Gives Up What Kept Her Stuck"), t("Clarity lets them give up what held them back.")],
          [t("Kingdom in Chaos"), t("Those who depended on them are thrown into chaos.")],
          [t("Wanders in the Wilderness"), t("Conviction is tested by doubt and loss of community.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Chooses Her Light"), t("They choose to be true to themselves regardless of consequences.")],
          [t("The Reordering"), t("They reconnect with the community in a new role.")],
          [t("The Kingdom Is Brighter"), t("The community changes for the better because of their growth.")],
        ],
      },
    ],
    turns: [[t("Opportunity to Shine"), 15], [t("Secret World"), 28], [t("Caught Shining"), 50], [t("Wanders in the Wilderness"), 70], [t("Chooses Her Light"), 80], [t("The Reordering"), 88]],
  },
  {
    id: "frame-narrative",
    name: t("Frame Narrative"),
    group: "Unusual Shapes",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Outer Opening"), t("Set up the framing situation: a narrator, a found manuscript, a gathering, or a listener.")],
          [t("Reason for Telling"), t("Establish why the inner story is being told and what is at stake for the teller.")],
        ],
      },
      {
        title: t("Act Two: The Inner Story"),
        beats: [
          [t("Entry into the Inner Story"), t("Move into the inner story, marking the shift in voice or time.")],
          [t("Inner Story Rising"), t("The inner story develops its own conflict.")],
          [t("Frame Interruptions"), t("Return briefly to the outer frame to add tension, doubt, or context.")],
          [t("Inner Climax"), t("The inner story reaches its turning point.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Return to the Frame"), t("Come back to the outer story and show how the telling affected the listeners or narrator.")],
          [t("Outer Resolution"), t("Resolve the framing situation, often with a twist about who was telling the truth.")],
        ],
      },
    ],
    turns: [[t("Entry into the Inner Story"), 10], [t("Frame Interruptions"), 50], [t("Inner Climax"), 80], [t("Return to the Frame"), 88]],
  },
  {
    id: "conflicting-accounts",
    name: t("Conflicting Accounts"),
    by: t("after Rashomon"),
    group: "Unusual Shapes",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Event"), t("Establish that a central event happened, without showing the full truth.")],
          [t("First Account"), t("One character tells their version, shaped by their interests.")],
        ],
      },
      {
        title: t("Act Two: The Accounts"),
        beats: [
          [t("Second Account"), t("Another character’s version contradicts the first in key details.")],
          [t("Third Account"), t("A further version adds new contradictions or motives.")],
          [t("Outside Witness"), t("A bystander or investigator offers a version that seems more neutral.")],
          [t("Cracks in Each Version"), t("Details reveal what each narrator gains from their version.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The Reader’s Judgment"), t("Leave the truth open, or reveal it through a final account or piece of evidence.")],
          [t("Aftermath"), t("Show the consequences of what people choose to believe.")],
        ],
      },
    ],
    turns: [[t("First Account"), 12], [t("Second Account"), 30], [t("Third Account"), 48], [t("Outside Witness"), 62], [t("Cracks in Each Version"), 75], [t("The Reader’s Judgment"), 88]],
  },
  {
    id: "positive-change-arc",
    name: t("Positive Change Arc"),
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Lie"), t("Show the character living by a false belief.")],
          [t("Want and Need"), t("Establish an outer goal and the inner need that conflicts with it.")],
          [t("Inciting Event"), t("An event challenges the Lie.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("First Act Turn"), t("They commit to pursuing the goal.")],
          [t("Reacting"), t("They pursue the goal while still clinging to the Lie.")],
          [t("The Moment of Truth"), t("They glimpse the Truth.")],
          [t("Acting"), t("They begin acting on the Truth while still tempted by the Lie.")],
          [t("Third Act Turn"), t("A crisis forces a choice between Lie and Truth.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Climax"), t("They embrace the Truth and act on it.")],
          [t("Resolution"), t("They live in the new truth.")],
        ],
      },
    ],
    turns: [[t("Inciting Event"), 12], [t("First Act Turn"), 25], [t("The Moment of Truth"), 50], [t("Third Act Turn"), 75], [t("Climax"), 90]],
  },
  {
    id: "flat-arc",
    name: t("Flat Arc"),
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Truth Held"), t("Introduce a protagonist who already understands the Truth.")],
          ["A World Living the Lie", t("Show a world or characters stuck in a false belief.")],
          [t("Inciting Event"), t("An event draws the protagonist into the world’s problem.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Testing the Truth"), t("The protagonist’s Truth is challenged.")],
          [t("Influencing Others"), t("They begin to change those around them.")],
          [t("Midpoint"), t("A setback tests their conviction.")],
          [t("Resistance"), t("The world pushes back against change.")],
          [t("Crisis"), t("The protagonist must hold to the Truth at a cost.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Climax"), t("Their steadfastness changes the world or others.")],
          [t("Resolution"), t("The world reflects the Truth.")],
        ],
      },
    ],
    turns: [[t("Inciting Event"), 12], [t("Testing the Truth"), 25], [t("Midpoint"), 50], [t("Crisis"), 75], [t("Climax"), 90]],
  },
  {
    id: "disillusionment-arc",
    name: t("Disillusionment Arc"),
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Idealistic Lie"), t("The character believes a comforting but false ideal.")],
          [t("Inciting Event"), t("Events begin to challenge the ideal.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Pursuit"), t("They pursue a goal based on the ideal.")],
          [t("Cracks Appear"), t("Reality contradicts the ideal.")],
          [t("Midpoint Truth"), t("They glimpse the painful Truth.")],
          [t("Resistance"), t("They resist accepting it.")],
          [t("Crisis"), t("They must face the Truth.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Climax"), t("They accept the Truth.")],
          [t("Bitter Resolution"), t("They live with the painful truth, disillusioned.")],
        ],
      },
    ],
    turns: [[t("Inciting Event"), 12], [t("Pursuit"), 25], [t("Midpoint Truth"), 50], [t("Crisis"), 75], [t("Climax"), 90]],
  },
  {
    id: "fall-arc",
    name: t("Fall Arc"),
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Chance at Truth"), t("The character knows or could learn the Truth.")],
          [t("Temptation of the Lie"), t("A false belief tempts them.")],
          [t("Inciting Event"), t("An event offers a choice.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Choosing the Lie"), t("They begin to embrace the Lie.")],
          [t("Gains"), t("The Lie seems to reward them.")],
          [t("Midpoint"), t("Warning signs appear.")],
          [t("Deepening Lie"), t("They commit further to the Lie.")],
          [t("Crisis"), t("They face a final chance to turn back.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Climax"), t("They fully embrace the Lie.")],
          [t("Destruction"), t("The Lie destroys them.")],
        ],
      },
    ],
    turns: [[t("Inciting Event"), 12], [t("Choosing the Lie"), 25], [t("Midpoint"), 50], [t("Crisis"), 75], [t("Climax"), 90]],
  },
  {
    id: "corruption-arc",
    name: t("Corruption Arc"),
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Flawed Start"), t("The character has potential for good but is tempted.")],
          [t("Temptation"), t("Power or desire offers a shortcut.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("First Compromise"), t("They make a morally wrong choice.")],
          [t("Rewards"), t("The choice brings rewards.")],
          [t("Midpoint"), t("They gain more power through further compromise.")],
          [t("Losing Restraint"), t("They abandon former values.")],
          [t("Crisis"), t("A final chance to choose good.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Climax"), t("They embrace the Lie fully and triumph through it.")],
          [t("Dark Victory"), t("They succeed but are morally lost.")],
        ],
      },
    ],
    turns: [[t("Temptation"), 12], [t("First Compromise"), 25], [t("Midpoint"), 50], [t("Crisis"), 75], [t("Climax"), 90]],
  },
  {
    id: "redemption-arc",
    name: t("Redemption Arc"),
    group: "Character Arcs",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Guilty Past"), t("Introduce a character with a past wrongdoing.")],
          [t("Consequences"), t("The harm they caused is shown.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Chance to Change"), t("An opportunity or person offers a path to change.")],
          [t("Reluctance"), t("They resist changing.")],
          [t("First Good Act"), t("They do something selfless.")],
          [t("Temptation to Relapse"), t("Old habits or allies pull them back.")],
          [t("Facing the Past"), t("They confront those they harmed.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Atonement"), t("They make amends, often at great cost.")],
          [t("Redemption or Sacrifice"), t("They are redeemed, sometimes through sacrifice.")],
        ],
      },
    ],
    turns: [[t("Consequences"), 12], [t("Chance to Change"), 25], [t("First Good Act"), 50], [t("Facing the Past"), 75], [t("Atonement"), 88]],
  },
  {
    id: "enemies-to-lovers",
    name: t("Enemies to Lovers"),
    group: "Romance",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Clash on Sight"), t("Introduce both leads through a conflict that sets them against each other.")],
          [t("Lines Drawn"), t("Each decides the other is the problem, with a real reason behind the hostility.")],
          [t("Forced Together"), t("Circumstances make them work together or share space.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Sparring"), t("Sharp banter and competition reveal wit and hidden respect.")],
          [t("Glimpse Behind the Armor"), t("One sees the other’s vulnerability or good side.")],
          [t("Grudging Respect"), t("They begin to rely on each other despite themselves.")],
          [t("First Truce or Kiss"), t("A moment of closeness breaks the hostility.")],
          [t("Retreat to Old Ground"), t("Fear or pride pushes them back into opposition.")],
          [t("Betrayal or Revelation"), t("A secret or betrayal confirms their worst fear about the other.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Separation"), t("They part, and each feels the loss.")],
          [t("Proof of Change"), t("One takes a real risk or makes amends to earn trust back.")],
          [t("Choosing Each Other"), t("They admit their feelings and commit, often with a happy ending or happy-for-now.")],
        ],
      },
    ],
    turns: [[t("Forced Together"), 20], [t("First Truce or Kiss"), 50], [t("Betrayal or Revelation"), 75], [t("Proof of Change"), 88]],
  },
  {
    id: "friends-to-lovers",
    name: t("Friends to Lovers"),
    group: "Romance",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Established Friendship"), t("Show the long, comfortable friendship and what each gets from it.")],
          [t("The Unspoken Rule"), t("Establish why romance has never been on the table: fear of losing the friendship.")],
          ["A Shift", t("Something changes how one of them sees the other.")],
        ],
      },
      {
        title: t("Act Two: More Than Friends"),
        beats: [
          [t("Noticing"), t("Small moments of attraction they try to explain away.")],
          [t("Outside Interest"), t("A rival love interest or life change stirs jealousy.")],
          [t("Growing Tension"), t("Closeness becomes harder to ignore.")],
          [t("Almost Moment"), t("They nearly cross the line and pull back.")],
          [t("Catalyst"), t("An event forces feelings into the open.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Fear of Ruin"), t("One or both fear confessing will destroy the friendship.")],
          [t("Confession"), t("The truth comes out, awkwardly or bravely.")],
          [t("New Relationship"), t("They become partners, keeping what made the friendship work.")],
        ],
      },
    ],
    turns: [["A Shift", 20], [t("Almost Moment"), 50], [t("Catalyst"), 65], [t("Confession"), 88]],
  },
  {
    id: "second-chance-romance",
    name: t("Second-Chance Romance"),
    group: "Romance",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Past in Brief"), t("Show or hint at the earlier relationship and how it ended.")],
          [t("Separate Lives"), t("Show who each has become since.")],
          [t("Reunion"), t("They meet again, often in a hometown or through shared obligations.")],
        ],
      },
      {
        title: t("Act Two: Together Again"),
        beats: [
          [t("Old Wounds"), t("Hurt and resentment resurface.")],
          [t("Unresolved Feelings"), t("Attraction and familiarity return despite the history.")],
          [t("Working Together"), t("Circumstances require them to cooperate.")],
          [t("The Truth About the Breakup"), t("A misunderstanding or hidden reason for the split comes to light.")],
          [t("Rekindling"), t("They give the relationship another try.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Old Pattern Returns"), t("The problem that ended things before threatens again.")],
          [t("Choosing Differently"), t("One or both act differently than they did the first time.")],
          ["A New Beginning", t("They commit, having grown since the past.")],
        ],
      },
    ],
    turns: [[t("Reunion"), 12], [t("Working Together"), 35], [t("Rekindling"), 55], [t("Old Pattern Returns"), 75], [t("Choosing Differently"), 88]],
  },
  {
    id: "fake-relationship",
    name: t("Fake Relationship"),
    group: "Romance",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Problem"), t("Each lead has a problem a relationship would solve.")],
          [t("The Deal"), t("They agree to pretend to be together, or to marry for practical reasons.")],
          [t("Ground Rules"), t("They set rules to keep feelings out of it.")],
        ],
      },
      {
        title: t("Act Two: Keeping Up the Act"),
        beats: [
          [t("Public Performance"), t("They act the part for family, friends, or the public.")],
          [t("Private Moments"), t("Off-stage, they learn who the other really is.")],
          [t("Blurring Lines"), t("Pretend affection starts to feel real.")],
          [t("Complications"), t("The arrangement gets harder to maintain.")],
          [t("Real Feelings"), t("One realizes they have fallen in love.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The Deal Breaks"), t("The truth comes out, or the reason for the arrangement ends.")],
          [t("Hurt and Distance"), t("They separate, unsure what was real.")],
          [t("Choosing for Real"), t("They choose each other without the arrangement.")],
        ],
      },
    ],
    turns: [[t("The Deal"), 12], [t("Blurring Lines"), 50], [t("The Deal Breaks"), 75], [t("Choosing for Real"), 90]],
  },
  {
    id: "romantic-suspense",
    name: t("Romantic Suspense"),
    group: "Romance",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Threat Introduced"), t("Open with danger: a crime, a stalker, or a conspiracy.")],
          [t("Leads Meet"), t("The leads meet through the danger, often as protector and protected or as partners.")],
          [t("Distrust"), t("They have reasons not to trust each other.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("First Attack"), t("The threat strikes, forcing them together.")],
          [t("Investigation Begins"), t("They start looking for answers.")],
          [t("Growing Attraction"), t("Danger and closeness build attraction.")],
          [t("False Lead"), t("A lead fails or points the wrong way.")],
          [t("Vulnerability"), t("A quiet moment lets them open up.")],
          [t("Betrayal or Reveal"), t("Someone close turns out to be involved.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Separation Under Threat"), t("They are split up, and one is in danger.")],
          [t("Final Confrontation"), t("They face the threat together.")],
          [t("Safety and Commitment"), t("The danger ends and they commit to each other.")],
        ],
      },
    ],
    turns: [[t("Leads Meet"), 10], [t("First Attack"), 25], [t("Vulnerability"), 50], [t("Betrayal or Reveal"), 72], [t("Final Confrontation"), 90]],
  },
  {
    id: "whodunit",
    name: t("Whodunit"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Setting and Cast"), t("Introduce a closed circle of suspects and the detective.")],
          [t("The Crime"), t("A murder or theft occurs, often with an impossible or puzzling detail.")],
          [t("The Investigation Begins"), t("The detective examines the scene and questions suspects.")],
        ],
      },
      {
        title: t("Act Two: The Investigation"),
        beats: [
          [t("Suspects and Motives"), t("Each suspect’s motive, means, and opportunity come out.")],
          [t("Clues and Red Herrings"), t("Plant fair clues alongside misleading ones.")],
          [t("Second Crime or Escalation"), t("Another crime or threat raises the stakes.")],
          [t("False Solution"), t("A plausible suspect seems guilty.")],
          [t("Key Clue Reinterpreted"), t("The detective sees a clue differently.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Gathering of Suspects"), t("Everyone is brought together.")],
          [t("Solution Revealed"), t("The detective explains the reasoning, using clues the reader saw.")],
          [t("Aftermath"), t("Justice follows, and loose ends are tied.")],
        ],
      },
    ],
    turns: [[t("The Crime"), 12], [t("Second Crime or Escalation"), 50], [t("False Solution"), 65], [t("Key Clue Reinterpreted"), 75], [t("Solution Revealed"), 90]],
  },
  {
    id: "police-procedural",
    name: t("Police Procedural"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Crime Discovered"), t("The crime is found and police respond.")],
          [t("Scene and Forensics"), t("Investigators process the scene and collect evidence.")],
          [t("Victim’s Life"), t("They reconstruct the victim’s life and relationships.")],
        ],
      },
      {
        title: t("Act Two: The Investigation"),
        beats: [
          [t("First Interviews"), t("Witnesses and suspects are questioned.")],
          [t("Lab Results and Records"), t("Evidence, phone records, or footage narrow the field.")],
          [t("Personal Stakes"), t("The case affects the investigator’s own life or team.")],
          [t("Setback"), t("A suspect is cleared, evidence is lost, or politics interfere.")],
          [t("Breakthrough"), t("A new piece of evidence or a slip by the culprit opens the case.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Warrant and Arrest"), t("Investigators build the case and make the arrest.")],
          [t("Confession or Case Closed"), t("The culprit confesses or the evidence stands, and the team reflects.")],
        ],
      },
    ],
    turns: [[t("Victim’s Life"), 22], [t("Personal Stakes"), 50], [t("Setback"), 65], [t("Breakthrough"), 78], [t("Warrant and Arrest"), 88]],
  },
  {
    id: "howcatchem",
    name: t("Howcatchem"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Crime Planned"), t("Show the culprit planning the crime and why.")],
          [t("The Crime Committed"), t("Show the crime and how the culprit covers it up.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("The Detective Arrives"), t("Introduce the investigator, who may seem unassuming.")],
          [t("First Suspicion"), t("The detective notices a small inconsistency.")],
          [t("Culprit’s Confidence"), t("The culprit believes they are safe and acts accordingly.")],
          [t("Cat and Mouse"), t("The detective probes, and the culprit adjusts their story.")],
          [t("Culprit’s Mistake"), t("Pressure leads the culprit to make an error.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The Trap"), t("The detective sets a trap or presents the proof.")],
          [t("Exposure"), t("The culprit is caught, and the reader sees how the clues fit.")],
        ],
      },
    ],
    turns: [[t("The Crime Committed"), 12], [t("The Detective Arrives"), 22], [t("Cat and Mouse"), 50], [t("Culprit’s Mistake"), 75], [t("The Trap"), 87]],
  },
  {
    id: "noir",
    name: t("Noir"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Client"), t("A client brings a case to a world-weary detective.")],
          [t("Into the Underworld"), t("The detective enters a corrupt world of crime and power.")],
          [t("Dangerous Attraction"), t("A seductive or ambiguous figure complicates the case.")],
        ],
      },
      {
        title: t("Act Two: Deeper In"),
        beats: [
          [t("Violence"), t("The detective is threatened, beaten, or framed.")],
          [t("Hidden Connections"), t("The case links to powerful, corrupt figures.")],
          [t("Betrayal"), t("Someone trusted turns out to be involved.")],
          [t("Moral Compromise"), t("The detective must bend their own code.")],
          [t("Confrontation"), t("The detective faces the culprit.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Truth at a Cost"), t("The truth comes out, but justice is partial.")],
          [t("Lonely Aftermath"), t("The detective returns to solitude, changed or disillusioned.")],
        ],
      },
    ],
    turns: [[t("Into the Underworld"), 12], [t("Violence"), 30], [t("Betrayal"), 55], [t("Moral Compromise"), 68], [t("Confrontation"), 80], [t("Truth at a Cost"), 90]],
  },
  {
    id: "psychological-thriller",
    name: t("Psychological Thriller"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Narrator’s World"), t("Introduce the narrator and their version of reality.")],
          [t("Disturbance"), t("Something unsettling happens: a disappearance, a stranger, a memory gap.")],
          [t("Obsession"), t("The narrator fixates on the disturbance.")],
        ],
      },
      {
        title: t("Act Two: Doubt"),
        beats: [
          [t("Small Contradictions"), t("Details don’t add up, hinting the narrator may be wrong or lying.")],
          [t("Isolation"), t("The narrator loses allies or credibility.")],
          [t("Paranoia"), t("Suspicion spreads to everyone around them.")],
          [t("Confrontation"), t("The narrator confronts the suspected threat.")],
          [t("Revelation"), t("A reveal changes what the reader thought was true.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Final Twist"), t("A last turn reframes the narrator’s role.")],
          [t("Unsettling Aftermath"), t("The ending leaves a lingering question or unease.")],
        ],
      },
    ],
    turns: [[t("Disturbance"), 10], [t("Isolation"), 37], [t("Paranoia"), 50], [t("Revelation"), 75], [t("Final Twist"), 90]],
  },
  {
    id: "conspiracy-thriller",
    name: t("Conspiracy Thriller"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Ordinary Life"), t("Introduce the protagonist in their normal work or life.")],
          [t("Discovery"), t("They stumble on evidence of a hidden conspiracy.")],
          [t("Warning"), t("Someone warns them off, or a source dies.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Pursuit"), t("They are hunted by the conspirators or authorities.")],
          [t("Ally Found"), t("They find someone who believes them.")],
          [t("Widening Scope"), t("The conspiracy turns out to be larger than expected.")],
          [t("Betrayal"), t("An ally or institution proves compromised.")],
          [t("Cornered"), t("They lose resources and safe places.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Evidence Secured"), t("They obtain proof that could expose the conspiracy.")],
          [t("Exposure or Showdown"), t("They reveal the truth publicly or confront the leaders.")],
          [t("Aftermath"), t("Show what changed and what remains hidden.")],
        ],
      },
    ],
    turns: [[t("Discovery"), 10], [t("Pursuit"), 25], [t("Widening Scope"), 50], [t("Cornered"), 73], [t("Exposure or Showdown"), 88]],
  },
  {
    id: "heist",
    name: t("Heist"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Score"), t("Establish the target, the payout, and why it’s worth the risk.")],
          [t("Team Assembly"), t("Recruit specialists, each with a skill and a history with the crew.")],
        ],
      },
      {
        title: t("Act Two: The Job"),
        beats: [
          [t("The Plan"), t("Lay out how it should work, but keep one part from the reader.")],
          [t("Execution Begins"), t("The plan starts cleanly and the crew works in sync.")],
          [t("Complication"), t("Something goes wrong and the crew improvises.")],
          [t("Betrayal or Twist"), t("An inside threat or hidden detail changes everything.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The Hidden Plan"), t("Reveal the part the reader wasn’t told, and how the trouble was allowed for all along.")],
          [t("The Outcome"), t("The job succeeds, fails, or succeeds in an unexpected way.")],
          [t("Fallout"), t("Show who got away, who was caught, and what it cost the crew.")],
        ],
      },
    ],
    turns: [[t("Team Assembly"), 12], [t("Execution Begins"), 45], [t("Complication"), 60], [t("Betrayal or Twist"), 75], [t("The Outcome"), 88]],
  },
  {
    id: "courtroom",
    name: t("Courtroom Drama"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The Case"), t("A crime or dispute leads to charges.")],
          [t("Taking the Case"), t("The lawyer takes the case, often reluctantly or for personal reasons.")],
          [t("Investigation"), t("The defense or prosecution gathers facts and witnesses.")],
        ],
      },
      {
        title: t("Act Two: The Trial"),
        beats: [
          [t("Opposition Revealed"), t("The opposing counsel and their strategy appear.")],
          [t("Pretrial Maneuvering"), t("Motions, deals, and pressure to settle.")],
          [t("Trial Opens"), t("Opening statements set out each side’s story.")],
          [t("Witnesses and Cross-Examination"), t("Testimony builds and is challenged.")],
          [t("Setback"), t("Key evidence is excluded or a witness turns.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Surprise Evidence"), t("New evidence or a witness changes the case.")],
          [t("Closing Arguments and Verdict"), t("Each side sums up, and the verdict is delivered.")],
          [t("Aftermath"), t("Show the consequences for the client and the lawyer.")],
        ],
      },
    ],
    turns: [[t("Taking the Case"), 10], [t("Trial Opens"), 45], [t("Setback"), 65], [t("Surprise Evidence"), 77], [t("Closing Arguments and Verdict"), 90]],
  },
  {
    id: "ensemble-quest",
    name: t("Ensemble Quest"),
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("World in Balance and Threat"), t("Introduce the world and a growing threat.")],
          [t("Multiple Protagonists"), t("Introduce several POV characters in different places.")],
          [t("Call to Quest"), t("An event or prophecy sets the quest in motion.")],
        ],
      },
      {
        title: t("Act Two: The Quest"),
        beats: [
          [t("Gathering the Fellowship"), t("Characters meet and form a group.")],
          [t("Journey and Trials"), t("Travel brings dangers and tests.")],
          [t("Diverging Paths"), t("The group splits, and threads pursue separate goals.")],
          [t("Midpoint Revelation"), t("A discovery changes the quest’s meaning.")],
          [t("Losses"), t("Allies fall or betray the group.")],
          [t("Dark Hour"), t("The threat seems unstoppable.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Regrouping"), t("Threads converge and prepare for the final battle.")],
          [t("Climactic Battle"), t("The ensemble faces the threat together.")],
          [t("New Order"), t("The world settles into a changed state.")],
        ],
      },
    ],
    turns: [[t("Call to Quest"), 15], [t("Gathering the Fellowship"), 25], [t("Midpoint Revelation"), 50], [t("Dark Hour"), 75], [t("Climactic Battle"), 90]],
  },
  {
    id: "portal-fantasy",
    name: t("Portal Fantasy"),
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Ordinary World"), t("Show the protagonist’s life before the crossing.")],
          [t("The Portal"), t("They cross into another world by accident or design.")],
          [t("Disorientation"), t("They struggle to understand the new world’s rules.")],
        ],
      },
      {
        title: t("Act Two: The Other World"),
        beats: [
          [t("Guide or Ally"), t("Someone helps them survive and explains the world.")],
          [t("Learning the Rules"), t("They gain skills or knowledge and adapt.")],
          [t("Discovering a Purpose"), t("They learn why they were brought or what they must do.")],
          [t("Threat to the New World"), t("A danger threatens the new world or their way home.")],
          [t("Belonging"), t("They form bonds and find a place there.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Choice"), t("They must choose between returning home and staying.")],
          [t("Resolution"), t("They return changed, stay, or find a way to bridge both worlds.")],
        ],
      },
    ],
    turns: [[t("The Portal"), 10], [t("Discovering a Purpose"), 45], [t("Threat to the New World"), 60], [t("Choice"), 88]],
  },
  {
    id: "progression-fantasy",
    name: t("Progression Fantasy"),
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Weak Starting Point"), t("Introduce the protagonist at the bottom of a power system.")],
          [t("System or Power Revealed"), t("They gain access to the system, magic, or cultivation path.")],
          [t("First Challenge"), t("An early fight or test shows how far they have to go.")],
        ],
      },
      {
        title: t("Act Two: The Climb"),
        beats: [
          [t("Training and First Gains"), t("They train and earn their first levels or abilities.")],
          [t("New Goal"), t("A larger goal or rival sets the direction.")],
          [t("Escalating Challenges"), t("Progressively harder fights, dungeons, or trials.")],
          [t("Setback"), t("A defeat or loss forces a change in approach.")],
          [t("Breakthrough"), t("A new technique, level, or insight unlocks.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Boss or Tier Climax"), t("They face the arc’s strongest opponent.")],
          [t("New Tier and Next Goal"), t("They reach a new tier, with the next challenge hinted.")],
        ],
      },
    ],
    turns: [[t("System or Power Revealed"), 10], [t("New Goal"), 35], [t("Setback"), 60], [t("Breakthrough"), 73], [t("Boss or Tier Climax"), 87]],
  },
  {
    id: "dystopian-rebellion",
    name: t("Dystopian Rebellion"),
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Life Under Control"), t("Show the oppressive society and its rules.")],
          [t("Crack in the System"), t("The protagonist sees an injustice or contradiction.")],
          [t("Awakening"), t("They question the system openly or secretly.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Contact with Resistance"), t("They meet rebels or dissidents.")],
          [t("Joining the Cause"), t("They commit to resistance.")],
          [t("First Strike"), t("An early act of rebellion succeeds or fails.")],
          [t("Crackdown"), t("The regime retaliates harshly.")],
          [t("Betrayal or Loss"), t("A traitor or loss weakens the resistance.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Uprising"), t("The resistance launches its major challenge.")],
          [t("Cost of Victory"), t("Victory or defeat comes at a heavy price.")],
          [t("New Order or Uncertain Future"), t("Show what replaces the old system.")],
        ],
      },
    ],
    turns: [[t("Crack in the System"), 10], [t("Contact with Resistance"), 25], [t("First Strike"), 50], [t("Betrayal or Loss"), 73], [t("Uprising"), 85]],
  },
  {
    id: "first-contact",
    name: t("First Contact"),
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Detection"), t("Signs of something unknown are detected.")],
          [t("Preparation"), t("Scientists, explorers, or officials prepare to investigate.")],
          [t("Approach"), t("They approach or encounter the unknown.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("First Contact"), t("Direct contact occurs.")],
          [t("Communication Attempts"), t("Both sides try to understand each other.")],
          [t("Misunderstanding"), t("A mistake or cultural gap causes conflict.")],
          [t("Escalation"), t("Fear or hostility escalates toward violence.")],
          [t("Breakthrough"), t("A key insight allows understanding.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Resolution"), t("Peace, alliance, or a wary separation is reached.")],
          [t("Consequences"), t("Show how contact changes humanity or the explorers.")],
        ],
      },
    ],
    turns: [[t("First Contact"), 25], [t("Misunderstanding"), 50], [t("Escalation"), 65], [t("Breakthrough"), 78], [t("Resolution"), 90]],
  },
  {
    id: "time-loop",
    name: t("Time Loop"),
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Normal Day"), t("Show the day or period before it starts repeating.")],
          [t("First Loop"), t("The protagonist dies or the period ends and restarts.")],
          [t("Denial and Confusion"), t("They struggle to understand what is happening.")],
        ],
      },
      {
        title: t("Act Two: The Loop"),
        beats: [
          [t("Experimentation"), t("They test the loop’s rules.")],
          [t("Using Knowledge"), t("They use knowledge from earlier loops to change outcomes.")],
          [t("Relationships Deepen"), t("Repeated interactions reveal others in new ways.")],
          [t("Despair"), t("Repeated failures wear them down.")],
          [t("Discovering the Cause"), t("They learn why the loop exists and what breaking it requires.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Breaking the Loop"), t("They make the decisive choice that ends the loop.")],
          [t("Aftermath"), t("Show life after the loop, and what they kept.")],
        ],
      },
    ],
    turns: [[t("First Loop"), 10], [t("Experimentation"), 28], [t("Despair"), 65], [t("Discovering the Cause"), 75], [t("Breaking the Loop"), 88]],
  },
  {
    id: "haunting",
    name: t("Haunting"),
    group: "Horror",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Arrival"), t("The protagonist arrives at an old house, estate, or isolated place.")],
          [t("History of the Place"), t("Hints of a dark past tied to the place.")],
          [t("Subtle Signs"), t("Small, deniable disturbances begin.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("Escalating Presence"), t("The haunting grows bolder.")],
          [t("Isolation"), t("The protagonist becomes cut off from help.")],
          [t("Uncovering the Past"), t("Research reveals the tragedy behind the haunting.")],
          [t("Doubt and Sanity"), t("Others doubt the protagonist, or they doubt themselves.")],
          [t("Confrontation with the Past"), t("They face the spirit or the truth.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Release or Doom"), t("The haunting ends, or claims the protagonist.")],
          [t("Lingering Unease"), t("A final note leaves the place unsettled.")],
        ],
      },
    ],
    turns: [[t("Subtle Signs"), 18], [t("Isolation"), 40], [t("Uncovering the Past"), 55], [t("Confrontation with the Past"), 78], [t("Release or Doom"), 90]],
  },
  {
    id: "survival-horror",
    name: t("Survival Horror"),
    group: "Horror",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Group Arrives"), t("A group arrives at or is trapped in a confined place.")],
          [t("Threat Appears"), t("The monster or killer reveals itself.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("First Victim"), t("Someone is taken or killed.")],
          [t("Failed Escape"), t("Attempts to escape or call for help fail.")],
          [t("Group Fractures"), t("Fear and mistrust split the group.")],
          [t("Dwindling Numbers"), t("More victims fall.")],
          [t("Discovery of Weakness"), t("Survivors learn the threat’s weakness.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Final Stand"), t("The remaining survivors confront the threat.")],
          [t("Escape or Last Survivor"), t("Survivors escape, or one remains.")],
        ],
      },
    ],
    turns: [[t("Threat Appears"), 12], [t("First Victim"), 25], [t("Group Fractures"), 50], [t("Discovery of Weakness"), 75], [t("Final Stand"), 85]],
  },
  {
    id: "cosmic-horror",
    name: t("Cosmic Horror"),
    group: "Horror",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Curiosity"), t("The protagonist investigates something strange.")],
          [t("Forbidden Knowledge"), t("They find texts, artifacts, or accounts hinting at something vast.")],
        ],
      },
      {
        title: t("Act Two: The Descent"),
        beats: [
          [t("First Glimpse"), t("A partial encounter with the incomprehensible.")],
          [t("Obsession"), t("They dig deeper despite warnings.")],
          [t("Unraveling"), t("Reality and sanity begin to break down.")],
          [t("Revelation of Scale"), t("They grasp the true scale of the entity or truth.")],
          [t("Helplessness"), t("Human action proves futile against it.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Transformation or Madness"), t("The protagonist is changed, lost, or driven mad.")],
          [t("Insignificance"), t("The ending stresses humanity’s smallness.")],
        ],
      },
    ],
    turns: [[t("Forbidden Knowledge"), 12], [t("First Glimpse"), 25], [t("Unraveling"), 50], [t("Revelation of Scale"), 65], [t("Transformation or Madness"), 85]],
  },
  {
    id: "folk-horror",
    name: t("Folk Horror"),
    group: "Horror",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Outsider Arrives"), t("An outsider comes to an isolated rural community.")],
          [t("Strange Customs"), t("Local traditions seem odd but harmless.")],
        ],
      },
      {
        title: t("Act Two: Among Them"),
        beats: [
          [t("Warnings Ignored"), t("Hints of danger are dismissed.")],
          [t("Isolation"), t("The outsider cannot easily leave.")],
          [t("Suspicion Grows"), t("The community’s friendliness hides hostility.")],
          [t("Discovery of the Old Belief"), t("The outsider learns the community’s true beliefs.")],
          [t("Ritual Approaches"), t("A festival or ritual draws near.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Sacrifice"), t("The outsider realizes they are meant to be the sacrifice.")],
          [t("Doom or Escape"), t("The ritual succeeds, or the outsider escapes at a cost.")],
        ],
      },
    ],
    turns: [[t("Warnings Ignored"), 25], [t("Suspicion Grows"), 45], [t("Discovery of the Old Belief"), 62], [t("Ritual Approaches"), 75], [t("Sacrifice"), 87]],
  },
  {
    id: "farce",
    name: t("Farce"),
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Setup and Secret"), t("Introduce characters and a secret or misunderstanding.")],
          [t("Mistaken Identity"), t("Someone is mistaken for someone else.")],
        ],
      },
      {
        title: t("Act Two: Complications"),
        beats: [
          [t("First Lie"), t("A character lies to cover up, making things worse.")],
          [t("Complications Multiply"), t("More characters get involved with conflicting aims.")],
          [t("Near Discovery"), t("The truth almost comes out.")],
          [t("Schemes Collide"), t("Plans crash into each other in chaos.")],
          [t("Chaos Peak"), t("Everything goes wrong at once.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Truth Revealed"), t("The misunderstandings are exposed.")],
          [t("Reconciliation"), t("Characters forgive each other and order returns.")],
        ],
      },
    ],
    turns: [[t("First Lie"), 22], [t("Near Discovery"), 50], [t("Chaos Peak"), 77], [t("Truth Revealed"), 88]],
  },
  {
    id: "buddy-comedy",
    name: t("Buddy Comedy"),
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Home Turf"), t("Introduce the protagonist in their familiar world.")],
          [t("Displaced"), t("They are moved into an unfamiliar setting.")],
        ],
      },
      {
        title: t("Act Two: Stuck Together"),
        beats: [
          [t("Clash with Partner"), t("They are paired with someone very different.")],
          [t("Comic Failures"), t("Attempts to fit in go wrong humorously.")],
          [t("Reluctant Cooperation"), t("The pair must work together.")],
          [t("Bonding"), t("Shared trouble builds friendship.")],
          [t("Falling Out"), t("A conflict splits them.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Coming Through"), t("They reunite to face a challenge.")],
          [t("Mutual Change"), t("Both have changed, and the newcomer finds a place.")],
        ],
      },
    ],
    turns: [[t("Displaced"), 12], [t("Clash with Partner"), 22], [t("Reluctant Cooperation"), 45], [t("Falling Out"), 73], [t("Coming Through"), 85]],
  },
  {
    id: "picaresque",
    name: t("Picaresque"),
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Low Origins"), t("Introduce a roguish protagonist of humble or dubious background.")],
          [t("Setting Out"), t("They set off into the wider world.")],
        ],
      },
      {
        title: t("Act Two: Adventures"),
        beats: [
          [t("The First Society"), t("An adventure exposes the follies of one social group.")],
          [t("New Masters"), t("They serve or trick new people, revealing more satire.")],
          [t("Schemes and Escapes"), t("Schemes succeed or fail, and they escape trouble.")],
          [t("Reversals of Fortune"), t("Luck rises and falls.")],
          [t("Wider Corruption"), t("Encounters reveal corruption at higher levels.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Reckoning"), t("Consequences catch up with them.")],
          [t("Open Ending"), t("The story ends with the rogue moving on, little changed.")],
        ],
      },
    ],
    turns: [[t("Setting Out"), 10], [t("The First Society"), 22], [t("Schemes and Escapes"), 48], [t("Wider Corruption"), 72], [t("Reckoning"), 85]],
  },
  {
    id: "cozy-slice-of-life",
    name: t("Cozy Slice of Life"),
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          ["A Welcoming Place", t("Introduce a cozy setting and community.")],
          [t("Everyday Rhythm"), t("Show daily routines and relationships.")],
        ],
      },
      {
        title: t("Act Two: Everyday Troubles"),
        beats: [
          [t("Small Disruption"), t("A minor problem or newcomer arrives.")],
          [t("Community Response"), t("Neighbors and friends get involved.")],
          [t("Gentle Complications"), t("Small misunderstandings or setbacks arise.")],
          [t("Connection Deepens"), t("Relationships grow through shared effort.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Small Triumph"), t("The problem is solved in a satisfying way.")],
          [t("Warm Resolution"), t("Life settles into a comforting rhythm.")],
        ],
      },
    ],
    turns: [[t("Small Disruption"), 22], [t("Gentle Complications"), 50], [t("Small Triumph"), 85]],
  },
  {
    id: "coming-of-age",
    name: t("Coming-of-Age"),
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Childhood World"), t("Introduce the young protagonist and their home.")],
          [t("Discontent"), t("They feel constrained or different.")],
          [t("Leaving Home"), t("They leave, literally or figuratively.")],
        ],
      },
      {
        title: t("Act Two: Out in the World"),
        beats: [
          [t("New Experiences"), t("They encounter new people and ideas.")],
          [t("Mentor or Influence"), t("A mentor or influence shapes them.")],
          [t("Mistakes"), t("They make mistakes and face consequences.")],
          [t("Loss"), t("A loss forces them to grow.")],
          [t("Crisis of Identity"), t("They question who they are.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Self-Discovery"), t("They find their own values.")],
          [t("Maturity"), t("They take their place in the world as an adult.")],
        ],
      },
    ],
    turns: [[t("Leaving Home"), 20], [t("Mistakes"), 50], [t("Loss"), 65], [t("Crisis of Identity"), 75], [t("Self-Discovery"), 87]],
  },
  {
    id: "web-serial-arc",
    name: t("Web Serial Arc"),
    group: "Serials",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Arc Hook"), t("Open the arc with a new problem or goal.")],
          [t("Recap and Status"), t("Briefly reestablish characters and ongoing threads for returning readers.")],
        ],
      },
      {
        title: t("Act Two: The Arc"),
        beats: [
          [t("Rising Arc Conflict"), t("The arc’s problem develops through episodic chapters.")],
          [t("Mid-Arc Twist"), t("A twist changes the arc’s direction.")],
          [t("Series Thread Advances"), t("The larger series mystery or goal moves forward.")],
          [t("Arc Climax"), t("The arc’s conflict is resolved.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Arc Aftermath"), t("Characters deal with the results and grow.")],
          [t("Cliffhanger or Next-Arc Hook"), t("End with a hook into the next arc.")],
        ],
      },
    ],
    turns: [[t("Rising Arc Conflict"), 25], [t("Mid-Arc Twist"), 50], [t("Arc Climax"), 80]],
  },
  {
    id: "case-of-the-week",
    name: t("Case of the Week"),
    group: "Serials",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Season Premise"), t("Establish the ongoing mystery or threat for the season.")],
          [t("Episode Case"), t("Introduce a standalone case.")],
        ],
      },
      {
        title: t("Act Two: The Cases"),
        beats: [
          [t("Case Investigation"), t("The case is investigated and resolved within the episode.")],
          [t("Myth-Arc Clue"), t("A small clue or event advances the season mystery.")],
          [t("Repeat with Variation"), t("Further episodes follow the same pattern with new cases.")],
          [t("Midseason Reveal"), t("A major reveal advances the myth-arc.")],
          [t("Cases Connect"), t("Standalone cases begin linking to the larger mystery.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Season Climax"), t("The myth-arc reaches its confrontation.")],
          [t("Season Resolution and Next Hook"), t("The season resolves, with a hook for the next.")],
        ],
      },
    ],
    turns: [[t("Episode Case"), 10], [t("Midseason Reveal"), 50], [t("Cases Connect"), 70], [t("Season Climax"), 88]],
  },
  {
    id: "eight-sequence",
    name: t("Eight-Sequence Structure"),
    by: t("taught by Frank Daniel"),
    group: "Universal",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The World and the Spark"), t("Show the hero’s life, then the event that disturbs it.")],
          [t("Locked In"), t("They try to avoid the problem, until there is no way out but through.")],
        ],
      },
      {
        title: t("Act Two: Confrontation"),
        beats: [
          [t("The First Obstacle"), t("The simplest solution is tried, and fails.")],
          [t("The First Culmination"), t("A bigger attempt brings a glimpse of how it could all end, well or badly.")],
          [t("The Subplot Takes Over"), t("The aftermath plays out, and relationships and side stories come forward.")],
          [t("The Main Culmination"), t("The last obstacle of the original problem, won or lost for good.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The New Tension"), t("That result has a consequence nobody planned for, and the stakes turn.")],
          [t("The Final Resolution"), t("The last question is answered, and life settles into its new shape.")],
        ],
      },
    ],
    turns: [[t("Locked In"), 25], [t("The First Culmination"), 50], [t("The Main Culmination"), 75], [t("The New Tension"), 80]],
  },
  {
    id: "romantasy",
    name: t("Romantasy"),
    group: "Romance",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          ["A World with Teeth", t("Show the magic, who holds power, and what the heroine or hero lacks.")],
          [t("Pulled In"), t("A bargain, trial, or summons takes them into a more dangerous world.")],
          [t("The Dangerous One"), t("They meet the person they should stay away from.")],
        ],
      },
      {
        title: t("Act Two: Heart and Power"),
        beats: [
          [t("Bound Together"), t("Magic, duty, or a shared enemy keeps the two side by side.")],
          [t("Power Wakes"), t("A hidden gift or heritage begins to show.")],
          [t("The Line Is Crossed"), t("Attraction wins, and it changes what each will risk.")],
          [t("The Larger War"), t("The threat to the world turns out to run through their love.")],
          [t("The Secret Between Them"), t("A lie or an old loyalty comes out and splits them.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The Price of Power"), t("One must give up power, freedom, or safety for the other.")],
          [t("Side by Side"), t("They face the enemy as equals, each using what the other taught them.")],
          ["A Throne or a Home", t("The world has changed, and so has their place in it.")],
        ],
      },
    ],
    turns: [[t("Pulled In"), 12], [t("Bound Together"), 25], [t("The Line Is Crossed"), 50], [t("The Secret Between Them"), 75], [t("Side by Side"), 88]],
  },
  {
    id: "cozy-mystery",
    name: t("Cozy Mystery"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          ["A Place to Love", t("Introduce the town, the shop or hobby, and the amateur who knows everyone.")],
          [t("An Unpopular Victim"), t("Someone quarrels with half the town.")],
          [t("The Body"), t("The victim is found, off the page or without gore.")],
          ["A Reason to Meddle", t("The amateur or someone they love falls under suspicion.")],
        ],
      },
      {
        title: t("Act Two: The Snooping"),
        beats: [
          [t("Gossip and Motives"), t("Friendly visits turn up grudges the police missed.")],
          [t("Help and Hindrance"), t("A sidekick, a pet, or a wary detective joins in or gets in the way.")],
          [t("The Wrong Suspect"), t("The best theory falls apart.")],
          ["A Warning", t("The culprit lets the amateur know they are too close.")],
          [t("The Small Detail"), t("Something ordinary, noticed only by someone who belongs there, makes sense of it.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Alone with the Culprit"), t("The amateur is cornered, and gets out by wit or with the town’s help.")],
          [t("Order Restored"), t("The town gathers, and life is comfortable again.")],
        ],
      },
    ],
    turns: [[t("The Body"), 12], ["A Reason to Meddle", 22], [t("The Wrong Suspect"), 50], [t("The Small Detail"), 75], [t("Alone with the Culprit"), 88]],
  },
  {
    id: "spy-thriller",
    name: t("Spy Thriller"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          ["A Mission Goes Wrong", t("Open on an operation that fails, and leaves a question behind.")],
          [t("The Assignment"), t("The agent is sent in, and not told everything.")],
          [t("The Cover"), t("They take on a false life and enter enemy ground.")],
        ],
      },
      {
        title: t("Act Two: Enemy Ground"),
        beats: [
          [t("The Contact"), t("They win over a source who has much to lose.")],
          [t("The Trail"), t("Each secret points higher than the last.")],
          [t("Nobody Is Who They Seem"), t("The mission turns out to be something else.")],
          [t("The Mole"), t("Someone on their own side is working against them.")],
          [t("Burned"), t("The cover is blown, and the agency cuts them loose.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Off the Books"), t("With no backing, they set a trap of their own.")],
          [t("The Unmasking"), t("The traitor and the true plan are exposed.")],
          [t("What It Cost"), t("The agent counts who was used, and whether it was worth it.")],
        ],
      },
    ],
    turns: [[t("The Assignment"), 12], [t("The Cover"), 22], [t("Nobody Is Who They Seem"), 50], [t("Burned"), 75], [t("The Unmasking"), 88]],
  },
  {
    id: "revenge",
    name: t("Revenge"),
    group: "Mystery and Thriller",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("What They Had"), t("Show the life or the person that is about to be taken.")],
          [t("The Wrong"), t("It is destroyed, and those responsible walk away.")],
          [t("The Vow"), t("The law or the world offers no justice, so they decide to take it.")],
        ],
      },
      {
        title: t("Act Two: The Hunt"),
        beats: [
          [t("Becoming the Weapon"), t("They train, plan, or take on a new name.")],
          [t("The First Name"), t("The first of the guilty falls, and it feels like justice.")],
          [t("The Cost Shows"), t("Someone innocent is hurt, or a friend no longer knows them.")],
          [t("The Hunted Hits Back"), t("The enemy learns who is coming, and strikes first.")],
          ["A Way Out", t("Love, mercy, or a new life offers them a chance to stop.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Face to Face"), t("They reach the one they wanted most, and must choose.")],
          [t("What Is Left"), t("Revenge is taken or let go, and they live with what it made them.")],
        ],
      },
    ],
    turns: [[t("The Wrong"), 10], [t("The Vow"), 20], [t("The Cost Shows"), 50], ["A Way Out", 75], [t("Face to Face"), 88]],
  },
  {
    id: "gothic",
    name: t("Gothic"),
    group: "Horror",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("The House"), t("A newcomer arrives at a grand, decaying place with a past.")],
          [t("Its Master"), t("They meet someone magnetic who won’t explain.")],
          [t("The Forbidden Room"), t("There is a rule, a locked door, or a name nobody will say.")],
        ],
      },
      {
        title: t("Act Two: The Secret"),
        beats: [
          [t("Things in the Night"), t("Sounds, figures, or letters suggest that something is wrong.")],
          [t("Drawn In"), t("Fascination or love makes it harder to leave.")],
          [t("The One Before"), t("They learn of someone who came before them, and how it ended.")],
          [t("Trapped"), t("Weather, marriage, money, or doubt in their own mind keeps them there.")],
          [t("The Door Opens"), t("The secret is found, and it is worse for being human.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("The House Falls"), t("Fire, flood, or truth brings the place down.")],
          [t("Out into the Light"), t("The survivor leaves, not quite free of it.")],
        ],
      },
    ],
    turns: [[t("The Forbidden Room"), 20], [t("The One Before"), 50], [t("The Door Opens"), 75], [t("The House Falls"), 88]],
  },
  {
    id: "dual-timeline",
    name: t("Dual Timeline"),
    group: "Unusual Shapes",
    acts: [
      {
        title: t("Act One: Setup"),
        beats: [
          [t("Now: The Discovery"), t("In the present, an object, a death, or a return raises a question about the past.")],
          [t("Then: Before It Happened"), t("In the past, show the life that is about to change.")],
          [t("Now: The Search Begins"), t("Someone in the present needs the answer, for a reason of their own.")],
        ],
      },
      {
        title: t("Act Two: Closer Together"),
        beats: [
          [t("Then: The First Mistake"), t("A choice is made that can’t be taken back.")],
          [t("Now: The Wrong Answer"), t("The present thinks it understands, and the reader begins to doubt it.")],
          [t("The Echo"), t("The same choice or image appears in both times, and links them.")],
          [t("Then: Everything Closes In"), t("The past nears the event the present has been asking about.")],
          [t("Now: What Was Hidden"), t("Someone still living has been keeping it secret.")],
        ],
      },
      {
        title: t("Act Three: Resolution"),
        beats: [
          [t("Then: What Really Happened"), t("The past reaches its event, and the truth is seen whole.")],
          [t("Now: What It Means"), t("The present acts on the truth, and does what the past could not.")],
        ],
      },
    ],
    turns: [[t("Now: The Discovery"), 3], [t("Now: The Search Begins"), 20], [t("The Echo"), 50], [t("Now: What Was Hidden"), 75], [t("Then: What Really Happened"), 85]],
  },
  {
    id: "family-saga",
    name: t("Family Saga"),
    group: "Unusual Shapes",
    acts: [
      {
        title: t("Part One: The Founders"),
        beats: [
          [t("Where It Starts"), t("A couple, a journey, or a piece of land begins the family.")],
          [t("The First Bargain"), t("What they build rests on a sacrifice, a wrong, or a lie.")],
          [t("The House Is Built"), t("The family has a name, a place, and something to lose.")],
        ],
      },
      {
        title: t("Part Two: The Children"),
        beats: [
          [t("The Inheritance"), t("The next generation grows up under what the first one wanted.")],
          [t("The Break"), t("A marriage, a war, or a quarrel splits the family.")],
          [t("The World Changes"), t("History reaches the house, and the old way of living won’t hold.")],
          [t("The Loss"), t("Someone dies or leaves, and takes part of the story with them.")],
        ],
      },
      {
        title: t("Part Three: The Grandchildren"),
        beats: [
          [t("What Nobody Told Them"), t("The youngest find the bargain it all rested on.")],
          [t("The Gathering"), t("A funeral, a wedding, or a sale brings everyone under one roof.")],
          [t("What Is Passed On"), t("They choose what to keep of the family, and what ends with them.")],
        ],
      },
    ],
    turns: [[t("The First Bargain"), 12], [t("The Inheritance"), 33], [t("The Break"), 45], [t("What Nobody Told Them"), 72], [t("The Gathering"), 85]],
  },
];
