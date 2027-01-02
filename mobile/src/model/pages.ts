import { t } from "../../../src/i18n";
import { emptyBible } from "../../../src/model/bible";
import { boardEdges, nodeSize, removeLink } from "../../../src/model/board";
import { createId } from "../../../src/model/ids";
import { outlineOf, parseOutline, type Outline } from "../../../src/model/outlinePlan";
import { PAD, joinOutline, marksOf, outlineMarks, type PageFile } from "../../../src/model/phone";
import { BIBLE } from "../../../src/model/phoneBible";
import { moveNotePins } from "../../../src/model/notePins";
import { structureOutline, type Structure } from "../../../src/model/structures";
import type { Board, BoardNode, PhoneMarks, Project, ScratchNote } from "../../../src/model/types";
import type { BibleDoc, BoardDoc, Doc, NotesDoc, OutlineDoc, ScratchDoc, WriteDoc } from "../store";
import type { Book } from "./book";
import { MAX_SCALE, MIN_SCALE, PICTURE_WIDTH, type Canvas, type Idea } from "./board";
import { settle, toMarkdown, type Point } from "./outline";

/**
 * Notes, boards, scratchpad, outline and Story Bible between the phone's own pages and the
 * desktop's book. A page opened from a desktop book keeps that book's version
 * beside it, and goes back as changes to that, so what the phone does not show
 * (a picture's shape, a bent line, a note's color or place) is still there.
 */
export type Home = { title: string; chapters: string[]; base: PhoneMarks; /** Which desktop it came from. */ desk?: string; notes?: ScratchNote[]; board?: Board; pad?: string; outline?: Outline };
export type PageDoc = Exclude<Doc, WriteDoc>;

/** The desktop's bubbles are wider than the phone's, so its boards are laid out wider by as much. */
const SPREAD = 1.4;
const NO_COLOR = "#8b8378";
const whole = Math.round;

function ideaOf(node: BoardNode): Idea {
  const [w, h] = nodeSize(node);
  return {
    id: node.id,
    text: [node.label, node.text].filter((part) => part.trim()).join("\n"),
    x: whole((node.x + w / 2) / SPREAD),
    y: whole((node.y + h / 2) / SPREAD),
    scale: node.kind === "image" ? 1 : Math.min(MAX_SCALE, Math.max(MIN_SCALE, node.scale ?? 1)),
    color: node.color ?? NO_COLOR,
    ...(node.kind === "image" || node.image ? { picture: node.image ?? "", wide: whole((node.kind === "image" ? w : 200) / SPREAD) } : {}),
  };
}

/** A picture's bubble on the desktop, just big enough for all of the picture and a line of caption. */
function pictured(node: BoardNode, idea: Idea): BoardNode {
  const w = whole((idea.wide ?? PICTURE_WIDTH) * idea.scale * SPREAD);
  const h = whole((w - 12) * (idea.tall ?? 0.75) + 12 + (idea.text.trim() ? 26 : 0));
  const { scale: _, ...rest } = node;
  return { ...rest, kind: "image", image: idea.picture, label: "", text: idea.text, w, h, x: whole(idea.x * SPREAD - w / 2), y: whole(idea.y * SPREAD - h / 2) };
}

const pair = (a: string, b: string) => [a, b].sort().join(" ");

export function canvasOf(board: Board): Canvas {
  const seen = new Set<string>();
  const links = boardEdges(board.nodes, board.links, board.bends).flatMap((edge) => {
    const ends = pair(edge.source, edge.target);
    if (seen.has(ends)) return [];
    seen.add(ends);
    return [{ id: edge.id, a: edge.source, b: edge.target }];
  });
  return { ideas: board.nodes.map(ideaOf), links, groups: (board.groups ?? []).map(({ id, name, color, nodeIds }) => ({ id, name, color, ideaIds: nodeIds })) };
}

/** New words for a bubble that may have a title and a note: whichever half is still as it was stays in its place. */
function rewrite(node: BoardNode, text: string): Partial<BoardNode> {
  const [first, ...rows] = text.split("\n");
  const titled = { label: first.trim(), text: rows.join("\n").trim() };
  // A topic is one line, so more rows than that make it a card, with the first as its title.
  if (node.kind === "major") return titled.text ? { ...titled, kind: "sub" } : { label: text.trim(), text: "" };
  if (node.label && node.text && text.startsWith(node.label)) return { label: node.label, text: text.slice(node.label.length).trim() };
  if (node.label && node.text && text.endsWith(node.text)) return { label: text.slice(0, -node.text.length).trim().replace(/\s*\n\s*/g, " "), text: node.text };
  return node.text || node.kind === "image" ? { label: "", text } : titled;
}

export function boardFrom(canvas: Canvas, id: string, name: string, was?: Board): Board {
  const old = new Map(was?.nodes.map((node) => [node.id, node]));
  const nodes = canvas.ideas.map((idea): BoardNode => {
    const node = old.get(idea.id);
    if (!node) {
      // A few words make a topic; more than that reads better as a note.
      const short = idea.text.length <= 40 && !idea.text.includes("\n");
      const made: BoardNode = { id: idea.id, kind: short ? "major" : "sub", label: short ? idea.text : "", text: short ? "" : idea.text, tagIds: [], x: 0, y: 0, color: idea.color, ...(idea.scale === 1 ? {} : { scale: idea.scale }) };
      if (idea.picture) return pictured(made, idea);
      const [w, h] = nodeSize(made);
      return { ...made, x: whole(idea.x * SPREAD - w / 2), y: whole(idea.y * SPREAD - h / 2) };
    }
    const before = ideaOf(node);
    if (idea.picture && idea.picture !== before.picture) return pictured({ ...node, color: idea.color === before.color ? node.color : idea.color }, idea);
    let next = { ...node };
    if (idea.picture === undefined && before.picture !== undefined) {
      const { image: _, w: _w, h: _h, ...plain } = node;
      next = { ...plain, kind: node.kind === "major" ? "major" : "sub" };
    }
    if (idea.x !== before.x) next.x = whole(node.x + (idea.x - before.x) * SPREAD);
    if (idea.y !== before.y) next.y = whole(node.y + (idea.y - before.y) * SPREAD);
    if (idea.color !== before.color) next.color = idea.color;
    if (idea.text !== before.text) Object.assign(next, rewrite(node, idea.text));
    if (idea.scale !== before.scale) {
      if (next.kind === "image") [next.w, next.h] = nodeSize(node).map((side) => whole(side * idea.scale));
      else next.scale = idea.scale;
    }
    return next;
  });
  const ids = new Set(nodes.map((node) => node.id));
  let board: Board = {
    ...(was ?? { id, kind: "brainstorm" as const }),
    name,
    nodes: nodes.map((node) => (node.tagIds.every((tag) => ids.has(tag)) ? node : { ...node, tagIds: node.tagIds.filter((tag) => ids.has(tag)) })),
    links: (was?.links ?? []).filter((link) => ids.has(link.source) && ids.has(link.target)),
  };
  const wanted = new Set(canvas.links.map((link) => pair(link.a, link.b)));
  const had = new Set<string>();
  for (const edge of boardEdges(board.nodes, board.links, board.bends)) {
    had.add(pair(edge.source, edge.target));
    if (!wanted.has(pair(edge.source, edge.target))) board = removeLink({ boards: [board] } as Project, board.id, edge.id).boards[0];
  }
  const fresh = canvas.links.filter((link) => !had.has(pair(link.a, link.b))).map((link) => ({ id: link.id, source: link.a, target: link.b }));
  if (fresh.length) board = { ...board, links: [...(board.links ?? []), ...fresh] };
  const groups = canvas.groups.map(({ id: group, name: called, color, ideaIds }) => ({ id: group, name: called, color, nodeIds: ideaIds }));
  return groups.length || board.groups ? { ...board, groups } : board;
}

/** Acts, chapters and beats as the outline's three levels. A chapter's synopsis is shown under it, to read. */
export function pointsOf(outline: Outline, project?: Project): Point[] {
  /** A beat's point goes by the beat's own id, so that its words can be kept the same in Scenes. */
  const used = new Set<string>();
  const beatId = (chapterId: string | undefined, text: string) => {
    const beat = project?.chapters.find((chapter) => chapter.id === chapterId)?.beats.find((item) => !used.has(item.id) && item.text.trim() === text);
    if (beat) used.add(beat.id);
    return beat?.id ?? createId("point");
  };
  const points = outline.flatMap((act): Point[] => [
    { id: act.id ?? createId("point"), text: act.title ?? t("Draft"), depth: 0 },
    ...act.chapters.flatMap((chapter): Point[] => [
      { id: chapter.id ?? createId("point"), text: chapter.title, depth: 1, ...(chapter.synopsis.trim() ? { note: chapter.synopsis.trim() } : {}) },
      ...chapter.beats.map((text) => ({ id: beatId(chapter.id, text), text, depth: 2 })),
    ]),
  ]);
  return points.length ? points : [{ id: createId("point"), text: "", depth: 0 }];
}

/** A story structure as points to fill in: its parts, with a chapter for each beat and what the beat is for under it. */
export const templatePoints = (structure: Structure): Point[] => pointsOf(structureOutline(structure).map((act) => ({ ...act, chapters: act.chapters.map((chapter) => ({ ...chapter, beats: [] })) })));

export function outlineFrom(points: Point[], was: Outline): Outline {
  const synopses = new Map(was.flatMap((act) => act.chapters).map((chapter) => [chapter.id, chapter.synopsis]));
  const outline: Outline = [];
  for (const point of settle(points.filter((item) => item.text.trim()))) {
    const text = point.text.trim();
    const act = outline.at(-1);
    if (point.depth === 0) outline.push({ id: point.id, title: text, chapters: [] });
    else if (point.depth === 1) act!.chapters.push({ id: point.id, title: text, synopsis: synopses.get(point.id) ?? point.note ?? "", beats: [] });
    else act!.chapters.at(-1)!.beats.push(text);
  }
  return outline;
}

const notesFrom = (doc: NotesDoc): ScratchNote[] =>
  doc.notes.filter((note) => note.text.trim()).map(({ id, createdAt, text, color, pin }) => {
    const { color: _, ...old }: Omit<ScratchNote, "text"> = doc.home?.notes?.find((note) => note.id === id) ?? { id, createdAt, ...(pin ? { pin } : {}) };
    return { ...old, text, ...(color ? { color } : {}) };
  });

/** A page as the file the desktop takes in. */
export function pageFile(doc: PageDoc, name: string): Partial<PageFile> {
  const { home } = doc;
  const file: Partial<PageFile> = home ? { book: { title: home.title, chapters: home.chapters }, base: home.base, desk: home.desk } : {};
  if (doc.mode === "notes") return { ...file, notes: notesFrom(doc) };
  if (doc.mode === "scratch") return { ...file, pads: [home ? { id: PAD, text: doc.text, was: home.pad } : { id: doc.id, title: doc.title.trim(), text: doc.text }] };
  if (doc.mode === "board") return { ...file, boards: [boardFrom(doc.canvas, doc.id, name, home?.board)] };
  if (doc.mode === "bible") return { ...file, bible: doc.bible };
  if (home?.outline) return { ...file, outline: { outline: outlineFrom(doc.points, home.outline), was: outlineMarks(home.outline) } };
  // One started from a template has a line under each chapter, which plain Markdown points would lose.
  if (doc.points.some((point) => point.note)) return { ...file, outline: { outline: outlineFrom(doc.points, []), was: {} } };
  return { ...file, outline: { outline: parseOutline(toMarkdown(doc.points)), was: {} } };
}

/** Whether a page is one of this book's. One from before there were projects is known by its chapters. */
export const belongs = (doc: Doc, book: Book & { id?: string }): doc is PageDoc =>
  doc.mode !== "write" && (doc.book && book.id ? doc.book === book.id : !!doc.home?.chapters.some((id) => book.project.chapters.some((chapter) => chapter.id === id)));

/** What the outline says now, when that is not what the desktop sent. */
export function outlineChanged(doc: OutlineDoc): Outline | null {
  const was = doc.home?.outline ?? [];
  const now = outlineFrom(doc.points, was);
  return JSON.stringify(plainOutline(now)) === JSON.stringify(plainOutline(outlineFrom(pointsOf(was), was))) ? null : now;
}
const plainOutline = (outline: Outline) => outline.map((act) => [act.title, act.chapters.map((chapter) => [chapter.id, chapter.title, chapter.beats])]);

/**
 * A scene's beat is in the book and in its outline. When its words change in
 * one, they change in the other, so the two tabs never disagree. Everything
 * else about the outline is looked over on the desktop before it changes the book.
 */
export function agree(docs: Doc[], changed: Doc): Doc[] {
  const matched = <T extends Doc>(doc: T, next: T) => docs.map((item) => (item.id === doc.id ? next : item));
  if (changed.mode === "write") {
    const words = new Map(changed.project.chapters.flatMap((chapter) => chapter.beats.map((beat) => [beat.id, beat.text])));
    const outline = docs.find((doc): doc is OutlineDoc => doc.mode === "outline" && belongs(doc, changed));
    const differs = (point: Point) => point.depth >= 2 && words.has(point.id) && words.get(point.id)!.trim() !== point.text.trim();
    if (!outline?.points.some(differs)) return docs;
    return matched(outline, { ...outline, points: outline.points.map((point) => (differs(point) ? { ...point, text: words.get(point.id)! } : point)) });
  }
  if (changed.mode !== "outline" || !changed.home) return docs;
  const book = docs.find((doc): doc is WriteDoc => doc.mode === "write" && belongs(changed, doc));
  const words = new Map(changed.points.filter((point) => point.depth >= 2).map((point) => [point.id, point.text]));
  const differs = (beat: { id: string; text: string }) => words.has(beat.id) && words.get(beat.id)!.trim() !== beat.text.trim();
  if (!book?.project.chapters.some((chapter) => chapter.beats.some(differs))) return docs;
  return matched(book, { ...book, project: { ...book.project, chapters: book.project.chapters.map((chapter) => (chapter.beats.some(differs) ? { ...chapter, beats: chapter.beats.map((beat) => (differs(beat) ? { ...beat, text: words.get(beat.id)! } : beat)) } : chapter)) } });
}

/** Notes hold their places in a chapter while its words are written around them. */
export function holdPins(docs: Doc[], before: Doc, after: Doc): Doc[] {
  if (before.mode !== "write" || after.mode !== "write" || before.texts === after.texts) return docs;
  return docs.map((doc) => {
    if (doc.mode !== "notes" || !belongs(doc, after)) return doc;
    const places = new Set(doc.notes.flatMap((note) => note.pin?.chapterId ?? []));
    const notes = [...places].reduce((list, id) => (after.texts[id] === undefined ? list : moveNotePins(list, id, before.texts[id] ?? "", after.texts[id])), doc.notes);
    return notes === doc.notes ? doc : { ...doc, notes };
  });
}

/** The book with what was done on its pages put into it. Its outline goes on its own, since that moves chapters and is looked over first. */
export function foldIn<T extends Book>(book: T, docs: Doc[]): T {
  let project = book.project;
  for (const doc of docs) {
    if (!belongs(doc, book)) continue;
    if (doc.mode === "notes") project = { ...project, scratch: notesFrom(doc) };
    if (doc.mode === "scratch") project = { ...project, pad: doc.text };
    if (doc.mode === "bible") project = { ...project, bible: doc.bible };
    if (doc.mode === "board" && (doc.home?.board || doc.canvas.ideas.length)) {
      const was = doc.home?.board;
      const id = was?.id ?? doc.id;
      const board = boardFrom(doc.canvas, id, doc.title.trim() || was?.name || "Board", was);
      project = { ...project, boards: project.boards.some((item) => item.id === id) ? project.boards.map((item) => (item.id === id ? board : item)) : [...project.boards, board] };
    }
  }
  return project === book.project ? book : { ...book, project };
}

/**
 * The book's own pages, for the other tabs: new ones, and those already here
 * brought up to date. `book` has the phone's work in it, and `desk` is the
 * same book as it came from the desktop.
 */
export function spreadOut(book: Book & { id?: string }, desk: Book, docs: Doc[], base: PhoneMarks = marksOf(desk)): PageDoc[] {
  const { project } = book;
  const mine = docs.filter((doc) => belongs(doc, book));
  const only = (...ids: string[]) => Object.fromEntries(ids.flatMap((id) => (base[id] ? [[id, base[id]]] : [])));
  const from = { title: project.title, chapters: desk.project.chapters.map((chapter) => chapter.id), desk: desk.project.phone?.desk };
  const start = (mode: string) => ({ id: createId(mode), title: project.title, updatedAt: Date.now(), ...(book.id ? { book: book.id } : {}) });
  const out: PageDoc[] = [];

  const notes = project.scratch ?? [];
  const oldNotes = mine.find((doc): doc is NotesDoc => doc.mode === "notes");
  {
    const kept = new Map(oldNotes?.notes.map((note) => [note.id, note]));
    const list = notes.map(({ id, text, createdAt, color, pin }) => ({ id, text, createdAt, recordings: kept.get(id)?.recordings ?? [], ...(color ? { color } : {}), ...(pin ? { pin } : {}) }));
    // A recording is only here, so it stays whatever became of its words.
    const spoken = (oldNotes?.notes ?? []).filter((note) => note.recordings.length && !notes.some((item) => item.id === note.id));
    // In the order they were put in here, with new ones on top.
    const place = (id: string) => oldNotes?.notes.findIndex((note) => note.id === id) ?? -1;
    out.push({ ...(oldNotes ?? start("notes")), mode: "notes", notes: [...spoken, ...list].sort((a, b) => place(a.id) - place(b.id)), home: { ...from, base: only(...(desk.project.scratch ?? []).map((note) => note.id)), notes: desk.project.scratch ?? [] } });
  }
  const oldPad = mine.find((doc): doc is ScratchDoc => doc.mode === "scratch");
  out.push({ ...(oldPad ?? start("scratch")), mode: "scratch", text: project.pad ?? "", home: { ...from, base: only(PAD), pad: desk.project.pad ?? "" } });

  for (const board of project.boards) {
    const old = mine.find((doc): doc is BoardDoc => doc.mode === "board" && (doc.home?.board?.id ?? doc.id) === board.id);
    if (!board.nodes.length && !old) continue;
    const theirs = desk.project.boards.find((item) => item.id === board.id) ?? board;
    out.push({ ...(old ?? start("board")), title: board.name, mode: "board", canvas: canvasOf(board), home: { ...from, base: only(board.id), board: theirs } });
  }

  const outline = outlineOf(desk.project);
  const oldOutline = mine.find((doc): doc is OutlineDoc => doc.mode === "outline");
  const was = oldOutline?.home?.outline;
  const changed = oldOutline && (was || oldOutline.home) ? outlineChanged(oldOutline) : null;
  const points = pointsOf(changed ? joinOutline(desk.project, { outline: changed, was: was ? outlineMarks(was) : {} }) : outline, project);
  out.push({ ...(oldOutline ?? start("outline")), mode: "outline", points, home: { ...from, base: {}, outline } });

  const oldBible = mine.find((doc): doc is BibleDoc => doc.mode === "bible");
  out.push({ ...(oldBible ?? start("bible")), mode: "bible", bible: project.bible ?? emptyBible(), home: { ...from, base: only(...Object.keys(base).filter((id) => id === BIBLE || id.startsWith(`${BIBLE}:`))) } });
  return out;
}
