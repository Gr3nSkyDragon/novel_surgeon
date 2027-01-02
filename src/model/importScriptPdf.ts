import { t } from "../i18n";
import { SCENE_START, runsOf, textOfRuns, withoutContd, type Element, type ReadScript, type Run, type ScriptLine } from "./screenplay";
import { titleFrom } from "./scriptFdx";

/**
 * A script read back from a PDF. The file holds only words and where they are,
 * so what each line is comes from how far in it starts, as a reader would tell.
 */
export type PdfWord = { text: string; /** Points from the left edge and from the top. */ x: number; y: number; width: number; bold?: boolean; italic?: boolean };
export type PdfPage = { width: number; height: number; words: PdfWord[] };

type Row = { x: number; right: number; y: number; runs: Run[]; text: string };

function rowsOf(page: PdfPage): Row[] {
  const rows: PdfWord[][] = [];
  for (const word of [...page.words].filter((item) => item.text.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.at(-1);
    if (row && Math.abs(row[0].y - word.y) < 4) row.push(word);
    else rows.push([word]);
  }
  return rows.map((words) => {
    const sorted = words.sort((a, b) => a.x - b.x);
    const runs: Run[] = [];
    sorted.forEach((word, index) => {
      const before = sorted[index - 1];
      const gap = before && word.x - (before.x + before.width) > 2 && !/\s$/.test(before.text) && !/^\s/.test(word.text) ? " " : "";
      runs.push({ text: gap + word.text, ...(word.bold ? { bold: true } : {}), ...(word.italic ? { italic: true } : {}) });
    });
    return { x: sorted[0].x, right: Math.max(...sorted.map((word) => word.x + word.width)), y: sorted[0].y, runs, text: runs.map((run) => run.text).join("").trim() };
  });
}

const middleOf = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const CONTINUES = /\s*\((?:CONT['’]?D|CONTINUED|CONT\.?)\)\s*$/i;

export function readScriptPdf(pages: PdfPage[]): ReadScript {
  const sheets = pages.map((page) => ({ ...page, rows: rowsOf(page) }));
  if (!sheets.some((sheet) => sheet.rows.length)) throw new Error(t("There are no words in that PDF. It may be a scan, which is only pictures of pages."));
  const isHeading = (row: Row) => SCENE_START.test(`${withoutNumber(row.text)} `) && row.text === row.text.toUpperCase();
  const headings = sheets.flatMap((sheet) => sheet.rows.filter(isHeading));
  const numbered = headings.filter((row) => /^[A-Z]?\d+[A-Z]?\.?\s/.test(row.text)).length > headings.length / 2;
  // Scene numbers stand in the margin, so where the heading itself begins is where most action does.
  const starts = new Map<number, number>();
  for (const sheet of sheets) for (const row of sheet.rows) starts.set(Math.round(row.x / 4) * 4, (starts.get(Math.round(row.x / 4) * 4) ?? 0) + 1);
  const common = [...starts].filter(([, count]) => count > 2).map(([x]) => x);
  const base = headings.length && !numbered ? middleOf(headings.map((row) => row.x)) : common.length ? Math.min(...common.filter((x) => x > 60)) : 108;
  if (!headings.length && sheets.length > 1 && !common.length) throw new Error(t("That PDF doesn’t look like a screenplay."));

  let titlePage = {};
  const first = sheets[0];
  if (sheets.length > 1 && !first.rows.some(isHeading) && first.rows.length < 30 && first.rows[0]?.y > first.height * 0.15) {
    const middle = (row: Row) => Math.abs((row.x + row.right) / 2 - first.width / 2) < 40 && row.x > base + 30;
    titlePage = titleFrom(first.rows.map((row) => ({ text: row.text, middle: middle(row) })));
    sheets.shift();
  }

  const lines: ScriptLine[] = [];
  let open: { type: Element; y: number; runs: Run[]; page: number; right: number } | null = null;
  const close = () => {
    if (!open) return;
    let text = textOfRuns(open.runs).replace(/[ \t]{2,}/g, " ").trim();
    if (open.type === "parenthetical") text = text.replace(/^\(/, "").replace(/\)$/, "");
    if (open.type === "scene") text = withoutNumber(text);
    if (text) lines.push({ type: open.type, text });
    open = null;
  };
  /** A speech was cut by the end of a page, so the name at the top of the next is only a reminder. */
  let more = false;
  sheets.forEach((sheet, page) => {
    for (const [index, row] of sheet.rows.entries()) {
      const { text } = row;
      const edge = row.y < 70 || row.y > sheet.height - 60 || index === 0;
      if (edge && /^(?:[-–—\s]*(?:page\s*)?\d+[A-Z]?\.?[-–—\s]*|\(?CONTINUED:?\)?(?:\s*\(\d+\))?)$/i.test(text)) continue;
      if (/^\(?CONTINUED:?\)?(?:\s*\(\d+\))?$/.test(text)) continue;
      if (/^\(MORE\)$/i.test(text)) {
        more = true;
        continue;
      }
      const inches = (row.x - base) / 72;
      const capitals = /\p{L}/u.test(text) && text.replace(/\([^)]*\)/g, "") === text.replace(/\([^)]*\)/g, "").toUpperCase();
      if (more && capitals && inches > 1.3) {
        more = false;
        if (CONTINUES.test(text)) {
          if (open) open = { ...open, page, y: row.y };
          continue;
        }
      }
      more = false;
      const before: Element | undefined = open?.type ?? lines.at(-1)?.type;
      const gap = open && open.page === page ? row.y - open.y : 0;
      const near = !!open && gap < 17;
      let type: Element;
      if (isHeading(row) && inches < 1) type = "scene";
      else if (inches < 0.6) type = open?.type === "scene" && near ? "scene" : "action";
      else if (capitals && inches > 3.2 && row.right > base + 5 * 72 && /(?::|\.|OUT|BLACK)$/.test(text)) type = "transition";
      else if (inches > 0.6 && (text.startsWith("(") || (open?.type === "parenthetical" && near && !/\)\s*$/.test(open.runs.map((run) => run.text).join("")))) && before && ["character", "dialogue", "parenthetical"].includes(before)) type = "parenthetical";
      else if (capitals && inches > 1.6 && !(open?.type === "dialogue" && near)) type = "character";
      else if (inches < 2 && before && ["character", "dialogue", "parenthetical"].includes(before)) type = "dialogue";
      else type = "action";
      const across = open !== null && open.page !== page;
      const whole = open ? /[.!?…:”"')\]]\s*$/.test(open.runs.map((run) => run.text).join("")) : true;
      const goesOn = open && open.type === type && type !== "character" && (across ? (type === "dialogue" || (type === "action" && !whole)) : near) && !(type === "parenthetical" && text.startsWith("("));
      if (goesOn && open) {
        const words = open.runs.map((run) => run.text).join("");
        // A word split at its own hyphen joins up again without a space.
        open = { ...open, runs: [...open.runs, ...(/[-–—]$/.test(words) && !/\s[-–—]+$/.test(words) ? [] : [{ text: " " }]), ...row.runs], y: row.y, page, right: row.right };
      } else {
        close();
        const centered = type === "action" && inches > 0.6 && Math.abs((row.x + row.right) / 2 - (base + 216)) < 30;
        open = { type, y: row.y, runs: row.runs, page, right: row.right };
        if (centered) {
          close();
          lines[lines.length - 1].center = true;
        }
      }
    }
  });
  close();
  return { titlePage, lines: withoutContd(lines.map((line) => ({ ...line, text: textOfRuns(runsOf(line.text)) }))), omitted: [] };
}

const withoutNumber = (text: string) => text.replace(/^[A-Z]?\d+[A-Z]?\.?\s+(?=\S)/, "").replace(/\s+[A-Z]?\d+[A-Z]?\.?$/, (_, at: number, whole: string) => (/^[A-Z]?\d+[A-Z]?\.?\s/.test(text) ? "" : whole.slice(at)));
