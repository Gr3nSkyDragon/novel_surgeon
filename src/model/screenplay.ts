import { t } from "../i18n";
/**
 * A screenplay as a list of lines, each one kind of thing: a scene heading,
 * some action, a character's name. It is saved as Fountain, the plain text
 * format other script apps read, so the file on disk is useful without this one.
 */
export const ELEMENTS = [
  { id: "scene", label: t("Scene heading") },
  { id: "action", label: t("Action") },
  { id: "character", label: t("Character") },
  { id: "parenthetical", label: t("Parenthetical") },
  { id: "dialogue", label: t("Dialogue") },
  { id: "transition", label: t("Transition") },
  { id: "shot", label: t("Shot") },
] as const;
export type Element = (typeof ELEMENTS)[number]["id"];

export type ScriptLine = {
  type: Element;
  /** Words with Fountain's marks: *italic*, **bold**, _underlined_. A parenthetical goes without its brackets. */
  text: string;
  /** Scenes only: what the writer put on its card. */
  note?: string;
  /** Action only: set in the middle, as for THE END. */
  center?: boolean;
};

export type TitlePage = { title: string; credit: string; author: string; source: string; draft: string; contact: string };
export type ScriptInfo = { titlePage: TitlePage; /** Text an imported script had set aside, kept so that nothing is lost. */ omitted?: string[]; /** Printed before page one. */ showTitlePage: boolean; /** How long it was when last open, for the projects page. */ pages?: number; scenes?: number };

export const emptyTitlePage = (title = ""): TitlePage => ({ title, credit: "Written by", author: "", source: "", draft: "", contact: "" });

export function parseScriptInfo(value: unknown, title: string): ScriptInfo {
  const raw = (value && typeof value === "object" ? value : {}) as Partial<ScriptInfo>;
  const page = (raw.titlePage && typeof raw.titlePage === "object" ? raw.titlePage : {}) as Partial<Record<keyof TitlePage, unknown>>;
  const usual = emptyTitlePage(title);
  const titlePage = Object.fromEntries((Object.keys(usual) as (keyof TitlePage)[]).map((key) => [key, typeof page[key] === "string" ? page[key] : usual[key]])) as TitlePage;
  const count = (value: unknown) => (typeof value === "number" && value >= 0 ? Math.round(value) : undefined);
  const [pages, scenes] = [count(raw.pages), count(raw.scenes)];
  const omitted = Array.isArray(raw.omitted) ? raw.omitted.filter((text): text is string => typeof text === "string" && !!text.trim()) : [];
  return { titlePage, showTitlePage: raw.showTitlePage !== false, ...(omitted.length ? { omitted } : {}), ...(pages !== undefined ? { pages } : {}), ...(scenes !== undefined ? { scenes } : {}) };
}

/* ---------- Styled words ---------- */

export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean };

const MARK = /\\([*_\\])|(\*{1,3}|_)/g;

/** The marks read as styles. One without its partner is only an asterisk. */
export function runsOf(source: string): Run[] {
  const runs: Run[] = [];
  let style = { bold: false, italic: false, underline: false };
  const add = (text: string) => {
    if (!text) return;
    const last = runs.at(-1);
    if (last && !!last.bold === style.bold && !!last.italic === style.italic && !!last.underline === style.underline) last.text += text;
    else runs.push({ text, ...(style.bold ? { bold: true } : {}), ...(style.italic ? { italic: true } : {}), ...(style.underline ? { underline: true } : {}) });
  };
  let from = 0;
  for (const match of source.matchAll(MARK)) {
    const at = match.index;
    if (at < from) continue;
    add(source.slice(from, at));
    from = at + match[0].length;
    if (match[1]) {
      add(match[1]);
      continue;
    }
    const mark = match[2];
    const rest = source.slice(from);
    const kinds = mark === "_" ? (["underline"] as const) : mark.length === 3 ? (["bold", "italic"] as const) : mark.length === 2 ? (["bold"] as const) : (["italic"] as const);
    const closes = kinds.every((kind) => style[kind]);
    const partner = closes || (/^\S/.test(rest) && partnerIn(rest, mark));
    if (partner) for (const kind of kinds) style = { ...style, [kind]: !closes };
    else add(mark);
  }
  add(source.slice(from));
  return runs;
}

function partnerIn(rest: string, mark: string): boolean {
  for (const match of rest.matchAll(MARK)) if (match[2] === mark || (mark !== "_" && match[2] === "***")) return true;
  return false;
}

export const escapeMarks = (text: string) => text.replace(/[*_\\]/g, "\\$&");

export function textOfRuns(runs: Run[]): string {
  return runs.map(({ text, bold, italic, underline }) => {
    // Marks touch the words, never the spaces around them.
    const [, lead, words, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text)!;
    if (!words) return text;
    const stars = "*".repeat((bold ? 2 : 0) + (italic ? 1 : 0));
    const line = underline ? "_" : "";
    return `${lead}${line}${stars}${escapeMarks(words)}${stars}${line}${trail}`;
  }).join("");
}

export const plainText = (source: string) => runsOf(source).map((run) => run.text).join("");

const CAPITALS = new Set<Element>(["scene", "character", "transition", "shot"]);
export const isCapitals = (type: Element) => CAPITALS.has(type);

/** A line's words as they stand on the page: capitals where the format has them. */
export function shownRuns({ type, text }: ScriptLine): Run[] {
  const runs = runsOf(text);
  return isCapitals(type) ? runs.map((run) => ({ ...run, text: run.text.toUpperCase() })) : runs;
}

/* ---------- Who and where ---------- */

export const SCENE_START = /^(?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\s*\/\s*E|INT|EXT|EST)[. ]/i;
const CONTD = /\s*\((?:CONT['’]?D|CONTINUED|CONT\.?|MORE)\)\s*$/i;

/** "MARA (V.O.)" is Mara. */
export const speakerOf = (text: string) => plainText(text).replace(/\([^)]*\)?/g, " ").replace(/\s+/g, " ").trim().toUpperCase();

/** "MARA HOLT" as "Mara Holt". */
export const calm = (text: string) => text.toLowerCase().replace(/(^|[\s\-–—(“"])(\p{Ll})/gu, (_, before: string, letter: string) => before + letter.toUpperCase());

/** The lines whose speaker spoke last too, with only action between: their names take (CONT'D). */
export function continued(lines: ScriptLine[]): Set<number> {
  const found = new Set<number>();
  let last = "";
  lines.forEach((line, index) => {
    if (line.type === "scene" || line.type === "transition") last = "";
    if (line.type !== "character") return;
    const name = speakerOf(line.text);
    if (!name) return;
    if (name === last && !CONTD.test(plainText(line.text))) found.add(index);
    last = name;
  });
  return found;
}

export type Heading = { inside: string; place: string; time: string };
export function headingParts(text: string): Heading {
  const plain = plainText(text).toUpperCase().replace(/\s+/g, " ").trim();
  const start = /^((?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\s*\/\s*E|INT|EXT|EST)\.?)\s+(.*)$/.exec(`${plain} `);
  const rest = (start ? start[2] : plain).trim();
  const dash = /\s+[-–—]\s+(?!.*\s[-–—]\s)/.exec(rest);
  return { inside: start?.[1] ?? "", place: (dash ? rest.slice(0, dash.index) : rest.replace(/\s*[-–—]\s*$/, "")).trim(), time: dash ? rest.slice(dash.index + dash[0].length).trim() : "" };
}

export type ScriptScene = { /** Its heading's place in the lines; -1 for what comes before the first one. */ at: number; /** One past its last line. */ end: number; heading: string; note: string; cast: string[] };

export function scenesOf(lines: ScriptLine[]): ScriptScene[] {
  const scenes: ScriptScene[] = [];
  lines.forEach((line, index) => {
    if (line.type === "scene") scenes.push({ at: index, end: lines.length, heading: plainText(line.text).toUpperCase().trim(), note: line.note ?? "", cast: [] });
    if (scenes.length > 1 && line.type === "scene") scenes[scenes.length - 2].end = index;
    const scene = scenes.at(-1);
    if (!scene || line.type !== "character") return;
    const name = speakerOf(line.text);
    if (name && !scene.cast.includes(name)) scene.cast.push(name);
  });
  return scenes;
}

/* ---------- Fountain ---------- */

const TITLE_KEYS: Record<string, keyof TitlePage> = { title: "title", credit: "credit", author: "author", authors: "author", source: "source", "draft date": "draft", draft: "draft", date: "draft", contact: "contact", "contact info": "contact" };

export type ReadScript = { titlePage: Partial<TitlePage>; lines: ScriptLine[]; /** What Fountain calls the boneyard: cut text a script keeps but never prints. */ omitted: string[] };

export function parseFountain(source: string): ReadScript {
  const omitted: string[] = [];
  const text = source
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/\/\*([\s\S]*?)\*\//g, (_, inside: string) => {
      if (inside.trim()) omitted.push(inside.trim());
      return "";
    });
  const rows = text.split("\n");
  const titlePage: Partial<TitlePage> = {};
  let at = 0;
  while (at < rows.length && !rows[at].trim()) at += 1;
  if (/^(?:title|credit|authors?|source|draft date|date|contact(?: info)?|copyright|notes|revision)\s*:/i.test(rows[at] ?? "")) {
    let key: keyof TitlePage | null = null;
    for (; at < rows.length && rows[at].trim(); at += 1) {
      const start = /^([A-Za-z][\w ]*):\s*(.*)$/.exec(rows[at]);
      const words = plainText((start && !/^\s/.test(rows[at]) ? start[2] : rows[at]).trim());
      if (start && !/^\s/.test(rows[at])) key = TITLE_KEYS[start[1].trim().toLowerCase()] ?? null;
      if (key && words) titlePage[key] = titlePage[key] ? `${titlePage[key]}\n${words}` : words;
    }
  }

  const lines: ScriptLine[] = [];
  /** Notes and section names wait for the card of the scene they come before. */
  let waiting: string[] = [];
  const noteScene = (note: string) => {
    const scene = [...lines].reverse().find((line) => line.type === "scene");
    if (scene) scene.note = scene.note ? `${scene.note}\n${note}` : note;
    else waiting.push(note);
  };
  const add = (line: ScriptLine) => {
    if (line.type === "scene" && waiting.length) {
      line.note = [...waiting, ...(line.note ? [line.note] : [])].join("\n");
      waiting = [];
    }
    lines.push(line);
  };
  const body = rows.slice(at).join("\n").replace(/\[\[([\s\S]*?)\]\]/g, (_, note: string) => `\u0001${note.trim().replace(/\s*\n\s*/g, " ")}\u0002`).split("\n");
  let speaking = false;
  let action: string[] = [];
  const endAction = () => {
    if (action.length) add({ type: "action", text: action.join("\n") });
    action = [];
  };
  const takeNotes = (row: string) => row.replace(/\u0001([^\u0002]*)\u0002/g, (_, note: string) => {
    if (note) noteScene(note);
    return "";
  });
  for (let index = 0; index < body.length; index += 1) {
    const hadNote = body[index].includes("\u0001");
    if (hadNote && /^\s*(?:\u0001[^\u0002]*\u0002\s*)+$/.test(body[index])) endAction();
    const row = takeNotes(body[index]);
    const trimmed = row.trim();
    const last = lines.at(-1);
    if (!trimmed) {
      // Two spaces in the middle of a speech hold its place open.
      if (speaking && row.length >= 2 && !hadNote && last?.type === "dialogue") last.text += "\n";
      else if (!hadNote) {
        speaking = false;
        endAction();
      }
      continue;
    }
    const blankBefore = index === 0 || !body[index - 1].trim() || !action.length && !speaking;
    const blankAfter = !(body[index + 1] ?? "").trim();
    if (speaking) {
      const paren = /^\(([\s\S]*)\)$/.exec(trimmed);
      if (paren) add({ type: "parenthetical", text: paren[1].trim() });
      else {
        const words = trimmed.startsWith("~") ? `*${trimmed.slice(1).trim()}*` : trimmed;
        if (last?.type === "dialogue") last.text += `\n${words}`;
        else add({ type: "dialogue", text: words });
      }
      continue;
    }
    if (/^={3,}$/.test(trimmed)) {
      endAction();
      continue;
    }
    if (/^=(?!=)/.test(trimmed)) {
      endAction();
      noteScene(trimmed.slice(1).trim());
      continue;
    }
    if (/^#{1,6}\s*\S/.test(trimmed)) {
      endAction();
      waiting.push(trimmed.replace(/^#+\s*/, ""));
      continue;
    }
    if (trimmed.startsWith("!!")) {
      endAction();
      add({ type: "shot", text: trimmed.slice(2).trim() });
      continue;
    }
    if (trimmed.startsWith("!")) {
      action.push(row.trimEnd().replace(/^\s*!/, ""));
      continue;
    }
    if (/^\.(?!\.)\s*\S/.test(trimmed) || (blankBefore && SCENE_START.test(`${trimmed} `))) {
      endAction();
      add({ type: "scene", text: trimmed.replace(/^\./, "").replace(/\s*#[^#\n]+#\s*$/, "").trim() });
      continue;
    }
    const centered = /^>\s*([\s\S]*?)\s*<$/.exec(trimmed);
    if (centered) {
      endAction();
      add({ type: "action", text: centered[1], center: true });
      continue;
    }
    if (trimmed.startsWith(">")) {
      endAction();
      add({ type: "transition", text: trimmed.slice(1).trim() });
      continue;
    }
    const plain = plainText(trimmed);
    const capitals = /\p{L}/u.test(plain) && plain === plain.toUpperCase();
    if (blankBefore && blankAfter && capitals && /\bTO:$/.test(plain)) {
      endAction();
      add({ type: "transition", text: trimmed });
      continue;
    }
    const name = plain.replace(/\([^)]*\)/g, "");
    if (trimmed.startsWith("@") || (blankBefore && !blankAfter && /\p{L}/u.test(name) && name === name.toUpperCase() && name.trim().length <= 60 && !/[.!?:]$/.test(name.trim().replace(/\b(?:MR|MRS|MS|DR|ST|JR|SR|NO)\.$/, "")))) {
      endAction();
      add({ type: "character", text: trimmed.replace(/^@/, "").replace(/\s*\^$/, "").trim() });
      speaking = !blankAfter;
      continue;
    }
    action.push(trimmed.startsWith("~") ? `*${trimmed.slice(1).trim()}*` : row.trimEnd().replace(/^\s+(?=\S)/, (spaces) => (spaces.length > 3 ? spaces : "")));
  }
  endAction();
  if (waiting.length) {
    // Written after the last scene, or in a script with none.
    const scene = [...lines].reverse().find((line) => line.type === "scene");
    if (scene) scene.note = [scene.note, ...waiting].filter(Boolean).join("\n");
    else omitted.push(...waiting);
  }
  for (const line of lines) line.text = line.text.replace(/\s+$/, "");
  return { titlePage, lines: withoutContd(lines), omitted };
}

/** A (CONT'D) that would be put there anyway is left to the page. */
export function withoutContd(lines: ScriptLine[]): ScriptLine[] {
  const bare = lines.map((line) => (line.type === "character" && CONTD.test(line.text) ? { ...line, text: line.text.replace(CONTD, "") } : line));
  const auto = continued(bare);
  return lines.map((line, index) => (auto.has(index) ? bare[index] : line));
}

/**
 * `forOthers` writes what every app understands: (CONT'D) spelled out, and a
 * shot, which Fountain has no name for, as action in capitals.
 */
export function buildFountain(lines: ScriptLine[], { titlePage, forOthers = false }: { titlePage?: TitlePage; forOthers?: boolean } = {}): string {
  const parts: string[] = [];
  if (titlePage) {
    const keys: [string, keyof TitlePage][] = [["Title", "title"], ["Credit", "credit"], ["Author", "author"], ["Source", "source"], ["Draft date", "draft"], ["Contact", "contact"]];
    const page = keys.flatMap(([key, field]) => {
      const rows = titlePage[field].split("\n").map((row) => escapeMarks(row.trim())).filter(Boolean);
      return rows.length === 0 ? [] : rows.length === 1 ? [`${key}: ${rows[0]}`] : [`${key}:`, ...rows.map((row) => `    ${row}`)];
    });
    if (page.length && titlePage.title.trim()) parts.push(page.join("\n"));
  }
  const auto = continued(lines);
  let speech: string[] | null = null;
  lines.forEach((line, index) => {
    const text = line.text.replace(/[ \t]+$/gm, "").replace(/^\n+|\n+$/g, "");
    if (!text.trim() && !(line.type === "scene" && line.note)) return;
    // Fountain holds a speech together by having no empty lines in it.
    const spoken = text.split("\n").map((row) => row || "  ").join("\n");
    if (line.type === "parenthetical" || line.type === "dialogue") {
      const words = line.type === "parenthetical" ? `(${text.replace(/\s*\n\s*/g, " ")})` : spoken;
      if (speech) speech.push(words);
      else parts.push(asAction(line.type === "parenthetical" ? words : text));
      if (speech) parts[parts.length - 1] = speech.join("\n");
      return;
    }
    speech = null;
    const flat = text.replace(/\s*\n\s*/g, " ").trim();
    const upper = shoutMarked(flat);
    if (line.type === "scene") {
      const heading = SCENE_START.test(`${upper} `) ? upper : `.${upper || "SCENE"}`;
      parts.push([heading, ...(line.note ?? "").split("\n").map((row) => row.trim()).filter(Boolean).map((row) => `\n= ${row}`)].join("\n"));
    } else if (line.type === "character") {
      const words = `${upper}${forOthers && auto.has(index) ? " (CONT'D)" : ""}`;
      const next = lines[index + 1];
      const speaks = (next?.type === "dialogue" || next?.type === "parenthetical") && next.text.trim();
      const plain = plainText(words).replace(/\([^)]*\)/g, "");
      speech = [!speaks || !/\p{L}/u.test(plain) || /[.!?:]$/.test(plain.trim()) || SCENE_START.test(`${words} `) || /^[!@>~.=#]/.test(words) ? `@${words}` : words];
      parts.push(speech[0]);
    } else if (line.type === "transition") parts.push(/^[^\n]*\bTO:$/.test(plainText(upper)) && !SCENE_START.test(`${upper} `) ? upper : `> ${upper}`);
    else if (line.type === "shot") parts.push(forOthers ? `!${upper}` : `!!${upper}`);
    else parts.push(line.center ? text.split("\n").map((row) => `> ${row.trim()} <`).join("\n\n") : asAction(text));
  });
  return `${parts.join("\n\n")}\n`;
}

/** Capitals for the words, leaving escapes and marks alone. */
const shoutMarked = (text: string) => text.toUpperCase();

/** Action that would be read as something else is marked as action. */
function asAction(text: string): string {
  return text.split("\n").map((row, index, rows) => {
    const plain = plainText(row).trim();
    if (!plain) return row;
    const capitals = /\p{L}/u.test(plain) && plain.replace(/\([^)]*\)/g, "") === plain.replace(/\([^)]*\)/g, "").toUpperCase();
    const risky = /^\s*[!@>~=#.]/.test(row) || SCENE_START.test(`${plain} `) || (capitals && (index < rows.length - 1 || /\bTO:$/.test(plain))) || /^\s{1,3}\S/.test(row);
    return risky ? `!${row}` : row;
  }).join("\n");
}

/* ---------- Typing it ---------- */

/** What Enter starts after each kind of line. */
export const AFTER: Record<Element, Element> = { scene: "action", action: "action", character: "dialogue", parenthetical: "dialogue", dialogue: "action", transition: "scene", shot: "action" };
/** What Tab makes of an empty line. */
export const TAB_EMPTY: Record<Element, Element> = { scene: "action", action: "character", character: "transition", parenthetical: "dialogue", dialogue: "parenthetical", transition: "scene", shot: "action" };
/** What Tab starts after a line with words in it. */
export const TAB_AFTER: Record<Element, Element> = { scene: "action", action: "character", character: "parenthetical", parenthetical: "dialogue", dialogue: "parenthetical", transition: "scene", shot: "character" };
/** What Enter makes of an empty line, instead of adding another. */
export const ENTER_EMPTY: Partial<Record<Element, Element>> = { character: "action", parenthetical: "dialogue", dialogue: "action", transition: "action", shot: "action" };

export const TIMES = ["DAY", "NIGHT", "MORNING", "EVENING", "AFTERNOON", "DAWN", "DUSK", "CONTINUOUS", "LATER", "MOMENTS LATER", "SAME TIME"];
const STARTS = ["INT. ", "EXT. ", "INT./EXT. "];
const TRANSITIONS = ["CUT TO:", "DISSOLVE TO:", "SMASH CUT TO:", "MATCH CUT TO:", "JUMP CUT TO:", "FADE TO:", "FADE OUT.", "FADE IN:", "FADE TO BLACK."];
const SAID_FROM = ["(V.O.)", "(O.S.)", "(O.C.)"];

/** Words already in the script, the most used first. */
export type Known = { names: string[]; places: string[]; times: string[] };

export function knownWords(lines: ScriptLine[], except = -1): Known {
  const count = (values: string[]) => {
    const found = new Map<string, number>();
    for (const value of values) if (value) found.set(value, (found.get(value) ?? 0) + 1);
    return [...found].sort((a, b) => b[1] - a[1]).map(([value]) => value);
  };
  const others = lines.filter((_, index) => index !== except);
  const headings = others.filter((line) => line.type === "scene").map((line) => headingParts(line.text));
  return { names: count(others.filter((line) => line.type === "character").map((line) => speakerOf(line.text))), places: count(headings.map((heading) => heading.place)), times: count(headings.map((heading) => heading.time)) };
}

/**
 * Ways to finish a line, whole, for what is typed so far. `last` is whoever
 * spoke before, who is the least likely to speak next.
 */
export function suggestions(type: Element, typed: string, known: Known, recent: string[] = []): string[] {
  const text = typed.toUpperCase().replace(/^\s+/, "");
  const fits = (options: string[], part: string, lead = "") => [...new Set(options)].filter((option) => option.startsWith(part) && option !== part).map((option) => lead + option).slice(0, 6);
  if (type === "transition") return text ? fits(TRANSITIONS, text) : [];
  if (type === "character") {
    const bracket = /^(.*\S)\s*(\([^)]*)$/.exec(text);
    if (bracket) return fits(SAID_FROM, bracket[2], `${bracket[1]} `);
    // Turn and turn about: the one who spoke before last is offered first.
    const order = [...recent.slice(1), ...known.names.filter((name) => name !== recent[0]), ...recent.slice(0, 1)].filter((name) => known.names.includes(name));
    return fits(order, text);
  }
  if (type !== "scene" || !text) return [];
  const start = /^((?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|I\s*\/\s*E|INT|EXT|EST)\.?\s+)(.*)$/.exec(text);
  if (!start) return fits(STARTS, text);
  const [, inside, rest] = start;
  const dash = /^(.*\S\s+[-–—]\s*)([^-–—]*)$/.exec(rest);
  if (dash) return fits([...known.times.filter((time) => time.length < 24), ...TIMES], dash[2], `${inside}${dash[1].trimEnd()} `);
  return fits(known.places, rest, inside);
}

/** Those who have spoken in this scene, the latest first. */
export function recentSpeakers(lines: ScriptLine[], before: number): string[] {
  const names: string[] = [];
  for (let index = before - 1; index >= 0 && lines[index].type !== "scene"; index -= 1) {
    const name = lines[index].type === "character" ? speakerOf(lines[index].text) : "";
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

/** Moves a scene, with everything in it, to stand before another (or at the end). Null when it would stay put. */
export function sceneMove(lines: ScriptLine[], from: number, before: number): { from: number; to: number; insert: number } | null {
  const scenes = scenesOf(lines);
  const scene = scenes[from];
  if (!scene || before === from || before === from + 1) return null;
  return { from: scene.at, to: scene.end, insert: scenes[before]?.at ?? lines.length };
}
