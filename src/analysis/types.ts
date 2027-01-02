import { t } from "../i18n";
export type FindingGroup = "repetition" | "style" | "rhythm" | "dialogue" | "narrative" | "grammar";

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
  /** Just where it is, when that is known: the block, and the words in it. Line and column are then 0. */
  spot?: { block: number; at: number; text: string };
  /** A grammar note's rule, and what could stand there instead. */
  rule?: { id: string; label: string };
  fixes?: string[];
  spelling?: true;
};

export const GROUP_LABELS: Record<FindingGroup, string> = {
  repetition: t("Repetition"),
  style: t("Style"),
  rhythm: t("Rhythm"),
  dialogue: t("Dialogue"),
  narrative: t("Narrative"),
  grammar: t("Grammar"),
};

/** One highlight color per kind of note, used in the text and in the list. */
export const GROUP_COLORS: Record<FindingGroup, string> = {
  repetition: "#e0a43a",
  style: "#4f9bd9",
  rhythm: "#9b7fd4",
  dialogue: "#3fae86",
  narrative: "#e07562",
  grammar: "#d05f9f",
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
  [/filter/, t("A filter word puts the character between the reader and the moment. Try showing the thing itself.")],
  [/echo|repeat/, t("The same word returns within a few words. Try a synonym, or recast the sentence.")],
  [/intensif|very|really/, t("Intensifiers often weaken. Try one exact word.")],
  [/hedge|qualif|a little|somewhat|rather/, t("A hedge can sound unsure, unless it's a character's voice.")],
  [/adverb/, t("An adverb doing a verb's work. Try a stronger verb.")],
  [/passive/, t("Passive voice hides who did it. Name the doer if it matters.")],
  [/clich/, t("A familiar phrase. Try something fresher.")],
  [/starter|opening|begin/, t("Several sentences start the same way. Vary the openings.")],
  [/long.?sentence|rhythm|monoton/, t("These sentences are close in length. Vary the rhythm.")],
  [/dialog|tag|speaker/, t("A dialogue tag drawing attention to itself. \"Said\" or an action beat is usually invisible in the best way.")],
  [/tense|pov|person|narrat/, t("The narration may shift tense or point of view here.")],
  [/wordy|nominal/, t("Wordy. Try fewer words.")],
];

/** A plain-English line for notes whose message is only the flagged word. */
export function explainNote(finding: Finding): string | null {
  if (finding.group === "grammar") return null;
  const label = `${finding.label} ${finding.message}`.toLowerCase();
  for (const [pattern, text] of EXPLANATIONS) if (pattern.test(label)) return text;
  return null;
}

/** How many words apart two uses of an ordinary word still echo. */
export const ECHO_WINDOW = 30;
/** A scene has to keep naming the people in it, so a name only echoes when it comes back almost at once. */
export const NAME_ECHO_WINDOW = 12;
