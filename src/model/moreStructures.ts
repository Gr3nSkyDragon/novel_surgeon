import type { Structure } from "./structures";

/** More structures, by the shape of the plot, the arc of its hero, and genre. Those with no `by` are common shapes, not one person’s. */
export const MORE_STRUCTURES: Structure[] = [
  {
    id: "fichtean-curve",
    name: "Fichtean Curve",
    by: "described by John Gardner",
    group: "Universal",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Opening Crisis", "Start in the middle of a crisis already underway, and show who the protagonist is by how they react under pressure."],
          ["Breather", "A short lull where backstory and character come out through action and dialogue."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Complication", "The first crisis turns into a bigger problem, and new opponents or obstacles appear."],
          ["Escalation", "The stakes jump and the protagonist’s first strategies fail."],
          ["Personal Stakes", "The conflict turns personal: someone they care about is threatened, or their beliefs are challenged."],
          ["All-Out", "The opposing force attacks at full strength, often with a major loss."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Climactic Crisis", "The final confrontation, won with everything learned across the earlier crises."],
          ["Quick Resolution", "A brief aftermath. Once the tension breaks, the story ends quickly."],
        ],
      },
    ],
    turns: [["Complication", 25], ["Escalation", 40], ["Personal Stakes", 55], ["All-Out", 70], ["Climactic Crisis", 85]],
  },
  {
    id: "four-act",
    name: "Four-Act Structure",
    by: "common in television",
    group: "Universal",
    acts: [
      {
        title: "Part One: Setup",
        beats: [
          ["Setup", "Introduce the protagonist, their world, and what is missing."],
          ["Inciting Incident", "An event upsets the balance and poses the story’s question."],
        ],
      },
      {
        title: "Part Two: Response",
        beats: [
          ["First Act Turn", "The protagonist is pushed or chooses into the main conflict."],
          ["Rising Complications", "They react to the new situation and try old solutions that stop working."],
          ["Midpoint Reversal", "A revelation or reversal changes the goal or the stakes, and the protagonist starts acting instead of reacting."],
        ],
      },
      {
        title: "Part Three: Attack",
        beats: [
          ["Escalation", "They go on the offensive, and the opposition pushes back harder."],
          ["Crisis", "Plans collapse and the protagonist faces a hard choice."],
        ],
      },
      {
        title: "Part Four: Resolution",
        beats: [
          ["Climax", "The final confrontation decides the story’s question."],
          ["Resolution", "The aftermath and the new balance."],
        ],
      },
    ],
    turns: [["Inciting Incident", 12], ["First Act Turn", 25], ["Midpoint Reversal", 50], ["Crisis", 75], ["Climax", 90]],
  },
  {
    id: "kishotenketsu",
    name: "Kishōtenketsu",
    by: "the East Asian four-part form",
    group: "Unusual Shapes",
    acts: [
      {
        title: "Part One: Introduction",
        beats: [
          ["Ki", "Introduce the characters, place, and situation without setting up a conflict."],
        ],
      },
      {
        title: "Part Two: Development",
        beats: [
          ["Shō", "Develop the situation further, deepening the characters and their relationships."],
        ],
      },
      {
        title: "Part Three: Twist",
        beats: [
          ["Ten", "Bring in an unexpected element, shift in perspective, or surprise that recontextualizes what came before."],
        ],
      },
      {
        title: "Part Four: Conclusion",
        beats: [
          ["Ketsu", "Reconcile the twist with the earlier parts, showing how they fit together and what it means."],
        ],
      },
    ],
    turns: [["Shō", 20], ["Ten", 60], ["Ketsu", 85]],
  },
  {
    id: "27-chapter",
    name: "27-Chapter Method",
    by: "Kat O’Keeffe",
    group: "Universal",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Introduction", "The hero in their normal life, before anything changes."],
          ["Inciting Incident", "Something disrupts that life and can’t be ignored."],
          ["Immediate Fallout", "The first shock of it, and what it has already changed."],
          ["Reaction", "The hero takes in what happened and what it means for them."],
          ["Action", "They decide to do something about it, and try."],
          ["Consequence", "What they did makes a new problem."],
          ["Pressure", "The new problem closes in."],
          ["The Pinch", "A twist shows how strong the opposition is."],
          ["The Push", "The hero is pushed out of the old life for good."],
        ],
      },
      {
        title: "Act Two: Conflict",
        beats: [
          ["The New World", "Unfamiliar ground, with rules the hero doesn’t know."],
          ["Fun and Games", "The premise gives readers what they came for."],
          ["The Old Contrast", "How far this is from the life they left."],
          ["The Build-Up", "Secrets, plans, and struggles gather toward something."],
          ["The Midpoint", "A discovery or reversal changes what the story is about."],
          ["The Reversal", "The hero’s understanding of the fight is turned over."],
          ["Second Reaction", "They reckon with what they now know."],
          ["Second Action", "They stop reacting and go on the attack."],
          ["Dedication", "They commit, whatever it costs."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Trials", "The attack meets its hardest resistance."],
          ["The Second Pinch", "A twist turns the plan against them."],
          ["The Darkest Moment", "All seems lost, and the hero is alone with it."],
          ["The Power Within", "They find the strength or the truth to go on."],
          ["The Rally", "They gather who and what is left."],
          ["Convergence", "Every storyline comes together in one place."],
          ["The Battle", "The last fight begins."],
          ["The Climax", "The central conflict is decided."],
          ["The Resolution", "What the changed world looks like, and who the hero is in it."],
        ],
      },
    ],
    turns: [["Inciting Incident", 5], ["The Push", 30], ["The Midpoint", 50], ["The Darkest Moment", 75], ["The Climax", 93]],
  },
  {
    id: "pulp-formula",
    name: "Pulp Formula",
    by: "Lester Dent",
    group: "Universal",
    acts: [
      {
        title: "Part One: Trouble",
        beats: [
          ["Trouble at Once", "The hero is in trouble from the first line, with a mystery or a menace behind it."],
          ["The Cast in Action", "The hero fights back, and everyone who matters arrives doing something."],
          ["The First Twist", "A physical fight, and a surprise that turns the plot."],
        ],
      },
      {
        title: "Part Two: More Trouble",
        beats: [
          ["More Grief", "The trouble doubles, and the hero struggles on."],
          ["The Second Twist", "Another fight, and another surprise."],
        ],
      },
      {
        title: "Part Three: Headway",
        beats: [
          ["Headway", "The hero corners a villain, or learns something that matters."],
          ["The Third Twist", "It goes badly wrong, and the hero is worse off than ever."],
        ],
      },
      {
        title: "Part Four: The Way Out",
        beats: [
          ["Buried in Trouble", "No escape is left that anyone can see."],
          ["By Their Own Skill", "The hero gets out by what they alone can do."],
          ["The Final Twist", "The mystery is solved, with one last surprise."],
          ["The Snapper", "A closing line that lands."],
        ],
      },
    ],
    turns: [["The First Twist", 22], ["The Second Twist", 47], ["The Third Twist", 72], ["The Final Twist", 93]],
  },
  {
    id: "heroines-journey",
    name: "The Heroine’s Journey",
    by: "Maureen Murdock",
    group: "Journeys",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Separation from the Feminine", "The heroine distances herself from the feminine and from the mother figure."],
          ["Identification with the Masculine", "She identifies with masculine values and finds a mentor."],
          ["Road of Trials", "She meets trials and challenges myths about women’s limits."],
        ],
      },
      {
        title: "Act Two: The Way Down",
        beats: [
          ["Illusory Boon of Success", "She achieves outward success but feels empty."],
          ["Strong Women Can Say No", "Awakening: she recognizes the emptiness and begins to say no."],
          ["Descent to the Goddess", "A descent inward, often through loss or depression, to find lost parts of herself."],
          ["Yearning to Reconnect", "She seeks to reconnect with feminine strength and intuition."],
          ["Healing the Mother/Daughter Split", "She heals old wounds and restores bonds with her community."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Healing the Wounded Masculine", "She integrates her inner masculine with heart."],
          ["Integration", "She balances all parts of herself and becomes whole."],
        ],
      },
    ],
    turns: [["Road of Trials", 20], ["Illusory Boon of Success", 35], ["Descent to the Goddess", 50], ["Healing the Mother/Daughter Split", 70], ["Integration", 90]],
  },
  {
    id: "virgins-promise",
    name: "The Virgin’s Promise",
    by: "Kim Hudson",
    group: "Journeys",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Dependent World", "The protagonist depends on their community, whose expectations clash with their dreams."],
          ["Price of Conformity", "They try to conform and suppress their true self."],
          ["Opportunity to Shine", "Something lets them express their true self, usually in secret."],
          ["Dress the Part", "They acknowledge the true self by dressing or acting the part."],
        ],
      },
      {
        title: "Act Two: Two Lives",
        beats: [
          ["Secret World", "They practice being themselves in secret while appeasing the community."],
          ["No Longer Fits Her World", "Growing confidence makes the old role impossible to keep."],
          ["Caught Shining", "The secret and dependent worlds collide, bringing shame or exile."],
          ["Gives Up What Kept Her Stuck", "Clarity lets them give up what held them back."],
          ["Kingdom in Chaos", "Those who depended on them are thrown into chaos."],
          ["Wanders in the Wilderness", "Conviction is tested by doubt and loss of community."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Chooses Her Light", "They choose to be true to themselves regardless of consequences."],
          ["The Reordering", "They reconnect with the community in a new role."],
          ["The Kingdom Is Brighter", "The community changes for the better because of their growth."],
        ],
      },
    ],
    turns: [["Opportunity to Shine", 15], ["Secret World", 28], ["Caught Shining", 50], ["Wanders in the Wilderness", 70], ["Chooses Her Light", 80], ["The Reordering", 88]],
  },
  {
    id: "frame-narrative",
    name: "Frame Narrative",
    group: "Unusual Shapes",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Outer Opening", "Set up the framing situation: a narrator, a found manuscript, a gathering, or a listener."],
          ["Reason for Telling", "Establish why the inner story is being told and what is at stake for the teller."],
        ],
      },
      {
        title: "Act Two: The Inner Story",
        beats: [
          ["Entry into the Inner Story", "Move into the inner story, marking the shift in voice or time."],
          ["Inner Story Rising", "The inner story develops its own conflict."],
          ["Frame Interruptions", "Return briefly to the outer frame to add tension, doubt, or context."],
          ["Inner Climax", "The inner story reaches its turning point."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Return to the Frame", "Come back to the outer story and show how the telling affected the listeners or narrator."],
          ["Outer Resolution", "Resolve the framing situation, often with a twist about who was telling the truth."],
        ],
      },
    ],
    turns: [["Entry into the Inner Story", 10], ["Frame Interruptions", 50], ["Inner Climax", 80], ["Return to the Frame", 88]],
  },
  {
    id: "conflicting-accounts",
    name: "Conflicting Accounts",
    by: "after Rashomon",
    group: "Unusual Shapes",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Event", "Establish that a central event happened, without showing the full truth."],
          ["First Account", "One character tells their version, shaped by their interests."],
        ],
      },
      {
        title: "Act Two: The Accounts",
        beats: [
          ["Second Account", "Another character’s version contradicts the first in key details."],
          ["Third Account", "A further version adds new contradictions or motives."],
          ["Outside Witness", "A bystander or investigator offers a version that seems more neutral."],
          ["Cracks in Each Version", "Details reveal what each narrator gains from their version."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The Reader’s Judgment", "Leave the truth open, or reveal it through a final account or piece of evidence."],
          ["Aftermath", "Show the consequences of what people choose to believe."],
        ],
      },
    ],
    turns: [["First Account", 12], ["Second Account", 30], ["Third Account", 48], ["Outside Witness", 62], ["Cracks in Each Version", 75], ["The Reader’s Judgment", 88]],
  },
  {
    id: "positive-change-arc",
    name: "Positive Change Arc",
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Lie", "Show the character living by a false belief."],
          ["Want and Need", "Establish an outer goal and the inner need that conflicts with it."],
          ["Inciting Event", "An event challenges the Lie."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["First Act Turn", "They commit to pursuing the goal."],
          ["Reacting", "They pursue the goal while still clinging to the Lie."],
          ["The Moment of Truth", "They glimpse the Truth."],
          ["Acting", "They begin acting on the Truth while still tempted by the Lie."],
          ["Third Act Turn", "A crisis forces a choice between Lie and Truth."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Climax", "They embrace the Truth and act on it."],
          ["Resolution", "They live in the new truth."],
        ],
      },
    ],
    turns: [["Inciting Event", 12], ["First Act Turn", 25], ["The Moment of Truth", 50], ["Third Act Turn", 75], ["Climax", 90]],
  },
  {
    id: "flat-arc",
    name: "Flat Arc",
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Truth Held", "Introduce a protagonist who already understands the Truth."],
          ["A World Living the Lie", "Show a world or characters stuck in a false belief."],
          ["Inciting Event", "An event draws the protagonist into the world’s problem."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Testing the Truth", "The protagonist’s Truth is challenged."],
          ["Influencing Others", "They begin to change those around them."],
          ["Midpoint", "A setback tests their conviction."],
          ["Resistance", "The world pushes back against change."],
          ["Crisis", "The protagonist must hold to the Truth at a cost."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Climax", "Their steadfastness changes the world or others."],
          ["Resolution", "The world reflects the Truth."],
        ],
      },
    ],
    turns: [["Inciting Event", 12], ["Testing the Truth", 25], ["Midpoint", 50], ["Crisis", 75], ["Climax", 90]],
  },
  {
    id: "disillusionment-arc",
    name: "Disillusionment Arc",
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Idealistic Lie", "The character believes a comforting but false ideal."],
          ["Inciting Event", "Events begin to challenge the ideal."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Pursuit", "They pursue a goal based on the ideal."],
          ["Cracks Appear", "Reality contradicts the ideal."],
          ["Midpoint Truth", "They glimpse the painful Truth."],
          ["Resistance", "They resist accepting it."],
          ["Crisis", "They must face the Truth."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Climax", "They accept the Truth."],
          ["Bitter Resolution", "They live with the painful truth, disillusioned."],
        ],
      },
    ],
    turns: [["Inciting Event", 12], ["Pursuit", 25], ["Midpoint Truth", 50], ["Crisis", 75], ["Climax", 90]],
  },
  {
    id: "fall-arc",
    name: "Fall Arc",
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Chance at Truth", "The character knows or could learn the Truth."],
          ["Temptation of the Lie", "A false belief tempts them."],
          ["Inciting Event", "An event offers a choice."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Choosing the Lie", "They begin to embrace the Lie."],
          ["Gains", "The Lie seems to reward them."],
          ["Midpoint", "Warning signs appear."],
          ["Deepening Lie", "They commit further to the Lie."],
          ["Crisis", "They face a final chance to turn back."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Climax", "They fully embrace the Lie."],
          ["Destruction", "The Lie destroys them."],
        ],
      },
    ],
    turns: [["Inciting Event", 12], ["Choosing the Lie", 25], ["Midpoint", 50], ["Crisis", 75], ["Climax", 90]],
  },
  {
    id: "corruption-arc",
    name: "Corruption Arc",
    by: "K. M. Weiland",
    group: "Character Arcs",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Flawed Start", "The character has potential for good but is tempted."],
          ["Temptation", "Power or desire offers a shortcut."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["First Compromise", "They make a morally wrong choice."],
          ["Rewards", "The choice brings rewards."],
          ["Midpoint", "They gain more power through further compromise."],
          ["Losing Restraint", "They abandon former values."],
          ["Crisis", "A final chance to choose good."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Climax", "They embrace the Lie fully and triumph through it."],
          ["Dark Victory", "They succeed but are morally lost."],
        ],
      },
    ],
    turns: [["Temptation", 12], ["First Compromise", 25], ["Midpoint", 50], ["Crisis", 75], ["Climax", 90]],
  },
  {
    id: "redemption-arc",
    name: "Redemption Arc",
    group: "Character Arcs",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Guilty Past", "Introduce a character with a past wrongdoing."],
          ["Consequences", "The harm they caused is shown."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Chance to Change", "An opportunity or person offers a path to change."],
          ["Reluctance", "They resist changing."],
          ["First Good Act", "They do something selfless."],
          ["Temptation to Relapse", "Old habits or allies pull them back."],
          ["Facing the Past", "They confront those they harmed."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Atonement", "They make amends, often at great cost."],
          ["Redemption or Sacrifice", "They are redeemed, sometimes through sacrifice."],
        ],
      },
    ],
    turns: [["Consequences", 12], ["Chance to Change", 25], ["First Good Act", 50], ["Facing the Past", 75], ["Atonement", 88]],
  },
  {
    id: "enemies-to-lovers",
    name: "Enemies to Lovers",
    group: "Romance",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Clash on Sight", "Introduce both leads through a conflict that sets them against each other."],
          ["Lines Drawn", "Each decides the other is the problem, with a real reason behind the hostility."],
          ["Forced Together", "Circumstances make them work together or share space."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Sparring", "Sharp banter and competition reveal wit and hidden respect."],
          ["Glimpse Behind the Armor", "One sees the other’s vulnerability or good side."],
          ["Grudging Respect", "They begin to rely on each other despite themselves."],
          ["First Truce or Kiss", "A moment of closeness breaks the hostility."],
          ["Retreat to Old Ground", "Fear or pride pushes them back into opposition."],
          ["Betrayal or Revelation", "A secret or betrayal confirms their worst fear about the other."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Separation", "They part, and each feels the loss."],
          ["Proof of Change", "One takes a real risk or makes amends to earn trust back."],
          ["Choosing Each Other", "They admit their feelings and commit, often with a happy ending or happy-for-now."],
        ],
      },
    ],
    turns: [["Forced Together", 20], ["First Truce or Kiss", 50], ["Betrayal or Revelation", 75], ["Proof of Change", 88]],
  },
  {
    id: "friends-to-lovers",
    name: "Friends to Lovers",
    group: "Romance",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Established Friendship", "Show the long, comfortable friendship and what each gets from it."],
          ["The Unspoken Rule", "Establish why romance has never been on the table: fear of losing the friendship."],
          ["A Shift", "Something changes how one of them sees the other."],
        ],
      },
      {
        title: "Act Two: More Than Friends",
        beats: [
          ["Noticing", "Small moments of attraction they try to explain away."],
          ["Outside Interest", "A rival love interest or life change stirs jealousy."],
          ["Growing Tension", "Closeness becomes harder to ignore."],
          ["Almost Moment", "They nearly cross the line and pull back."],
          ["Catalyst", "An event forces feelings into the open."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Fear of Ruin", "One or both fear confessing will destroy the friendship."],
          ["Confession", "The truth comes out, awkwardly or bravely."],
          ["New Relationship", "They become partners, keeping what made the friendship work."],
        ],
      },
    ],
    turns: [["A Shift", 20], ["Almost Moment", 50], ["Catalyst", 65], ["Confession", 88]],
  },
  {
    id: "second-chance-romance",
    name: "Second-Chance Romance",
    group: "Romance",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Past in Brief", "Show or hint at the earlier relationship and how it ended."],
          ["Separate Lives", "Show who each has become since."],
          ["Reunion", "They meet again, often in a hometown or through shared obligations."],
        ],
      },
      {
        title: "Act Two: Together Again",
        beats: [
          ["Old Wounds", "Hurt and resentment resurface."],
          ["Unresolved Feelings", "Attraction and familiarity return despite the history."],
          ["Working Together", "Circumstances require them to cooperate."],
          ["The Truth About the Breakup", "A misunderstanding or hidden reason for the split comes to light."],
          ["Rekindling", "They give the relationship another try."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Old Pattern Returns", "The problem that ended things before threatens again."],
          ["Choosing Differently", "One or both act differently than they did the first time."],
          ["A New Beginning", "They commit, having grown since the past."],
        ],
      },
    ],
    turns: [["Reunion", 12], ["Working Together", 35], ["Rekindling", 55], ["Old Pattern Returns", 75], ["Choosing Differently", 88]],
  },
  {
    id: "fake-relationship",
    name: "Fake Relationship",
    group: "Romance",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Problem", "Each lead has a problem a relationship would solve."],
          ["The Deal", "They agree to pretend to be together, or to marry for practical reasons."],
          ["Ground Rules", "They set rules to keep feelings out of it."],
        ],
      },
      {
        title: "Act Two: Keeping Up the Act",
        beats: [
          ["Public Performance", "They act the part for family, friends, or the public."],
          ["Private Moments", "Off-stage, they learn who the other really is."],
          ["Blurring Lines", "Pretend affection starts to feel real."],
          ["Complications", "The arrangement gets harder to maintain."],
          ["Real Feelings", "One realizes they have fallen in love."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The Deal Breaks", "The truth comes out, or the reason for the arrangement ends."],
          ["Hurt and Distance", "They separate, unsure what was real."],
          ["Choosing for Real", "They choose each other without the arrangement."],
        ],
      },
    ],
    turns: [["The Deal", 12], ["Blurring Lines", 50], ["The Deal Breaks", 75], ["Choosing for Real", 90]],
  },
  {
    id: "romantic-suspense",
    name: "Romantic Suspense",
    group: "Romance",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Threat Introduced", "Open with danger: a crime, a stalker, or a conspiracy."],
          ["Leads Meet", "The leads meet through the danger, often as protector and protected or as partners."],
          ["Distrust", "They have reasons not to trust each other."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["First Attack", "The threat strikes, forcing them together."],
          ["Investigation Begins", "They start looking for answers."],
          ["Growing Attraction", "Danger and closeness build attraction."],
          ["False Lead", "A lead fails or points the wrong way."],
          ["Vulnerability", "A quiet moment lets them open up."],
          ["Betrayal or Reveal", "Someone close turns out to be involved."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Separation Under Threat", "They are split up, and one is in danger."],
          ["Final Confrontation", "They face the threat together."],
          ["Safety and Commitment", "The danger ends and they commit to each other."],
        ],
      },
    ],
    turns: [["Leads Meet", 10], ["First Attack", 25], ["Vulnerability", 50], ["Betrayal or Reveal", 72], ["Final Confrontation", 90]],
  },
  {
    id: "whodunit",
    name: "Whodunit",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Setting and Cast", "Introduce a closed circle of suspects and the detective."],
          ["The Crime", "A murder or theft occurs, often with an impossible or puzzling detail."],
          ["The Investigation Begins", "The detective examines the scene and questions suspects."],
        ],
      },
      {
        title: "Act Two: The Investigation",
        beats: [
          ["Suspects and Motives", "Each suspect’s motive, means, and opportunity come out."],
          ["Clues and Red Herrings", "Plant fair clues alongside misleading ones."],
          ["Second Crime or Escalation", "Another crime or threat raises the stakes."],
          ["False Solution", "A plausible suspect seems guilty."],
          ["Key Clue Reinterpreted", "The detective sees a clue differently."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Gathering of Suspects", "Everyone is brought together."],
          ["Solution Revealed", "The detective explains the reasoning, using clues the reader saw."],
          ["Aftermath", "Justice follows, and loose ends are tied."],
        ],
      },
    ],
    turns: [["The Crime", 12], ["Second Crime or Escalation", 50], ["False Solution", 65], ["Key Clue Reinterpreted", 75], ["Solution Revealed", 90]],
  },
  {
    id: "police-procedural",
    name: "Police Procedural",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Crime Discovered", "The crime is found and police respond."],
          ["Scene and Forensics", "Investigators process the scene and collect evidence."],
          ["Victim’s Life", "They reconstruct the victim’s life and relationships."],
        ],
      },
      {
        title: "Act Two: The Investigation",
        beats: [
          ["First Interviews", "Witnesses and suspects are questioned."],
          ["Lab Results and Records", "Evidence, phone records, or footage narrow the field."],
          ["Personal Stakes", "The case affects the investigator’s own life or team."],
          ["Setback", "A suspect is cleared, evidence is lost, or politics interfere."],
          ["Breakthrough", "A new piece of evidence or a slip by the culprit opens the case."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Warrant and Arrest", "Investigators build the case and make the arrest."],
          ["Confession or Case Closed", "The culprit confesses or the evidence stands, and the team reflects."],
        ],
      },
    ],
    turns: [["Victim’s Life", 22], ["Personal Stakes", 50], ["Setback", 65], ["Breakthrough", 78], ["Warrant and Arrest", 88]],
  },
  {
    id: "howcatchem",
    name: "Howcatchem",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Crime Planned", "Show the culprit planning the crime and why."],
          ["The Crime Committed", "Show the crime and how the culprit covers it up."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["The Detective Arrives", "Introduce the investigator, who may seem unassuming."],
          ["First Suspicion", "The detective notices a small inconsistency."],
          ["Culprit’s Confidence", "The culprit believes they are safe and acts accordingly."],
          ["Cat and Mouse", "The detective probes, and the culprit adjusts their story."],
          ["Culprit’s Mistake", "Pressure leads the culprit to make an error."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The Trap", "The detective sets a trap or presents the proof."],
          ["Exposure", "The culprit is caught, and the reader sees how the clues fit."],
        ],
      },
    ],
    turns: [["The Crime Committed", 12], ["The Detective Arrives", 22], ["Cat and Mouse", 50], ["Culprit’s Mistake", 75], ["The Trap", 87]],
  },
  {
    id: "noir",
    name: "Noir",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Client", "A client brings a case to a world-weary detective."],
          ["Into the Underworld", "The detective enters a corrupt world of crime and power."],
          ["Dangerous Attraction", "A seductive or ambiguous figure complicates the case."],
        ],
      },
      {
        title: "Act Two: Deeper In",
        beats: [
          ["Violence", "The detective is threatened, beaten, or framed."],
          ["Hidden Connections", "The case links to powerful, corrupt figures."],
          ["Betrayal", "Someone trusted turns out to be involved."],
          ["Moral Compromise", "The detective must bend their own code."],
          ["Confrontation", "The detective faces the culprit."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Truth at a Cost", "The truth comes out, but justice is partial."],
          ["Lonely Aftermath", "The detective returns to solitude, changed or disillusioned."],
        ],
      },
    ],
    turns: [["Into the Underworld", 12], ["Violence", 30], ["Betrayal", 55], ["Moral Compromise", 68], ["Confrontation", 80], ["Truth at a Cost", 90]],
  },
  {
    id: "psychological-thriller",
    name: "Psychological Thriller",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Narrator’s World", "Introduce the narrator and their version of reality."],
          ["Disturbance", "Something unsettling happens: a disappearance, a stranger, a memory gap."],
          ["Obsession", "The narrator fixates on the disturbance."],
        ],
      },
      {
        title: "Act Two: Doubt",
        beats: [
          ["Small Contradictions", "Details don’t add up, hinting the narrator may be wrong or lying."],
          ["Isolation", "The narrator loses allies or credibility."],
          ["Paranoia", "Suspicion spreads to everyone around them."],
          ["Confrontation", "The narrator confronts the suspected threat."],
          ["Revelation", "A reveal changes what the reader thought was true."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Final Twist", "A last turn reframes the narrator’s role."],
          ["Unsettling Aftermath", "The ending leaves a lingering question or unease."],
        ],
      },
    ],
    turns: [["Disturbance", 10], ["Isolation", 37], ["Paranoia", 50], ["Revelation", 75], ["Final Twist", 90]],
  },
  {
    id: "conspiracy-thriller",
    name: "Conspiracy Thriller",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Ordinary Life", "Introduce the protagonist in their normal work or life."],
          ["Discovery", "They stumble on evidence of a hidden conspiracy."],
          ["Warning", "Someone warns them off, or a source dies."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Pursuit", "They are hunted by the conspirators or authorities."],
          ["Ally Found", "They find someone who believes them."],
          ["Widening Scope", "The conspiracy turns out to be larger than expected."],
          ["Betrayal", "An ally or institution proves compromised."],
          ["Cornered", "They lose resources and safe places."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Evidence Secured", "They obtain proof that could expose the conspiracy."],
          ["Exposure or Showdown", "They reveal the truth publicly or confront the leaders."],
          ["Aftermath", "Show what changed and what remains hidden."],
        ],
      },
    ],
    turns: [["Discovery", 10], ["Pursuit", 25], ["Widening Scope", 50], ["Cornered", 73], ["Exposure or Showdown", 88]],
  },
  {
    id: "heist",
    name: "Heist",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Score", "Establish the target, the payout, and why it’s worth the risk."],
          ["Team Assembly", "Recruit specialists, each with a skill and a history with the crew."],
        ],
      },
      {
        title: "Act Two: The Job",
        beats: [
          ["The Plan", "Lay out how it should work, but keep one part from the reader."],
          ["Execution Begins", "The plan starts cleanly and the crew works in sync."],
          ["Complication", "Something goes wrong and the crew improvises."],
          ["Betrayal or Twist", "An inside threat or hidden detail changes everything."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The Hidden Plan", "Reveal the part the reader wasn’t told, and how the trouble was allowed for all along."],
          ["The Outcome", "The job succeeds, fails, or succeeds in an unexpected way."],
          ["Fallout", "Show who got away, who was caught, and what it cost the crew."],
        ],
      },
    ],
    turns: [["Team Assembly", 12], ["Execution Begins", 45], ["Complication", 60], ["Betrayal or Twist", 75], ["The Outcome", 88]],
  },
  {
    id: "courtroom",
    name: "Courtroom Drama",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The Case", "A crime or dispute leads to charges."],
          ["Taking the Case", "The lawyer takes the case, often reluctantly or for personal reasons."],
          ["Investigation", "The defense or prosecution gathers facts and witnesses."],
        ],
      },
      {
        title: "Act Two: The Trial",
        beats: [
          ["Opposition Revealed", "The opposing counsel and their strategy appear."],
          ["Pretrial Maneuvering", "Motions, deals, and pressure to settle."],
          ["Trial Opens", "Opening statements set out each side’s story."],
          ["Witnesses and Cross-Examination", "Testimony builds and is challenged."],
          ["Setback", "Key evidence is excluded or a witness turns."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Surprise Evidence", "New evidence or a witness changes the case."],
          ["Closing Arguments and Verdict", "Each side sums up, and the verdict is delivered."],
          ["Aftermath", "Show the consequences for the client and the lawyer."],
        ],
      },
    ],
    turns: [["Taking the Case", 10], ["Trial Opens", 45], ["Setback", 65], ["Surprise Evidence", 77], ["Closing Arguments and Verdict", 90]],
  },
  {
    id: "ensemble-quest",
    name: "Ensemble Quest",
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["World in Balance and Threat", "Introduce the world and a growing threat."],
          ["Multiple Protagonists", "Introduce several POV characters in different places."],
          ["Call to Quest", "An event or prophecy sets the quest in motion."],
        ],
      },
      {
        title: "Act Two: The Quest",
        beats: [
          ["Gathering the Fellowship", "Characters meet and form a group."],
          ["Journey and Trials", "Travel brings dangers and tests."],
          ["Diverging Paths", "The group splits, and threads pursue separate goals."],
          ["Midpoint Revelation", "A discovery changes the quest’s meaning."],
          ["Losses", "Allies fall or betray the group."],
          ["Dark Hour", "The threat seems unstoppable."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Regrouping", "Threads converge and prepare for the final battle."],
          ["Climactic Battle", "The ensemble faces the threat together."],
          ["New Order", "The world settles into a changed state."],
        ],
      },
    ],
    turns: [["Call to Quest", 15], ["Gathering the Fellowship", 25], ["Midpoint Revelation", 50], ["Dark Hour", 75], ["Climactic Battle", 90]],
  },
  {
    id: "portal-fantasy",
    name: "Portal Fantasy",
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Ordinary World", "Show the protagonist’s life before the crossing."],
          ["The Portal", "They cross into another world by accident or design."],
          ["Disorientation", "They struggle to understand the new world’s rules."],
        ],
      },
      {
        title: "Act Two: The Other World",
        beats: [
          ["Guide or Ally", "Someone helps them survive and explains the world."],
          ["Learning the Rules", "They gain skills or knowledge and adapt."],
          ["Discovering a Purpose", "They learn why they were brought or what they must do."],
          ["Threat to the New World", "A danger threatens the new world or their way home."],
          ["Belonging", "They form bonds and find a place there."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Choice", "They must choose between returning home and staying."],
          ["Resolution", "They return changed, stay, or find a way to bridge both worlds."],
        ],
      },
    ],
    turns: [["The Portal", 10], ["Discovering a Purpose", 45], ["Threat to the New World", 60], ["Choice", 88]],
  },
  {
    id: "progression-fantasy",
    name: "Progression Fantasy",
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Weak Starting Point", "Introduce the protagonist at the bottom of a power system."],
          ["System or Power Revealed", "They gain access to the system, magic, or cultivation path."],
          ["First Challenge", "An early fight or test shows how far they have to go."],
        ],
      },
      {
        title: "Act Two: The Climb",
        beats: [
          ["Training and First Gains", "They train and earn their first levels or abilities."],
          ["New Goal", "A larger goal or rival sets the direction."],
          ["Escalating Challenges", "Progressively harder fights, dungeons, or trials."],
          ["Setback", "A defeat or loss forces a change in approach."],
          ["Breakthrough", "A new technique, level, or insight unlocks."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Boss or Tier Climax", "They face the arc’s strongest opponent."],
          ["New Tier and Next Goal", "They reach a new tier, with the next challenge hinted."],
        ],
      },
    ],
    turns: [["System or Power Revealed", 10], ["New Goal", 35], ["Setback", 60], ["Breakthrough", 73], ["Boss or Tier Climax", 87]],
  },
  {
    id: "dystopian-rebellion",
    name: "Dystopian Rebellion",
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Life Under Control", "Show the oppressive society and its rules."],
          ["Crack in the System", "The protagonist sees an injustice or contradiction."],
          ["Awakening", "They question the system openly or secretly."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Contact with Resistance", "They meet rebels or dissidents."],
          ["Joining the Cause", "They commit to resistance."],
          ["First Strike", "An early act of rebellion succeeds or fails."],
          ["Crackdown", "The regime retaliates harshly."],
          ["Betrayal or Loss", "A traitor or loss weakens the resistance."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Uprising", "The resistance launches its major challenge."],
          ["Cost of Victory", "Victory or defeat comes at a heavy price."],
          ["New Order or Uncertain Future", "Show what replaces the old system."],
        ],
      },
    ],
    turns: [["Crack in the System", 10], ["Contact with Resistance", 25], ["First Strike", 50], ["Betrayal or Loss", 73], ["Uprising", 85]],
  },
  {
    id: "first-contact",
    name: "First Contact",
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Detection", "Signs of something unknown are detected."],
          ["Preparation", "Scientists, explorers, or officials prepare to investigate."],
          ["Approach", "They approach or encounter the unknown."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["First Contact", "Direct contact occurs."],
          ["Communication Attempts", "Both sides try to understand each other."],
          ["Misunderstanding", "A mistake or cultural gap causes conflict."],
          ["Escalation", "Fear or hostility escalates toward violence."],
          ["Breakthrough", "A key insight allows understanding."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Resolution", "Peace, alliance, or a wary separation is reached."],
          ["Consequences", "Show how contact changes humanity or the explorers."],
        ],
      },
    ],
    turns: [["First Contact", 25], ["Misunderstanding", 50], ["Escalation", 65], ["Breakthrough", 78], ["Resolution", 90]],
  },
  {
    id: "time-loop",
    name: "Time Loop",
    group: "Fantasy and Science Fiction",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Normal Day", "Show the day or period before it starts repeating."],
          ["First Loop", "The protagonist dies or the period ends and restarts."],
          ["Denial and Confusion", "They struggle to understand what is happening."],
        ],
      },
      {
        title: "Act Two: The Loop",
        beats: [
          ["Experimentation", "They test the loop’s rules."],
          ["Using Knowledge", "They use knowledge from earlier loops to change outcomes."],
          ["Relationships Deepen", "Repeated interactions reveal others in new ways."],
          ["Despair", "Repeated failures wear them down."],
          ["Discovering the Cause", "They learn why the loop exists and what breaking it requires."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Breaking the Loop", "They make the decisive choice that ends the loop."],
          ["Aftermath", "Show life after the loop, and what they kept."],
        ],
      },
    ],
    turns: [["First Loop", 10], ["Experimentation", 28], ["Despair", 65], ["Discovering the Cause", 75], ["Breaking the Loop", 88]],
  },
  {
    id: "haunting",
    name: "Haunting",
    group: "Horror",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Arrival", "The protagonist arrives at an old house, estate, or isolated place."],
          ["History of the Place", "Hints of a dark past tied to the place."],
          ["Subtle Signs", "Small, deniable disturbances begin."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["Escalating Presence", "The haunting grows bolder."],
          ["Isolation", "The protagonist becomes cut off from help."],
          ["Uncovering the Past", "Research reveals the tragedy behind the haunting."],
          ["Doubt and Sanity", "Others doubt the protagonist, or they doubt themselves."],
          ["Confrontation with the Past", "They face the spirit or the truth."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Release or Doom", "The haunting ends, or claims the protagonist."],
          ["Lingering Unease", "A final note leaves the place unsettled."],
        ],
      },
    ],
    turns: [["Subtle Signs", 18], ["Isolation", 40], ["Uncovering the Past", 55], ["Confrontation with the Past", 78], ["Release or Doom", 90]],
  },
  {
    id: "survival-horror",
    name: "Survival Horror",
    group: "Horror",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Group Arrives", "A group arrives at or is trapped in a confined place."],
          ["Threat Appears", "The monster or killer reveals itself."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["First Victim", "Someone is taken or killed."],
          ["Failed Escape", "Attempts to escape or call for help fail."],
          ["Group Fractures", "Fear and mistrust split the group."],
          ["Dwindling Numbers", "More victims fall."],
          ["Discovery of Weakness", "Survivors learn the threat’s weakness."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Final Stand", "The remaining survivors confront the threat."],
          ["Escape or Last Survivor", "Survivors escape, or one remains."],
        ],
      },
    ],
    turns: [["Threat Appears", 12], ["First Victim", 25], ["Group Fractures", 50], ["Discovery of Weakness", 75], ["Final Stand", 85]],
  },
  {
    id: "cosmic-horror",
    name: "Cosmic Horror",
    group: "Horror",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Curiosity", "The protagonist investigates something strange."],
          ["Forbidden Knowledge", "They find texts, artifacts, or accounts hinting at something vast."],
        ],
      },
      {
        title: "Act Two: The Descent",
        beats: [
          ["First Glimpse", "A partial encounter with the incomprehensible."],
          ["Obsession", "They dig deeper despite warnings."],
          ["Unraveling", "Reality and sanity begin to break down."],
          ["Revelation of Scale", "They grasp the true scale of the entity or truth."],
          ["Helplessness", "Human action proves futile against it."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Transformation or Madness", "The protagonist is changed, lost, or driven mad."],
          ["Insignificance", "The ending stresses humanity’s smallness."],
        ],
      },
    ],
    turns: [["Forbidden Knowledge", 12], ["First Glimpse", 25], ["Unraveling", 50], ["Revelation of Scale", 65], ["Transformation or Madness", 85]],
  },
  {
    id: "folk-horror",
    name: "Folk Horror",
    group: "Horror",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Outsider Arrives", "An outsider comes to an isolated rural community."],
          ["Strange Customs", "Local traditions seem odd but harmless."],
        ],
      },
      {
        title: "Act Two: Among Them",
        beats: [
          ["Warnings Ignored", "Hints of danger are dismissed."],
          ["Isolation", "The outsider cannot easily leave."],
          ["Suspicion Grows", "The community’s friendliness hides hostility."],
          ["Discovery of the Old Belief", "The outsider learns the community’s true beliefs."],
          ["Ritual Approaches", "A festival or ritual draws near."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Sacrifice", "The outsider realizes they are meant to be the sacrifice."],
          ["Doom or Escape", "The ritual succeeds, or the outsider escapes at a cost."],
        ],
      },
    ],
    turns: [["Warnings Ignored", 25], ["Suspicion Grows", 45], ["Discovery of the Old Belief", 62], ["Ritual Approaches", 75], ["Sacrifice", 87]],
  },
  {
    id: "farce",
    name: "Farce",
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Setup and Secret", "Introduce characters and a secret or misunderstanding."],
          ["Mistaken Identity", "Someone is mistaken for someone else."],
        ],
      },
      {
        title: "Act Two: Complications",
        beats: [
          ["First Lie", "A character lies to cover up, making things worse."],
          ["Complications Multiply", "More characters get involved with conflicting aims."],
          ["Near Discovery", "The truth almost comes out."],
          ["Schemes Collide", "Plans crash into each other in chaos."],
          ["Chaos Peak", "Everything goes wrong at once."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Truth Revealed", "The misunderstandings are exposed."],
          ["Reconciliation", "Characters forgive each other and order returns."],
        ],
      },
    ],
    turns: [["First Lie", 22], ["Near Discovery", 50], ["Chaos Peak", 77], ["Truth Revealed", 88]],
  },
  {
    id: "buddy-comedy",
    name: "Buddy Comedy",
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Home Turf", "Introduce the protagonist in their familiar world."],
          ["Displaced", "They are moved into an unfamiliar setting."],
        ],
      },
      {
        title: "Act Two: Stuck Together",
        beats: [
          ["Clash with Partner", "They are paired with someone very different."],
          ["Comic Failures", "Attempts to fit in go wrong humorously."],
          ["Reluctant Cooperation", "The pair must work together."],
          ["Bonding", "Shared trouble builds friendship."],
          ["Falling Out", "A conflict splits them."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Coming Through", "They reunite to face a challenge."],
          ["Mutual Change", "Both have changed, and the newcomer finds a place."],
        ],
      },
    ],
    turns: [["Displaced", 12], ["Clash with Partner", 22], ["Reluctant Cooperation", 45], ["Falling Out", 73], ["Coming Through", 85]],
  },
  {
    id: "picaresque",
    name: "Picaresque",
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Low Origins", "Introduce a roguish protagonist of humble or dubious background."],
          ["Setting Out", "They set off into the wider world."],
        ],
      },
      {
        title: "Act Two: Adventures",
        beats: [
          ["The First Society", "An adventure exposes the follies of one social group."],
          ["New Masters", "They serve or trick new people, revealing more satire."],
          ["Schemes and Escapes", "Schemes succeed or fail, and they escape trouble."],
          ["Reversals of Fortune", "Luck rises and falls."],
          ["Wider Corruption", "Encounters reveal corruption at higher levels."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Reckoning", "Consequences catch up with them."],
          ["Open Ending", "The story ends with the rogue moving on, little changed."],
        ],
      },
    ],
    turns: [["Setting Out", 10], ["The First Society", 22], ["Schemes and Escapes", 48], ["Wider Corruption", 72], ["Reckoning", 85]],
  },
  {
    id: "cozy-slice-of-life",
    name: "Cozy Slice of Life",
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["A Welcoming Place", "Introduce a cozy setting and community."],
          ["Everyday Rhythm", "Show daily routines and relationships."],
        ],
      },
      {
        title: "Act Two: Everyday Troubles",
        beats: [
          ["Small Disruption", "A minor problem or newcomer arrives."],
          ["Community Response", "Neighbors and friends get involved."],
          ["Gentle Complications", "Small misunderstandings or setbacks arise."],
          ["Connection Deepens", "Relationships grow through shared effort."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Small Triumph", "The problem is solved in a satisfying way."],
          ["Warm Resolution", "Life settles into a comforting rhythm."],
        ],
      },
    ],
    turns: [["Small Disruption", 22], ["Gentle Complications", 50], ["Small Triumph", 85]],
  },
  {
    id: "coming-of-age",
    name: "Coming-of-Age",
    group: "Comedy and Coming-of-Age",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Childhood World", "Introduce the young protagonist and their home."],
          ["Discontent", "They feel constrained or different."],
          ["Leaving Home", "They leave, literally or figuratively."],
        ],
      },
      {
        title: "Act Two: Out in the World",
        beats: [
          ["New Experiences", "They encounter new people and ideas."],
          ["Mentor or Influence", "A mentor or influence shapes them."],
          ["Mistakes", "They make mistakes and face consequences."],
          ["Loss", "A loss forces them to grow."],
          ["Crisis of Identity", "They question who they are."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Self-Discovery", "They find their own values."],
          ["Maturity", "They take their place in the world as an adult."],
        ],
      },
    ],
    turns: [["Leaving Home", 20], ["Mistakes", 50], ["Loss", 65], ["Crisis of Identity", 75], ["Self-Discovery", 87]],
  },
  {
    id: "web-serial-arc",
    name: "Web Serial Arc",
    group: "Serials",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Arc Hook", "Open the arc with a new problem or goal."],
          ["Recap and Status", "Briefly reestablish characters and ongoing threads for returning readers."],
        ],
      },
      {
        title: "Act Two: The Arc",
        beats: [
          ["Rising Arc Conflict", "The arc’s problem develops through episodic chapters."],
          ["Mid-Arc Twist", "A twist changes the arc’s direction."],
          ["Series Thread Advances", "The larger series mystery or goal moves forward."],
          ["Arc Climax", "The arc’s conflict is resolved."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Arc Aftermath", "Characters deal with the results and grow."],
          ["Cliffhanger or Next-Arc Hook", "End with a hook into the next arc."],
        ],
      },
    ],
    turns: [["Rising Arc Conflict", 25], ["Mid-Arc Twist", 50], ["Arc Climax", 80]],
  },
  {
    id: "case-of-the-week",
    name: "Case of the Week",
    group: "Serials",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Season Premise", "Establish the ongoing mystery or threat for the season."],
          ["Episode Case", "Introduce a standalone case."],
        ],
      },
      {
        title: "Act Two: The Cases",
        beats: [
          ["Case Investigation", "The case is investigated and resolved within the episode."],
          ["Myth-Arc Clue", "A small clue or event advances the season mystery."],
          ["Repeat with Variation", "Further episodes follow the same pattern with new cases."],
          ["Midseason Reveal", "A major reveal advances the myth-arc."],
          ["Cases Connect", "Standalone cases begin linking to the larger mystery."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Season Climax", "The myth-arc reaches its confrontation."],
          ["Season Resolution and Next Hook", "The season resolves, with a hook for the next."],
        ],
      },
    ],
    turns: [["Episode Case", 10], ["Midseason Reveal", 50], ["Cases Connect", 70], ["Season Climax", 88]],
  },
  {
    id: "eight-sequence",
    name: "Eight-Sequence Structure",
    by: "taught by Frank Daniel",
    group: "Universal",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The World and the Spark", "Show the hero’s life, then the event that disturbs it."],
          ["Locked In", "They try to avoid the problem, until there is no way out but through."],
        ],
      },
      {
        title: "Act Two: Confrontation",
        beats: [
          ["The First Obstacle", "The simplest solution is tried, and fails."],
          ["The First Culmination", "A bigger attempt brings a glimpse of how it could all end, well or badly."],
          ["The Subplot Takes Over", "The aftermath plays out, and relationships and side stories come forward."],
          ["The Main Culmination", "The last obstacle of the original problem, won or lost for good."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The New Tension", "That result has a consequence nobody planned for, and the stakes turn."],
          ["The Final Resolution", "The last question is answered, and life settles into its new shape."],
        ],
      },
    ],
    turns: [["Locked In", 25], ["The First Culmination", 50], ["The Main Culmination", 75], ["The New Tension", 80]],
  },
  {
    id: "romantasy",
    name: "Romantasy",
    group: "Romance",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["A World with Teeth", "Show the magic, who holds power, and what the heroine or hero lacks."],
          ["Pulled In", "A bargain, trial, or summons takes them into a more dangerous world."],
          ["The Dangerous One", "They meet the person they should stay away from."],
        ],
      },
      {
        title: "Act Two: Heart and Power",
        beats: [
          ["Bound Together", "Magic, duty, or a shared enemy keeps the two side by side."],
          ["Power Wakes", "A hidden gift or heritage begins to show."],
          ["The Line Is Crossed", "Attraction wins, and it changes what each will risk."],
          ["The Larger War", "The threat to the world turns out to run through their love."],
          ["The Secret Between Them", "A lie or an old loyalty comes out and splits them."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The Price of Power", "One must give up power, freedom, or safety for the other."],
          ["Side by Side", "They face the enemy as equals, each using what the other taught them."],
          ["A Throne or a Home", "The world has changed, and so has their place in it."],
        ],
      },
    ],
    turns: [["Pulled In", 12], ["Bound Together", 25], ["The Line Is Crossed", 50], ["The Secret Between Them", 75], ["Side by Side", 88]],
  },
  {
    id: "cozy-mystery",
    name: "Cozy Mystery",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["A Place to Love", "Introduce the town, the shop or hobby, and the amateur who knows everyone."],
          ["An Unpopular Victim", "Someone quarrels with half the town."],
          ["The Body", "The victim is found, off the page or without gore."],
          ["A Reason to Meddle", "The amateur or someone they love falls under suspicion."],
        ],
      },
      {
        title: "Act Two: The Snooping",
        beats: [
          ["Gossip and Motives", "Friendly visits turn up grudges the police missed."],
          ["Help and Hindrance", "A sidekick, a pet, or a wary detective joins in or gets in the way."],
          ["The Wrong Suspect", "The best theory falls apart."],
          ["A Warning", "The culprit lets the amateur know they are too close."],
          ["The Small Detail", "Something ordinary, noticed only by someone who belongs there, makes sense of it."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Alone with the Culprit", "The amateur is cornered, and gets out by wit or with the town’s help."],
          ["Order Restored", "The town gathers, and life is comfortable again."],
        ],
      },
    ],
    turns: [["The Body", 12], ["A Reason to Meddle", 22], ["The Wrong Suspect", 50], ["The Small Detail", 75], ["Alone with the Culprit", 88]],
  },
  {
    id: "spy-thriller",
    name: "Spy Thriller",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["A Mission Goes Wrong", "Open on an operation that fails, and leaves a question behind."],
          ["The Assignment", "The agent is sent in, and not told everything."],
          ["The Cover", "They take on a false life and enter enemy ground."],
        ],
      },
      {
        title: "Act Two: Enemy Ground",
        beats: [
          ["The Contact", "They win over a source who has much to lose."],
          ["The Trail", "Each secret points higher than the last."],
          ["Nobody Is Who They Seem", "The mission turns out to be something else."],
          ["The Mole", "Someone on their own side is working against them."],
          ["Burned", "The cover is blown, and the agency cuts them loose."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Off the Books", "With no backing, they set a trap of their own."],
          ["The Unmasking", "The traitor and the true plan are exposed."],
          ["What It Cost", "The agent counts who was used, and whether it was worth it."],
        ],
      },
    ],
    turns: [["The Assignment", 12], ["The Cover", 22], ["Nobody Is Who They Seem", 50], ["Burned", 75], ["The Unmasking", 88]],
  },
  {
    id: "revenge",
    name: "Revenge",
    group: "Mystery and Thriller",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["What They Had", "Show the life or the person that is about to be taken."],
          ["The Wrong", "It is destroyed, and those responsible walk away."],
          ["The Vow", "The law or the world offers no justice, so they decide to take it."],
        ],
      },
      {
        title: "Act Two: The Hunt",
        beats: [
          ["Becoming the Weapon", "They train, plan, or take on a new name."],
          ["The First Name", "The first of the guilty falls, and it feels like justice."],
          ["The Cost Shows", "Someone innocent is hurt, or a friend no longer knows them."],
          ["The Hunted Hits Back", "The enemy learns who is coming, and strikes first."],
          ["A Way Out", "Love, mercy, or a new life offers them a chance to stop."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Face to Face", "They reach the one they wanted most, and must choose."],
          ["What Is Left", "Revenge is taken or let go, and they live with what it made them."],
        ],
      },
    ],
    turns: [["The Wrong", 10], ["The Vow", 20], ["The Cost Shows", 50], ["A Way Out", 75], ["Face to Face", 88]],
  },
  {
    id: "gothic",
    name: "Gothic",
    group: "Horror",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["The House", "A newcomer arrives at a grand, decaying place with a past."],
          ["Its Master", "They meet someone magnetic who won’t explain."],
          ["The Forbidden Room", "There is a rule, a locked door, or a name nobody will say."],
        ],
      },
      {
        title: "Act Two: The Secret",
        beats: [
          ["Things in the Night", "Sounds, figures, or letters suggest that something is wrong."],
          ["Drawn In", "Fascination or love makes it harder to leave."],
          ["The One Before", "They learn of someone who came before them, and how it ended."],
          ["Trapped", "Weather, marriage, money, or doubt in their own mind keeps them there."],
          ["The Door Opens", "The secret is found, and it is worse for being human."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["The House Falls", "Fire, flood, or truth brings the place down."],
          ["Out into the Light", "The survivor leaves, not quite free of it."],
        ],
      },
    ],
    turns: [["The Forbidden Room", 20], ["The One Before", 50], ["The Door Opens", 75], ["The House Falls", 88]],
  },
  {
    id: "dual-timeline",
    name: "Dual Timeline",
    group: "Unusual Shapes",
    acts: [
      {
        title: "Act One: Setup",
        beats: [
          ["Now: The Discovery", "In the present, an object, a death, or a return raises a question about the past."],
          ["Then: Before It Happened", "In the past, show the life that is about to change."],
          ["Now: The Search Begins", "Someone in the present needs the answer, for a reason of their own."],
        ],
      },
      {
        title: "Act Two: Closer Together",
        beats: [
          ["Then: The First Mistake", "A choice is made that can’t be taken back."],
          ["Now: The Wrong Answer", "The present thinks it understands, and the reader begins to doubt it."],
          ["The Echo", "The same choice or image appears in both times, and links them."],
          ["Then: Everything Closes In", "The past nears the event the present has been asking about."],
          ["Now: What Was Hidden", "Someone still living has been keeping it secret."],
        ],
      },
      {
        title: "Act Three: Resolution",
        beats: [
          ["Then: What Really Happened", "The past reaches its event, and the truth is seen whole."],
          ["Now: What It Means", "The present acts on the truth, and does what the past could not."],
        ],
      },
    ],
    turns: [["Now: The Discovery", 3], ["Now: The Search Begins", 20], ["The Echo", 50], ["Now: What Was Hidden", 75], ["Then: What Really Happened", 85]],
  },
  {
    id: "family-saga",
    name: "Family Saga",
    group: "Unusual Shapes",
    acts: [
      {
        title: "Part One: The Founders",
        beats: [
          ["Where It Starts", "A couple, a journey, or a piece of land begins the family."],
          ["The First Bargain", "What they build rests on a sacrifice, a wrong, or a lie."],
          ["The House Is Built", "The family has a name, a place, and something to lose."],
        ],
      },
      {
        title: "Part Two: The Children",
        beats: [
          ["The Inheritance", "The next generation grows up under what the first one wanted."],
          ["The Break", "A marriage, a war, or a quarrel splits the family."],
          ["The World Changes", "History reaches the house, and the old way of living won’t hold."],
          ["The Loss", "Someone dies or leaves, and takes part of the story with them."],
        ],
      },
      {
        title: "Part Three: The Grandchildren",
        beats: [
          ["What Nobody Told Them", "The youngest find the bargain it all rested on."],
          ["The Gathering", "A funeral, a wedding, or a sale brings everyone under one roof."],
          ["What Is Passed On", "They choose what to keep of the family, and what ends with them."],
        ],
      },
    ],
    turns: [["The First Bargain", 12], ["The Inheritance", 33], ["The Break", 45], ["What Nobody Told Them", 72], ["The Gathering", 85]],
  },
];
