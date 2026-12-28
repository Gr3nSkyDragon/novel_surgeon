import { lineUp } from "./compare";
import { createId } from "./ids";
import { inlinesText, type Inline, type ProseBlock } from "./markdown";
import { paperOf, PROSE, type Paper } from "./paper";
import type { Project } from "./types";

/**
 * Revision passes. While a pass is on, whatever changes in a chapter is that
 * pass's work, however it changed: typed, replaced, restored or brought in.
 * Nothing is written into the chapters. The book only keeps what each chapter
 * said when a pass first touched it, and the marks are worked out by comparing
 * that with the words there now, so they can't go stale and never reach an
 * export. Keeping a change writes it into what the chapter "said before".
 */
export type RevisionPass = { id: string; name: string; color: string; /** When it began, in milliseconds since the epoch. */ at: number };
/** A chapter's words as they were when a pass first touched it. */
export type Base = { pass: string; text: string };
export type Revision = {
  /** Oldest first. */
  passes: RevisionPass[];
  /** The pass that new changes belong to. Unset, nothing new is marked. */
  active?: string;
  /** By chapter, in the order of the passes. */
  bases: Record<string, Base[]>;
};

/** One change: words that went from a place, words that came there, or both. */
export type Mark = {
  id: string;
  pass: string;
  /** The paragraph it is in, counted as pins count them. For a paragraph that went, the one it stood before. */
  block: number;
  at: number;
  /** How many characters came. */
  length: number;
  /** The words that came. */
  came: string;
  /** The words that went. */
  gone: Inline[];
  /** A whole paragraph or scene break that came or went. */
  whole?: "new" | "gone";
  /** The paragraph that went. */
  was?: ProseBlock;
};

export const PASS_COLORS = ["#2f7fc4", "#c2513c", "#3f9a5c", "#9259b8", "#c08a1c", "#1f9a9a", "#c2478a", "#6a7683"];
/** What passes are usually for, in the order they are usually done. */
export const PASS_IDEAS = ["Structure", "Character", "Scenes", "Dialogue", "Line edit", "Proofread"];

const inlinesOf = (block: ProseBlock): Inline[] => (block.type === "scene" ? [] : block.inlines);
const textOf = (block: ProseBlock) => inlinesText(inlinesOf(block));
const print = (block: ProseBlock) => JSON.stringify(block);

/* ---------- Passes ---------- */

export const passesOf = (project: Project | null | undefined): RevisionPass[] => project?.revision?.passes ?? [];
export const activePass = (project: Project | null | undefined): RevisionPass | undefined => passesOf(project).find((pass) => pass.id === project?.revision?.active);

const withRevision = (project: Project, revision: Revision | undefined): Project => {
  const { revision: _old, ...rest } = project;
  return revision?.passes.length ? { ...rest, revision } : rest;
};

export function startPass(project: Project, name: string, at = Date.now()): Project {
  const { passes, bases } = project.revision ?? { passes: [], bases: {} };
  const used = new Set(passes.map((pass) => pass.color));
  const pass: RevisionPass = { id: createId("pass"), name: name.trim() || `Pass ${passes.length + 1}`, color: PASS_COLORS.find((color) => !used.has(color)) ?? PASS_COLORS[passes.length % PASS_COLORS.length], at };
  return withRevision(project, { passes: [...passes, pass], active: pass.id, bases });
}

/** Goes on with the newest pass, or stops marking. An older pass can't go on: later changes lie on top of it. */
export function setActive(project: Project, on: boolean): Project {
  const { revision } = project;
  if (!revision) return project;
  const { active: _active, ...rest } = revision;
  return withRevision(project, on ? { ...rest, active: rest.passes[rest.passes.length - 1].id } : rest);
}

export function updatePass(project: Project, id: string, patch: Partial<Pick<RevisionPass, "name" | "color">>): Project {
  const { revision } = project;
  return revision ? withRevision(project, { ...revision, passes: revision.passes.map((pass) => (pass.id === id ? { ...pass, ...patch } : pass)) }) : project;
}

function dropPass(project: Project, id: string): Project {
  const { revision } = project;
  if (!revision) return project;
  const { active, ...rest } = revision;
  const bases = Object.fromEntries(Object.entries(rest.bases).map(([chapterId, list]) => [chapterId, list.filter((base) => base.pass !== id)] as const).filter(([, list]) => list.length));
  return withRevision(project, { ...rest, ...(active && active !== id ? { active } : {}), passes: rest.passes.filter((pass) => pass.id !== id), bases });
}

/** Remembers what chapters said before the running pass changes them for the first time. */
export function touch(project: Project, before: Record<string, string>, after: Record<string, string>): Project {
  const { revision } = project;
  const pass = revision?.active;
  if (!revision || !pass) return project;
  let bases = revision.bases;
  for (const [id, text] of Object.entries(after)) {
    if (before[id] === undefined || before[id] === text || bases[id]?.some((base) => base.pass === pass)) continue;
    bases = { ...bases, [id]: [...(bases[id] ?? []), { pass, text: before[id] }] };
  }
  return bases === revision.bases ? project : { ...project, revision: { ...revision, bases } };
}

/** Undoing something else must not lose sight of what was changed since: what the chapters said before comes along. */
export function carryBases(restored: Project, current: Project, texts: Record<string, string>): Project {
  if (!restored.revision || !current.revision || restored.revision.bases === current.revision.bases) return restored;
  const passes = restored.revision.passes.map((pass) => pass.id);
  let bases = restored.revision.bases;
  for (const [id, list] of Object.entries(current.revision.bases)) {
    const have = bases[id] ?? [];
    const missing = list.filter((base) => passes.includes(base.pass) && texts[id] !== undefined && base.text !== texts[id] && !have.some((item) => item.pass === base.pass));
    if (missing.length) bases = { ...bases, [id]: [...have, ...missing].sort((left, right) => passes.indexOf(left.pass) - passes.indexOf(right.pass)) };
  }
  return bases === restored.revision.bases ? restored : { ...restored, revision: { ...restored.revision, bases } };
}

/* ---------- What each pass changed ---------- */

/** Everything the passes changed in a chapter, in reading order. A word belongs to the latest pass that put it there. */
export function marksIn(bases: Base[], current: string, { read }: Paper = PROSE): Mark[] {
  const now = read(current);
  /** Whose each character is, or a scene break as a whole. */
  const owners = now.map((block) => new Array<string | undefined>(Math.max(1, textOf(block).length)));
  const marks: Mark[] = [];
  for (const { pass, text } of [...bases].reverse()) {
    const later = [...marks];
    let next = 0;
    for (const { from, to, op, pieces } of lineUp(read(text), now)) {
      const block = next;
      if (to) next += 1;
      if (op === "same") continue;
      if (!to) {
        const same = later.some((mark) => mark.whole === "gone" && mark.block === block && print(mark.was!) === print(from!));
        if (!same) marks.push(marked({ pass, block, at: 0, length: 0, came: "", gone: inlinesOf(from!), whole: "gone", was: from! }));
        continue;
      }
      const owner = owners[block];
      if (to.type === "scene") {
        if (!owner[0]) marks.push(marked({ pass, block, at: 0, length: 0, came: "", gone: [], whole: "new" }));
        owner[0] ??= pass;
        continue;
      }
      const said = textOf(to);
      const size = said.length;
      let at = 0;
      let gone: Inline[] = [];
      const settle = (length: number) => {
        // Words an earlier look already showed as gone from here went in a later pass.
        const left = without(gone, later.filter((mark) => mark.block === block && !mark.whole && mark.at >= at - 1 && mark.at <= at + length + 1).map((mark) => inlinesText(mark.gone)));
        gone = [];
        let first = true;
        for (let start = at; start < at + length; ) {
          let end = start;
          while (end < at + length && !!owner[end] === !!owner[start]) end += 1;
          if (!owner[start]) {
            owner.fill(pass, start, end);
            marks.push(marked({ pass, block, at: start, length: end - start, came: said.slice(start, end), gone: first ? left : [], ...(!from && start === 0 && end === size ? { whole: "new" as const } : {}) }));
            first = false;
          }
          start = end;
        }
        if (first && left.length) marks.push(marked({ pass, block, at, length: 0, came: "", gone: left }));
        at += length;
      };
      pieces.forEach((piece, index) => {
        const { op: fate, ...inline } = piece;
        if (fate === "gone") {
          gone.push(inline);
          if (pieces[index + 1]?.op === "same" || index === pieces.length - 1) settle(0);
        } else if (fate === "new") {
          // A run of new words in more than one style is one change.
          const length = piece.text.length;
          settle(length);
        } else at += piece.text.length;
      });
    }
  }
  return marks.sort((left, right) => left.block - right.block || Number(right.whole === "gone") - Number(left.whole === "gone") || left.at - right.at);
}

function marked(mark: Omit<Mark, "id">): Mark {
  return { id: [mark.pass, mark.block, mark.at, mark.length, mark.whole ?? "", inlinesText(mark.gone)].join("|"), ...mark };
}

function without(gone: Inline[], later: string[]): Inline[] {
  const text = inlinesText(gone);
  if (!text.trim() || later.some((other) => other.includes(text))) return text.trim() ? [] : gone;
  const taken = later.find((other) => other.trim() && text.includes(other));
  if (!taken) return gone;
  const left = text.replace(taken, "").replace(/\s{2,}/g, " ");
  return left.trim() ? [{ text: left }] : [];
}

const memory = new Map<string, { bases: Base[]; text: string; marks: Mark[] }>();
const NONE: Mark[] = [];

/** The same, remembered until the chapter changes. */
export function chapterMarks(project: Project, texts: Record<string, string>, chapterId: string): Mark[] {
  const bases = project.revision?.bases[chapterId];
  if (!bases?.length) return NONE;
  const text = texts[chapterId] ?? "";
  const hit = memory.get(chapterId);
  if (hit && hit.bases === bases && hit.text === text) return hit.marks;
  const marks = marksIn(bases, text, paperOf(project));
  memory.set(chapterId, { bases, text, marks });
  return marks;
}

/* ---------- Keeping and putting back ---------- */

/** What the chapter said before, with some changes written into it, so that they are no longer marked. `others` are the marks that stay. */
function settleBase(base: string, now: ProseBlock[], kept: Mark[], others: Mark[], { read, write }: Paper): string {
  const out: ProseBlock[] = [];
  let next = 0;
  for (const { from, to, op, pieces } of lineUp(read(base), now)) {
    const block = next;
    if (to) next += 1;
    if (op === "same") {
      out.push(to!);
      continue;
    }
    const here = kept.filter((mark) => mark.block === block);
    const staying = others.filter((mark) => mark.block === block);
    if (!to) {
      if (staying.some((mark) => mark.whole === "gone" && print(mark.was!) === print(from!))) out.push(from!);
      continue;
    }
    if (to.type === "scene") {
      if (here.some((mark) => mark.whole === "new")) out.push(to);
      continue;
    }
    const spans = here.filter((mark) => mark.whole !== "gone");
    const inlines: Inline[] = [];
    let at = 0;
    for (const { op: fate, ...inline } of pieces) {
      if (fate === "gone") {
        // Words that went are still waiting only if a mark that stays shows them as gone from here.
        const waiting = staying.some((mark) => {
          const gone = inlinesText(mark.gone);
          return mark.whole !== "gone" && !!gone && at >= mark.at - 1 && at <= mark.at + mark.length + 1 && (gone.includes(inline.text) || inline.text.includes(gone));
        });
        if (waiting) inlines.push(inline);
        continue;
      }
      if (fate === "same") inlines.push(inline);
      else {
        const start = at;
        const text = [...inline.text.matchAll(/[\s\S]/g)].map((match, index) => (spans.some((mark) => start + index >= mark.at && start + index < mark.at + mark.length) ? match[0] : "")).join("");
        if (text) inlines.push({ ...inline, text });
      }
      at += inline.text.length;
    }
    if (from || inlinesText(inlines).trim()) out.push({ ...to, inlines: joined(inlines) });
  }
  return write(out);
}

/** Neighbors in one style, as one run: reading and writing Markdown needs them so. */
function joined(inlines: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const inline of inlines) {
    const last = out[out.length - 1];
    if (last && last.note === undefined && inline.note === undefined && !!last.bold === !!inline.bold && !!last.italic === !!inline.italic && !!last.underline === !!inline.underline) last.text += inline.text;
    else if (inline.text) out.push({ ...inline });
  }
  return out;
}

/** Keeps these changes: the words stay as they are, and stop being marked. */
export function keepMarks(project: Project, chapterId: string, text: string, marks: Mark[]): Project {
  const { revision } = project;
  const list = revision?.bases[chapterId];
  if (!revision || !list || !marks.length) return project;
  const paper = paperOf(project);
  const now = paper.read(text);
  const whole = paper.write(now);
  const kept = new Set(marks.map((mark) => mark.id));
  const others = marksIn(list, text, paper).filter((mark) => !kept.has(mark.id));
  const next = list.map((base) => ({ ...base, text: settleBase(base.text, now, marks, others, paper) })).filter((base) => base.text !== whole);
  const { [chapterId]: _old, ...rest } = revision.bases;
  return { ...project, revision: { ...revision, bases: next.length ? { ...rest, [chapterId]: next } : rest } };
}

/** The chapter with these changes taken back: words that came go, and words that went return. */
export function putBack(text: string, marks: Mark[], { read, write }: Paper = PROSE): string {
  const blocks: (ProseBlock | null)[][] = [...read(text).map((block) => [block]), []];
  for (const mark of [...marks].reverse()) {
    const spot = blocks[Math.min(mark.block, blocks.length - 1)];
    if (mark.whole === "gone") {
      spot.unshift(mark.was!);
      continue;
    }
    const index = spot.length - 1;
    const block = spot[index];
    if (!block) continue;
    if (mark.whole === "new") {
      spot[index] = null;
      continue;
    }
    if (block.type === "scene") continue;
    spot[index] = { ...block, inlines: joined([...cut(block.inlines, 0, mark.at), ...mark.gone, ...cut(block.inlines, mark.at + mark.length)]) };
  }
  return write(blocks.flat().filter((block): block is ProseBlock => !!block && (block.type === "scene" || !!textOf(block).trim())));
}

function cut(inlines: Inline[], from: number, to = Infinity): Inline[] {
  let at = 0;
  return inlines.flatMap((inline) => {
    const start = Math.max(0, from - at);
    const end = Math.min(inline.text.length, to - at);
    at += inline.text.length;
    return end > start ? [{ ...inline, text: inline.text.slice(start, end) }] : [];
  });
}

/** The same change, placed in what the chapter said before a later pass, where its words still stand. */
function placedIn(base: string, now: ProseBlock[], mark: Mark, { read }: Paper): Mark | null {
  let [old, next] = [0, 0];
  for (const { from, to, pieces } of lineUp(read(base), now)) {
    if (to && next === mark.block) {
      if (mark.whole === "gone") return { ...mark, block: old };
      if (!from) return null;
      let [was, is] = [0, 0];
      for (const { op, text } of pieces) {
        if (op === "same" && mark.at >= is && mark.at <= is + text.length && (mark.at < is + text.length || !mark.length)) return { ...mark, block: old, at: was + mark.at - is };
        if (op !== "new") was += text.length;
        if (op !== "gone") is += text.length;
      }
      return from.type === "scene" ? { ...mark, block: old } : null;
    }
    if (from) old += 1;
    if (to) next += 1;
  }
  return mark.whole === "gone" ? { ...mark, block: old } : null;
}

/** Takes changes back out of a chapter, and out of what later passes found there, so that it is not marked as their doing. */
export function takeBack(project: Project, chapterId: string, text: string, marks: Mark[]): { project: Project; text: string } {
  const paper = paperOf(project);
  const after = putBack(text, marks, paper);
  const { revision } = project;
  const list = revision?.bases[chapterId];
  if (!revision || !list) return { project, text: after };
  const order = revision.passes.map((pass) => pass.id);
  const now = paper.read(text);
  const next = list.map((base) => {
    const earlier = marks.filter((mark) => order.indexOf(mark.pass) < order.indexOf(base.pass)).flatMap((mark) => placedIn(base.text, now, mark, paper) ?? []);
    return earlier.length ? { ...base, text: putBack(base.text, earlier, paper) } : base;
  });
  return { project: { ...project, revision: { ...revision, bases: { ...revision.bases, [chapterId]: next } } }, text: after };
}

/** Keeps everything a pass changed and lets go of the pass. */
export function finishPass(project: Project, texts: Record<string, string>, id: string): Project {
  let next = project;
  for (const chapterId of Object.keys(project.revision?.bases ?? {})) {
    const marks = marksIn(project.revision!.bases[chapterId], texts[chapterId] ?? "", paperOf(project)).filter((mark) => mark.pass === id);
    next = keepMarks(next, chapterId, texts[chapterId] ?? "", marks);
  }
  return dropPass(next, id);
}

/** Takes back everything a pass changed and lets go of the pass. `texts` are only the chapters that differ. */
export function withoutPass(project: Project, texts: Record<string, string>, id: string): { project: Project; texts: Record<string, string> } {
  const out: Record<string, string> = {};
  let next = project;
  for (const [chapterId, bases] of Object.entries(project.revision?.bases ?? {})) {
    const text = texts[chapterId];
    if (text === undefined) continue;
    const marks = marksIn(bases, text, paperOf(project)).filter((mark) => mark.pass === id);
    if (!marks.length) continue;
    const last = bases[bases.length - 1];
    if (last.pass === id) out[chapterId] = last.text; // Nothing on top of it: the chapter simply goes back to what it said.
    else {
      const back = takeBack(next, chapterId, text, marks);
      next = back.project;
      out[chapterId] = back.text;
    }
  }
  return { project: dropPass(next, id), texts: out };
}

export function countMarks(marks: Mark[]): { changes: number; added: number; removed: number } {
  const words = (text: string) => text.match(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu)?.length ?? 0;
  return { changes: marks.length, added: marks.reduce((sum, mark) => sum + words(mark.came), 0), removed: marks.reduce((sum, mark) => sum + words(inlinesText(mark.gone)), 0) };
}

/* ---------- Chapters cut in two and joined ---------- */

/** Gives each part of a split chapter its share of what the chapter said before. `starts` is where each new chapter's words begin in the whole. */
export function splitBases(project: Project, id: string, added: string[], before: string, parts: string[], starts: { from: number; start: number }[], whole: ProseBlock[]): Project {
  const { revision } = project;
  const list = revision?.bases[id];
  if (!revision || !list) return project;
  const ids = [id, ...added];
  const texts = [before, ...parts];
  const bases = { ...revision.bases };
  for (const chapterId of ids) delete bases[chapterId];
  for (const base of list) {
    const shares: ProseBlock[][] = ids.map(() => []);
    let next = 0;
    for (const { from, to } of lineUp(PROSE.read(base.text), whole)) {
      let part = 0;
      starts.forEach((start, index) => {
        if (next >= start.from) part = index + 1;
      });
      // The scene break or heading that became the chapter break is in neither.
      const glue = part > 0 && !!to && next < starts[part - 1].start;
      if (to) next += 1;
      if (from && !glue) shares[part].push(from);
    }
    ids.forEach((chapterId, index) => {
      const text = PROSE.write(shares[index]);
      if (text !== PROSE.write(PROSE.read(texts[index]))) bases[chapterId] = [...(bases[chapterId] ?? []), { pass: base.pass, text }];
    });
  }
  return { ...project, revision: { ...revision, bases } };
}

/** Joins what chapters said before, as their words are joined. */
export function mergeBases(project: Project, ids: string[], texts: Record<string, string>, scenes: boolean): Project {
  const { revision } = project;
  if (!revision || !ids.some((id) => revision.bases[id])) return project;
  const bases = { ...revision.bases };
  for (const id of ids) delete bases[id];
  const joinedBases = revision.passes.flatMap(({ id: pass }, index): Base[] => {
    if (!ids.some((id) => revision.bases[id]?.some((base) => base.pass === pass))) return [];
    // A chapter this pass did not touch said what the next pass that did found there, or what it says now.
    const later = revision.passes.slice(index).map((item) => item.id);
    const said = ids.map((id) => (later.flatMap((next) => revision.bases[id]?.find((base) => base.pass === next) ?? [])[0]?.text ?? texts[id] ?? "").trim()).filter(Boolean);
    return [{ pass, text: said.join(scenes ? "\n\n---\n\n" : "\n\n") }];
  });
  if (joinedBases.length) bases[ids[0]] = joinedBases;
  return { ...project, revision: { ...revision, bases } };
}

export function parseRevision(value: unknown, chapterIds: string[]): Revision | undefined {
  if (!value || typeof value !== "object") return undefined;
  const raw = value as Record<string, unknown>;
  const passes = (Array.isArray(raw.passes) ? raw.passes : []).flatMap((item): RevisionPass[] => {
    if (!item || typeof item.id !== "string") return [];
    return [{ id: item.id, name: typeof item.name === "string" ? item.name.slice(0, 120) : "", color: typeof item.color === "string" && /^#[0-9a-f]{6}$/i.test(item.color) ? item.color : PASS_COLORS[0], at: typeof item.at === "number" ? item.at : 0 }];
  });
  if (!passes.length) return undefined;
  const order = passes.map((pass) => pass.id);
  const bases: Revision["bases"] = {};
  for (const [id, list] of Object.entries((raw.bases as Record<string, unknown>) ?? {})) {
    if (!chapterIds.includes(id) || !Array.isArray(list)) continue;
    const kept = list.filter((base): base is Base => !!base && order.includes(base.pass) && typeof base.text === "string").sort((left, right) => order.indexOf(left.pass) - order.indexOf(right.pass));
    if (kept.length) bases[id] = kept.map(({ pass, text }) => ({ pass, text }));
  }
  return { passes, ...(typeof raw.active === "string" && order.includes(raw.active) ? { active: raw.active } : {}), bases };
}
