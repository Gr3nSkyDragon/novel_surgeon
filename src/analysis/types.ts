export type FindingGroup = "repetition" | "style" | "rhythm" | "dialogue" | "narrative";

export type Finding = {
  id: string;
  group: FindingGroup;
  label: string;
  message: string;
  excerpt: string;
  line: number;
  column: number;
  chapterId?: string;
  chapterTitle?: string;
};

export const GROUP_LABELS: Record<FindingGroup, string> = {
  repetition: "Repetition",
  style: "Style",
  rhythm: "Rhythm",
  dialogue: "Dialogue",
  narrative: "Narrative",
};

/** One highlight color per kind of note, used in the text and in the list. */
export const GROUP_COLORS: Record<FindingGroup, string> = {
  repetition: "#e0a43a",
  style: "#4f9bd9",
  rhythm: "#9b7fd4",
  dialogue: "#3fae86",
  narrative: "#e07562",
};

/**
 * A key that survives re-analysis (ids and line numbers shift as you write),
 * so a dismissed note stays dismissed until its wording changes.
 */
export function noteKey(finding: Finding): string {
  const text = (finding.excerpt || finding.message).replace(/\s+/g, " ").trim().toLowerCase();
  return `${finding.chapterId ?? ""}|${finding.label.toLowerCase()}|${text}`;
}

const EXPLANATIONS: [RegExp, string][] = [
  [/filter/, "A filter word (saw, felt, watched, knew) puts the character between the reader and the moment. Try showing the thing itself."],
  [/echo|repeat/, "The same word comes back within a few words. Readers notice the repeat; a synonym or a recast sentence usually reads better."],
  [/intensif|very|really/, "An intensifier often weakens what it means to strengthen. A more exact word usually does the job alone."],
  [/hedge|qualif|a little|somewhat|rather/, "A hedge softens the statement. Fine in a character's voice; elsewhere it can make the prose sound unsure."],
  [/adverb/, "An adverb doing a verb's work. A stronger verb often says it in one word."],
  [/passive/, "Passive voice hides who did it. Make the doer the subject if it matters who acted."],
  [/clich/, "A familiar phrase. Readers skim over it; something fresher will stick."],
  [/starter|opening|begin/, "Several sentences start the same way. Vary the openings to keep the rhythm moving."],
  [/long.?sentence|rhythm|monoton/, "The rhythm flattens here. Vary sentence length so the important lines land."],
  [/dialog|tag|speaker/, "A dialogue tag drawing attention to itself. \"Said\" or an action beat is usually invisible in the best way."],
  [/tense|pov|person|narrat/, "The narration may shift tense or point of view here."],
  [/wordy|nominal/, "A wordy construction. It can probably say the same thing in fewer words."],
];

/** A plain-English line for notes whose message is only the flagged word. */
export function explainNote(finding: Finding): string | null {
  const label = `${finding.label} ${finding.message}`.toLowerCase();
  for (const [pattern, text] of EXPLANATIONS) if (pattern.test(label)) return text;
  return null;
}

/** How many words apart two uses of an ordinary word still echo. */
export const ECHO_WINDOW = 30;
/** A scene has to keep naming the people in it, so a name only echoes when it comes back almost at once. */
export const NAME_ECHO_WINDOW = 12;
