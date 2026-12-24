import { isPrologueTitle } from "./prologue";
import { chapterFilename } from "./slug";

const ONES: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
};

export function parseEnglishNumber(input: string): number | null {
  const tokens = input
    .toLowerCase()
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter((token) => token && token !== "and");
  if (tokens.length === 0) return null;
  let total = 0;
  let current = 0;
  for (const token of tokens) {
    if (token in ONES) current += ONES[token];
    else if (token in TENS) current += TENS[token];
    else if (token === "hundred") current = (current || 1) * 100;
    else if (token === "thousand") {
      total += (current || 1) * 1000;
      current = 0;
    } else return null;
  }
  const value = total + current;
  return value > 0 ? value : null;
}

export function parseRoman(input: string): number | null {
  const numeral = input.toUpperCase();
  if (!/^[IVXLCDM]+$/.test(numeral)) return null;
  const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let index = 0; index < numeral.length; index += 1) {
    const value = values[numeral[index]];
    const next = values[numeral[index + 1]] ?? 0;
    total += value < next ? -value : value;
  }
  if (total <= 0 || total > 4000) return null;
  return total;
}

export type TitleClass =
  | { kind: "prologue" }
  | { kind: "epilogue" }
  | { kind: "digit"; value: number }
  | { kind: "roman"; value: number }
  | { kind: "word"; value: number }
  | { kind: "none" };

export function classifyTitle(title: string): TitleClass {
  const trimmed = title.trim().replace(/[.:]\s*$/, "");
  if (isPrologueTitle(trimmed)) return { kind: "prologue" };
  if (/^(epilogue|afterword)\b/i.test(trimmed)) return { kind: "epilogue" };
  const stripped = trimmed.replace(/^(chapter|part|book|section)\s+/i, "").trim();
  const head = stripped.split(/[:–—]/)[0]?.trim() ?? stripped;
  if (!head) return { kind: "none" };

  const digit = /^(\d+)\b/.exec(head);
  if (digit) return { kind: "digit", value: Number(digit[1]) };

  const romanMatch = /^([IVXLCDMivxlcdm]+)\b/.exec(head);
  if (romanMatch) {
    const raw = romanMatch[1];
    const roman = parseRoman(raw);
    const asWord = parseEnglishNumber(raw);
    if (roman && !asWord && (raw === raw.toUpperCase() || raw.length > 1)) {
      return { kind: "roman", value: roman };
    }
  }

  const tokens = head.replace(/-/g, " ").split(/\s+/).filter(Boolean);
  for (let count = Math.min(tokens.length, 6); count >= 1; count -= 1) {
    const phrase = tokens.slice(0, count).join(" ");
    const value = parseEnglishNumber(phrase);
    if (value) return { kind: "word", value };
  }
  return { kind: "none" };
}

/** The part of the book an imported chapter was in, counted from the first. */
export type ImportedAct = { at: number; title: string };

export type NumberedDraft = {
  title: string;
  markdown: string;
  filename: string;
  act?: ImportedAct;
};

export function assignChapterNumbers(drafts: { title: string; markdown: string; act?: ImportedAct }[]): NumberedDraft[] {
  const classified = drafts.map((draft) => ({ ...draft, titleClass: classifyTitle(draft.title) }));
  const prologues = classified.filter((draft) => draft.titleClass.kind === "prologue");
  const epilogues = classified.filter((draft) => draft.titleClass.kind === "epilogue");
  const body = classified.filter(
    (draft) => draft.titleClass.kind !== "prologue" && draft.titleClass.kind !== "epilogue",
  );

  const numeric = body.every(
    (draft) => draft.titleClass.kind === "digit" || draft.titleClass.kind === "roman",
  );
  const values = body.map((draft) =>
    draft.titleClass.kind === "digit" || draft.titleClass.kind === "roman" ? draft.titleClass.value : 0,
  );
  const increasing = values.every((value, index) => index === 0 || value > values[index - 1]);
  const wordsOrMissing = body.some((draft) => draft.titleClass.kind === "word" || draft.titleClass.kind === "none");
  const bodyNumbers = body.map((draft) =>
    draft.titleClass.kind === "digit" || draft.titleClass.kind === "roman" ? draft.titleClass.value : 1,
  );
  const prologueStart = bodyNumbers.length ? Math.min(...bodyNumbers) - prologues.length : 1;
  const useParsed = body.length > 0 && numeric && increasing && !wordsOrMissing && prologueStart >= 0;

  if (!useParsed) {
    return [...prologues, ...body, ...epilogues].map((draft, index) => ({
      title: draft.title,
      markdown: draft.markdown,
      ...(draft.act ? { act: draft.act } : {}),
      filename: chapterFilename(index + 1, draft.title),
    }));
  }

  const last = Math.max(...bodyNumbers);
  const ordered = [
    ...prologues.map((draft, index) => ({ draft, sortIndex: prologueStart + index })),
    ...body.map((draft, index) => ({ draft, sortIndex: bodyNumbers[index] })),
    ...epilogues.map((draft, index) => ({ draft, sortIndex: last + 1 + index })),
  ];
  return ordered.map(({ draft, sortIndex }) => ({
    title: draft.title,
    markdown: draft.markdown,
    ...(draft.act ? { act: draft.act } : {}),
    filename: chapterFilename(sortIndex, draft.title),
  }));
}
