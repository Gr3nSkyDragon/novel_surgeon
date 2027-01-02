import { t } from "../../src/i18n";
import { inCell, table, unsavedRow } from "../../src/components/table";
import { Extension } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Editor } from "@tiptap/react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { docToProse, proseToDoc, wordCount, type EditorDoc } from "../../src/model/markdown";
import { isLoose } from "../../src/model/project";
import { splitDoc } from "../../src/model/splitChapter";
import { joinSpoken } from "../../src/model/scratch";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { addAfter, chapters, dropChapter, setAside, shiftChapter, splitAfter, titleChapter } from "./model/book";
import { ReadBar } from "./ReadBar";
import { ReaderScreen } from "./ReaderScreen";
import type { Bookmark } from "./readerTaste";
import { currentSettings, useSettings } from "./settings";
import { sceneStart } from "./model/scenes";
import { ScenesScreen } from "./ScenesScreen";
import { SnapshotsSheet } from "./SnapshotsSheet";
import { addNote, dropEmpty, patchNote, type Note } from "./model/notes";
import { projectOf, type Doc, type NotesDoc, type WriteDoc } from "./store";
import { footnote } from "../../src/components/footnote";
import { inset, picture } from "../../src/components/picture";
import { picturesIn } from "../../src/model/pictures";
import { setPictureUrls } from "../../src/state/pictureUrls";
import { usePictures } from "./PictureSheet";
import { bookLanguage } from "../../src/model/bookLanguage";
import { applyBookLanguage } from "../../src/state/bookSheet";
import { box } from "../../src/components/box";
import { verse } from "../../src/components/verse";
import type { Voice } from "./VoiceBar";
import { useDictation, usePartial } from "./voice/dictation";
import { canRead, pauseReading, readFrom, setReadingSource, stopReading, useReading } from "./voice/reading";

/** Lights up the line being read aloud. */
const reading = new PluginKey<DecorationSet>("reading");
const readingLight = Extension.create({
  name: "readingLight",
  addProseMirrorPlugins: () => [
    new Plugin({
      key: reading,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, old) => (tr.getMeta(reading) as DecorationSet | undefined) ?? old.map(tr.mapping, tr.doc),
      },
      props: { decorations: (state) => reading.getState(state) },
    }),
  ],
});

/** Words being dictated right now, shown at the cursor before they are part of the chapter. */
const saying = new PluginKey<string>("saying");
const sayingShown = Extension.create({
  name: "saying",
  addProseMirrorPlugins: () => [
    new Plugin<string>({
      key: saying,
      state: { init: () => "", apply: (tr, old) => (tr.getMeta(saying) as string | undefined) ?? old },
      props: {
        decorations: (state) => {
          const text = saying.getState(state);
          if (!text) return null;
          const { $from } = state.selection;
          const before = $from.parent.textBetween(0, $from.parentOffset);
          const words = document.createElement("span");
          words.className = "live-words";
          words.textContent = before.trim() && !text.startsWith("\n") ? joinSpoken(before, text).slice(before.length) : text;
          return DecorationSet.create(state.doc, [Decoration.widget($from.pos, words, { side: -1, key: `saying:${text}` })]);
        },
      },
    }),
  ],
});

/** What a chapter can hold is what the desktop saves: paragraphs, bold, italics, quotes, poetry and scene breaks. The app does its own undo. */
const EXTENSIONS = [
  StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false, code: false, codeBlock: false, link: false, undoRedo: false }),
  readingLight,
  sayingShown,
  verse,
  table,
  box,
  footnote,
  picture,
  inset,
];

/** Where the cursor was in each chapter, while the app is open. */
const places = new Map<string, number>();

type Props = { doc: WriteDoc; docs: Doc[]; change: (doc: Doc, key?: string) => void; turn: (doc: WriteDoc) => void; undo: () => void; voice: Voice; leave: (act: () => void) => void; reader: boolean; closeReader: () => void; /** Only the page shows. */ bare: boolean; setTyping: (typing: boolean) => void };

export function WriteScreen({ doc, docs, change, turn, undo, voice, leave, reader, closeReader, bare, setTyping }: Props) {
  const [listing, setListing] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [gone, setGone] = useState<{ title: string; from: WriteDoc; project: WriteDoc["project"]; texts: WriteDoc["texts"] } | null>(null);
  const latest = useRef(doc);
  latest.current = doc;
  const list = chapters(doc);
  const aside = setAside(doc);
  const index = list.findIndex((chapter) => chapter.id === doc.at);
  const open = list[index] ?? aside.find((chapter) => chapter.id === doc.at) ?? list[0];
  const next = index < 0 ? list[0] : list[index + 1];
  const prose = doc.texts[open.id] ?? "";
  const { chapterId: reads } = useReading();
  const dictating = useDictation().phase !== "idle";
  // A chapter picked by hand ends the reading; one it reads on into opens by itself.
  const go = (at: string) => leave(() => (stopReading(), turn({ ...latest.current, at })));
  useLayoutEffect(() => {
    setReadingSource({ order: list.map((chapter) => chapter.id), title: (id) => latest.current.project.chapters.find((chapter) => chapter.id === id)?.title ?? "", text: (id) => latest.current.texts[id] ?? "" });
  });
  useEffect(() => stopReading, []);
  useEffect(() => {
    if (reads && !reader && reads !== latest.current.at) turn({ ...latest.current, at: reads });
  }, [reads, reader, turn]);
  useEffect(() => {
    if (dictating) pauseReading();
  }, [dictating]);
  const add = () => leave(() => (stopReading(), change(addAfter(latest.current))));
  const drop = (id: string, title: string) =>
    leave(() => {
      stopReading();
      const from = latest.current;
      const after = dropChapter(from, id);
      change(after);
      setGone({ title, from, project: after.project, texts: after.texts });
    });

  const entry = (chapter: (typeof list)[number]) => (
    <button type="button" onClick={() => (setListing(false), go(chapter.id))}>
      {chapter.title || t("Untitled Chapter")}
      <small>{t("{wordCount} words", { wordCount: wordCount(doc.texts[chapter.id] ?? "").toLocaleString() })}</small>
    </button>
  );

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 6000);
    return () => clearTimeout(timer);
  }, [gone]);

  const { project, texts } = doc;
  const book = useMemo(() => chapters({ project, texts, at: "" }).map(({ id, title, subtitle, epigraph }) => ({ id, title, subtitle, epigraph, prose: texts[id] ?? "" })), [project, texts]);
  const inText = useMemo(() => picturesIn(Object.values(texts)), [texts]);
  const { pictures } = usePictures(inText, doc.id);
  useEffect(() => setPictureUrls(pictures), [pictures]);
  useEffect(() => void applyBookLanguage(project, ":root :is(.prose, .strip)"), [project]);
  /** A place to open the chapter at, from the reader. */
  const [start, setStart] = useState<Bookmark | null>(null);
  const shut = useCallback(() => (stopReading(), setStart(null), closeReader()), [closeReader]);
  const notes = docs.find((item): item is NotesDoc => item.mode === "notes" && projectOf(item) === doc.id);
  const pinned = useMemo(() => (notes?.notes ?? []).filter((item) => item.pin), [notes]);
  /** From the reader. With no words left, it goes. */
  const note = ({ id, text, pin }: Pick<Note, "text"> & Partial<Note>) => {
    if (!notes) return;
    const added = id ? null : addNote(notes.notes, text);
    const list = added ? patchNote(added.notes, added.id, () => ({ pin })) : patchNote(notes.notes, id!, () => ({ text }));
    change({ ...notes, notes: id ? dropEmpty(list, id) : list });
  };
  if (reader) {
    const edit = (place: Bookmark) => (stopReading(), setStart(place), turn({ ...latest.current, at: place.chapterId }), closeReader());
    return (
      <main className="write">
        <ReaderScreen bookId={doc.id} language={bookLanguage(doc.project)} title={doc.title} chapters={book} notes={pinned} onNote={note} writing={open.id} onClose={shut} onEdit={edit} />
      </main>
    );
  }

  if (planning) {
    return (
      <main className="write">
        <ScenesScreen
          doc={doc}
          docs={docs}
          change={change}
          voice={voice}
          onClose={() => leave(() => setPlanning(false))}
          onWrite={({ chapterId, index: at }) => leave(() => {
            setStart({ chapterId, block: sceneStart(doc.texts[chapterId] ?? "", at), at: 0 });
            setPlanning(false);
            turn({ ...latest.current, at: chapterId });
          })}
        />
      </main>
    );
  }

  return (
    <main className="write">
      <Chapter
        start={start?.chapterId === open.id ? start : null}
        key={open.id}
        id={open.id}
        title={open.title}
        prose={prose}
        onTitle={(title) => change(titleChapter(latest.current, open.id, title), `title ${open.id}`)}
        onProse={(text, spoken) => change({ ...latest.current, texts: { ...latest.current.texts, [open.id]: text } }, spoken ? "" : `text ${open.id}`)}
        undo={undo}
        bare={bare}
        setTyping={setTyping}
        // Cut Content has no next chapter to go on to.
        onSplit={index < 0 ? undefined : (before, after) => leave(() => {
          stopReading();
          const split = splitAfter(latest.current, before, after);
          // The writing goes on at the top of the new chapter.
          places.set(split.at, 1);
          change(split);
        })}
        onRead={(block, at) => leave(() => readFrom({ chapterId: open.id, block, at }))}
        voice={voice}
        after={
          <button type="button" className="onward" onClick={() => (next ? go(next.id) : add())}>
            <Icon name={next ? "next" : "plus"} />
            {next ? next.title || t("Untitled Chapter") : t("New Chapter")}
          </button>
        }
        chapterButton={
          <button type="button" className="which" aria-label={index < 0 ? t("Chapters. {x} open", { x: isLoose(doc.project, open.id) ? t("A loose page") : t("One from Cut Content") }) : t("Chapters. Chapter {index} of {list} open", { index: index + 1, list: list.length })} onClick={() => setListing(true)}>
            <Icon name="pages" />
            {index < 0 ? (isLoose(doc.project, open.id) ? t("Loose") : t("Cut")) : `${index + 1}/${list.length}`}
          </button>
        }
      />
      {listing && (
        <Sheet title={t("Chapters")} onClose={() => setListing(false)}>
          <div className="actions">
            <button type="button" onClick={() => leave(() => (stopReading(), setListing(false), setPlanning(true)))}>{t("Scenes")}</button>
            <button type="button" onClick={() => leave(() => (setListing(false), setSnapping(true)))}>{t("Snapshots")}</button>
          </div>
          <ul className="pages chapters">
            {list.map((chapter, at) => (
              <li key={chapter.id} className={chapter.id === doc.at ? "current" : ""}>
                {entry(chapter)}
                <button type="button" className="icon" aria-label={t("Move {title} up", { title: chapter.title })} disabled={at === 0} onClick={() => change(shiftChapter(doc, chapter.id, -1))}>
                  <Icon name="up" />
                </button>
                <button type="button" className="icon" aria-label={t("Move {title} down", { title: chapter.title })} disabled={at === list.length - 1} onClick={() => change(shiftChapter(doc, chapter.id, 1))}>
                  <Icon name="down" />
                </button>
                <button type="button" className="icon" aria-label={t("Delete {title}", { title: chapter.title })} disabled={list.length < 2} onClick={() => drop(chapter.id, chapter.title || t("Untitled Chapter"))}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
            {[true, false].map((loose) => {
              const some = aside.filter((chapter) => isLoose(doc.project, chapter.id) === loose);
              return some.length > 0 && (
                <Fragment key={String(loose)}>
                  <li className="aside">{loose ? t("Loose Pages") : t("Cut Content")}</li>
                  {some.map((chapter) => (
                    <li key={chapter.id} className={chapter.id === doc.at ? "current" : ""}>
                      {entry(chapter)}
                    </li>
                  ))}
                </Fragment>
              );
            })}
          </ul>
          <div className="actions">
            <button type="button" className="primary" onClick={() => (setListing(false), add())}>
              {t("New Chapter After This One")}
            </button>
          </div>
        </Sheet>
      )}
      {snapping && (
        <SnapshotsSheet
          bookId={doc.id}
          chapterId={open.id}
          title={open.title}
          prose={prose}
          onRestore={(text) => (stopReading(), change({ ...latest.current, texts: { ...latest.current.texts, [open.id]: text } }), setSnapping(false))}
          onClose={() => setSnapping(false)}
        />
      )}
      {/* Putting the book back as it was is only safe until something else changes. */}
      {gone && gone.project === doc.project && gone.texts === doc.texts && (
        <div className="toast" role="status">
          <span>{t("Deleted {title}", { title: gone.title })}</span>
          <button type="button" onClick={() => (change({ ...gone.from, title: doc.title }), setGone(null))}>
            {t("Undo")}
          </button>
        </div>
      )}
    </main>
  );
}

/** How far down the page typewriter scrolling keeps the line being written, as on the desktop. */
const TYPEWRITER_AT = 0.45;
function center(view: Editor["view"]): void {
  const page = view.dom.closest(".sheet-of-paper");
  if (!page) return;
  const box = page.getBoundingClientRect();
  page.scrollTop += view.coordsAtPos(view.state.selection.head).top - box.top - box.height * TYPEWRITER_AT;
}

type ChapterProps = { bare?: boolean; setTyping?: (typing: boolean) => void; start?: Bookmark | null; /** What the page is called. */ noun?: string; id: string; title: string; prose: string; onTitle: (title: string) => void; onProse: (prose: string, spoken: boolean) => void; undo: () => void; onSplit?: (before: string, after: string) => void; /** Without it, there is no reading aloud. */ onRead?: (block: number, at: number) => void; voice: Voice; after?: React.ReactNode; chapterButton: React.ReactNode };
const NO_TYPING = () => {};

/** One page of the book to write on. The Scratchpad shows loose pages with it too. */
export function Chapter({ bare = false, setTyping = NO_TYPING, start = null, noun = "chapter", id, title, prose, onTitle, onProse, undo, onSplit, onRead, voice, after, chapterButton }: ChapterProps) {
  const live = useRef({ onProse, undo, onSplit });
  live.current = { onProse, undo, onSplit };
  /** How many times Enter has just been pressed in a row, and the page as the last press left it: anything typed since starts the count again. */
  const enters = useRef<{ count: number; doc: PmNode | null; at: number }>({ count: 0, doc: null, at: 0 });
  /** Enter, Enter, Enter, as on the desktop: a paragraph, a scene break, a new chapter. True when it did the work itself. */
  const enter = (page: Editor, event: KeyboardEvent): boolean => {
    if (!currentSettings().enters || event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
    // Holding the key down must not run off making chapters.
    if (event.repeat) return true;
    const { state, view } = page;
    const { $from, empty } = state.selection;
    if (state.doc.childCount === 1 && state.doc.content.size === 2) return true;
    const run = enters.current;
    const again = run.count > 0 && run.doc === state.doc && run.at === state.selection.from && empty && $from.depth === 1 && $from.parentOffset === 0;
    if (!again) {
      enters.current = { count: 1, doc: null, at: 0 };
      return false;
    }
    if (run.count === 1) {
      enters.current = { count: 2, doc: null, at: 0 };
      // Put in above this line, so the cursor stays where it is.
      view.dispatch(state.tr.insert($from.before(1), state.schema.nodes.horizontalRule.create()).setMeta("step", true).scrollIntoView());
      return true;
    }
    enters.current = { count: 0, doc: null, at: 0 };
    if (!live.current.onSplit) return false;
    const { before, after: rest } = splitDoc(page.getJSON() as EditorDoc, $from.index(0));
    live.current.onSplit(before, rest);
    return true;
  };
  /** The chapter as this editor last had it. Anything else came from outside, as undo does. */
  const written = useRef(prose);
  const tidy = useRef(docToProse(proseToDoc(prose)));
  const page = useRef<Editor | null>(null);
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: proseToDoc(prose),
    editorProps: {
      attributes: { "aria-label": noun === "chapter" ? t("Chapter Text") : t("Page Text"), role: "textbox", "aria-multiline": "true", autocapitalize: "sentences", spellcheck: "true" },
      scrollMargin: { top: 24, bottom: 90, left: 0, right: 0 },
      scrollThreshold: { top: 24, bottom: 90, left: 0, right: 0 },
      handleScrollToSelection: (view) => {
        if (!currentSettings().typewriter) return false;
        center(view);
        return true;
      },
      handleKeyDown: (_, event) => {
        // Phone keyboards that do not say which key it was still end up here as Enter.
        if (event.key === "Enter") return enter(page.current!, event);
        if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return false;
        event.preventDefault();
        live.current.undo();
        return true;
      },
    },
    onUpdate: ({ editor: page, transaction }) => {
      const now = docToProse(page.getJSON() as EditorDoc);
      // The editor tidies a chapter as it opens it. That is not writing.
      if (now === written.current || now === tidy.current) return;
      written.current = tidy.current = now;
      live.current.onProse(written.current, !!transaction.getMeta("step"));
      if (page.isFocused && !transaction.getMeta("spoken")) bareAt.current.type();
    },
    // Putting the keyboard away brings everything back.
    onBlur: () => setTyping(false),
    onTransaction: ({ editor: now, transaction }) => {
      const run = enters.current;
      if (transaction.docChanged && run.count && !run.doc) enters.current = { count: run.count, doc: now.state.doc, at: now.state.selection.from };
    },
    onSelectionUpdate: ({ editor: page }) => void places.set(id, page.state.selection.head),
  });

  page.current = editor;
  const { typewriter } = useSettings();

  /** The line being written stays where it is on the screen as the bars around the page go and come back. */
  const caret = () => editor.view.coordsAtPos(editor.state.selection.head).top;
  const bareAt = useRef<{ top: number | null; type: () => void }>({ top: null, type: () => {} });
  bareAt.current.type = () => {
    if (bare || !currentSettings().minimal) return;
    bareAt.current.top = caret();
    setTyping(true);
  };
  useLayoutEffect(() => {
    const { top } = bareAt.current;
    bareAt.current.top = null;
    if (top !== null && bare && currentSettings().typewriter) center(editor.view);
    else if (top !== null) editor.view.dom.closest(".sheet-of-paper")!.scrollTop += caret() - top;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bare]);
  useEffect(() => () => setTyping(false), [setTyping]);

  /** Where the footnote being written stands. */
  const [noteAt, setNoteAt] = useState<number | null>(null);
  const { phase, chapterId, line } = useReading();
  const read = phase !== "idle" && chapterId === id ? line : null;

  // Opens where the writing left off, unless it is being read to.
  useLayoutEffect(() => {
    if (read) return;
    const from = start && blocks(editor.state.doc)[start.block];
    const place = from ? from.pos + 1 + start.at : start ? 1 : places.get(id);
    editor.commands.focus(place === undefined ? "end" : Math.min(place, editor.state.doc.content.size), { scrollIntoView: true });
    // The keyboard covers half the page as it opens, so the line being written has to be found again.
    const seen = () => editor.isFocused && editor.commands.scrollIntoView();
    window.addEventListener("resize", seen);
    return () => window.removeEventListener("resize", seen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, id]);

  useEffect(() => light(editor, read), [editor, read]);

  const readAloud = () => {
    const { block, at } = placeOf(editor);
    // The keyboard would cover what is being read.
    editor.commands.blur();
    onRead?.(block, at);
  };

  useLayoutEffect(() => {
    if (prose === written.current) return;
    show(editor, prose);
    written.current = prose;
    tidy.current = docToProse(proseToDoc(prose));
  }, [editor, prose]);

  useLayoutEffect(() => {
    voice.current = { hear: (text) => hear(editor, text) };
  });
  const partial = usePartial();
  useLayoutEffect(() => {
    if ((saying.getState(editor.state) ?? "") === partial) return;
    editor.view.dispatch(editor.state.tr.setMeta(saying, partial).setMeta("addToHistory", false));
    if (partial && currentSettings().typewriter) center(editor.view);
    else if (partial) editor.view.dom.querySelector(".live-words")?.scrollIntoView({ block: "nearest" });
  }, [editor, partial]);

  return (
    <>
      {bare && (
        <button type="button" className="icon show-bars" aria-label={t("Show the Menu")} onPointerDown={(event) => event.preventDefault()} onMouseDown={(event) => event.preventDefault()} onClick={() => ((bareAt.current.top = caret()), setTyping(false))}>
          <Icon name="down" />
        </button>
      )}
      <div className={typewriter ? "sheet-of-paper typewriter" : "sheet-of-paper"}>
        <input id="chapter-title" aria-label={noun === "chapter" ? t("Chapter Title") : t("Page Title")} placeholder={t("Untitled {noun}", { noun })} autoComplete="off" value={title} onChange={(event) => onTitle(event.target.value)} onKeyDown={(event) => event.key === "Enter" && editor.commands.focus("start")} />
        {/* Caught as it is pressed: the cursor stays out of the text, and no keyboard slides the number away from under the finger. */}
        <div
          onMouseDownCapture={(event) => {
            const number = (event.target as HTMLElement).closest("sup.fn");
            if (!number) return;
            event.preventDefault();
            event.stopPropagation();
            const at = editor.view.posAtDOM(number, 0);
            setNoteAt([at, at - 1].find((pos) => pos >= 0 && editor.state.doc.nodeAt(pos)?.type.name === "footnote") ?? null);
          }}
        >
          <EditorContent editor={editor} className={prose || noun !== "chapter" ? "prose" : "prose bare"} />
        </div>
        {after}
      </div>
      {noteAt !== null && <NoteSheet editor={editor} pos={noteAt} onClose={() => setNoteAt(null)} />}
      {phase === "idle" ? <Tools editor={editor} onNote={() => {
        const { to } = editor.state.selection;
        if (!editor.state.doc.resolve(to).parent.isTextblock) return;
        editor.commands.insertContentAt(to, { type: "footnote", attrs: { text: "" } });
        setNoteAt(to);
      }} words={wordCount(prose)} onRead={onRead && readAloud} chapterButton={chapterButton} /> : <ReadBar />}
    </>
  );
}

/** A footnote's words. One left empty is taken out again. */
function NoteSheet({ editor, pos, onClose }: { editor: Editor; pos: number; onClose: () => void }) {
  const [text, setText] = useState(() => String(editor.state.doc.nodeAt(pos)?.attrs.text ?? ""));
  const done = (words: string) => {
    const { tr, doc } = editor.state;
    if (doc.nodeAt(pos)?.type.name === "footnote") {
      const tidy = words.replace(/\s+/g, " ").trim();
      if (tidy !== doc.nodeAt(pos)!.attrs.text || !tidy) editor.view.dispatch(tidy ? tr.setNodeMarkup(pos, undefined, { text: tidy }) : tr.delete(pos, pos + 1));
    }
    onClose();
  };
  const latest = useRef(done);
  latest.current = done;
  const words = useRef(text);
  words.current = text;
  const close = useCallback(() => latest.current(words.current), []);
  return (
    <Sheet title={t("Footnote")} onClose={close}>
      <textarea className="note-words" aria-label={t("Footnote")} rows={5} placeholder={t("Write the footnote")} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="take note-ends">
        <button type="button" onClick={close}>{t("Done")}</button>
        <button type="button" onClick={() => done("")}>{t("Delete")}</button>
      </div>
    </Sheet>
  );
}

function Tools({ editor, onNote, words, onRead, chapterButton }: { editor: Editor; onNote: () => void; words: number; onRead?: () => void; chapterButton: React.ReactNode }) {
  const { bold, italic } = useEditorState({ editor, selector: ({ editor: page }) => ({ bold: page.isActive("bold"), italic: page.isActive("italic") }) });
  return (
    // A tap here must not take the cursor, and the keyboard with it, off the page.
    <div className="writing-tools" role="toolbar" aria-label={t("Writing")} onMouseDown={(event) => event.preventDefault()}>
      {chapterButton}
      <button type="button" className="icon" aria-label={t("Bold")} aria-pressed={bold} onClick={() => editor.chain().focus().toggleBold().run()}>
        <b>{t("B")}</b>
      </button>
      <button type="button" className="icon" aria-label={t("Italic")} aria-pressed={italic} onClick={() => editor.chain().focus().toggleItalic().run()}>
        <i>{t("I")}</i>
      </button>
      <button type="button" className="scene" aria-label={t("Scene Break")} onClick={() => editor.chain().focus().setHorizontalRule().run()}>
        * * *
      </button>
      <button type="button" className="icon" aria-label={t("Footnote")} onClick={onNote}>
        <Icon name="footnote" />
      </button>
      <span>{words.toLocaleString()} {words === 1 ? t("word") : t("words")}</span>
      {canRead && onRead && (
        <button type="button" className="icon" aria-label={t("Read Aloud")} disabled={!words} onClick={onRead}>
          <Icon name="speaker" />
        </button>
      )}
    </div>
  );
}

/** The paragraphs and scene breaks as the reader counts them: empty paragraphs are left out. */
function blocks(doc: PmNode): { node: PmNode; pos: number }[] {
  const found: { node: PmNode; pos: number }[] = [];
  doc.descendants((node, pos, parent) => {
    if (unsavedRow(node, parent)) return false;
    if (inCell(parent)) return void found.push({ node, pos }), false;
    if (node.type.name === "horizontalRule" || node.type.name === "picture" || (node.isTextblock && node.textContent.trim())) found.push({ node, pos });
    return !node.isTextblock;
  });
  return found;
}

/** Where the cursor is, as the reader counts. */
function placeOf(editor: Editor): { block: number; at: number } {
  const { doc, selection } = editor.state;
  const all = blocks(doc);
  const block = all.findIndex(({ node, pos }) => pos + node.nodeSize > selection.from);
  if (block < 0) return { block: all.length, at: 0 };
  return { block, at: Math.max(0, selection.from - all[block].pos - 1) };
}

function light(editor: Editor, line: { block: number; at: number; length: number } | null): void {
  const { doc, tr } = editor.state;
  const found = line && line.block >= 0 ? blocks(doc)[line.block] : undefined;
  const from = found ? found.pos + 1 + line!.at : 0;
  const to = found ? Math.min(from + line!.length, found.pos + found.node.nodeSize - 1) : 0;
  editor.view.dispatch(tr.setMeta(reading, to > from ? DecorationSet.create(doc, [Decoration.inline(from, to, { class: "read" })]) : DecorationSet.empty).setMeta("addToHistory", false));
  if (!line) return;
  const page = editor.view.dom.closest(".sheet-of-paper")!;
  const lit = page.querySelector(".read") ?? page.firstElementChild!;
  const [spot, box] = [lit.getBoundingClientRect(), page.getBoundingClientRect()];
  // The page moves on only once the line is getting low, or is out of sight.
  if (spot.top < box.top + 10 || spot.bottom > box.top + box.height * 0.75) page.scrollBy({ top: spot.top - box.top - box.height * 0.25, behavior: "smooth" });
}

/** Puts a chapter changed elsewhere on the page, touching only what differs, so the cursor stays near. */
function show(editor: Editor, prose: string): void {
  const { state, schema, view } = editor;
  const next = schema.nodeFromJSON(proseToDoc(prose));
  const from = state.doc.content.findDiffStart(next.content);
  const end = state.doc.content.findDiffEnd(next.content);
  if (from === null || !end) return;
  const overlap = Math.max(0, from - Math.min(end.a, end.b));
  let tr = state.tr;
  try {
    tr.replace(from, end.a + overlap, next.slice(from, end.b + overlap));
  } catch {
    tr = state.tr;
  }
  if (!tr.doc.eq(next)) tr = state.tr.replaceWith(0, state.doc.content.size, next.content);
  view.dispatch(tr.setMeta("preventUpdate", true).scrollIntoView());
}

/** Spoken words go in at the cursor, in place of anything selected. */
function hear(editor: Editor, text: string): void {
  const tr = editor.state.tr.deleteSelection();
  text.split(/\n+/).forEach((part, index, parts) => {
    // Words that want a paragraph of their own take an empty one that is there.
    const there = index === 1 && !parts[0] && part && !tr.selection.$from.parent.content.size;
    if (index && !there) tr.split(tr.selection.from);
    if (!part) return;
    const { $from } = tr.selection;
    const before = $from.parent.textBetween(0, $from.parentOffset);
    const after = $from.parent.textBetween($from.parentOffset, $from.parent.content.size);
    tr.insertText((before.trim() ? joinSpoken(before, part).slice(before.length) : part.trimStart()) + (/^[\p{L}\p{N}]/u.test(after) ? " " : ""));
  });
  // Each phrase is a step of its own to undo.
  editor.view.dispatch(tr.setMeta("step", true).setMeta("spoken", true).scrollIntoView());
}
