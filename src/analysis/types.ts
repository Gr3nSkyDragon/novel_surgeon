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
