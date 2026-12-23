import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { joinSpoken } from "../../src/model/scratch";
import { BoardScreen } from "./BoardScreen";
import { Icon } from "./Icon";
import { NotesScreen } from "./NotesScreen";
import { OutlineScreen } from "./OutlineScreen";
import { SendSheet } from "./SendSheet";
import { docName, isBlank, useStore, type Doc, type Mode, type ScratchDoc } from "./store";
import { WriteScreen } from "./WriteScreen";
import { VoiceBar, type Voice } from "./VoiceBar";
import { sweepOrigins } from "./origins";
import { sweepAudio } from "./voice/audioStore";
import { stopDictation } from "./voice/dictation";

const MODES: { id: Mode; name: string; page: string }[] = [
  { id: "scratch", name: "Scratchpad", page: "page" },
  { id: "notes", name: "Notes", page: "notebook" },
  { id: "write", name: "Write", page: "book" },
  { id: "outline", name: "Outline", page: "outline" },
  { id: "board", name: "Brainstorm", page: "board" },
];

export function App() {
  const store = useStore();
  const { doc, mode, change } = store;
  const [sheet, setSheet] = useState<"pages" | "send" | null>(null);
  const [gone, setGone] = useState<Doc | null>(null);
  const [news, setNews] = useState("");
  const [opening, setOpening] = useState(false);
  const voice: Voice = useRef(null);
  /** Words still being written down belong to the page they were said on, so it stays until they are. */
  const leave = (act: () => void) => void stopDictation().then(act);
  const page = MODES.find((item) => item.id === mode)!.page;

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 6000);
    return () => clearTimeout(timer);
  }, [gone]);

  useEffect(() => {
    const kept = store.docs.flatMap((item) => (item.mode === "notes" ? item.notes.flatMap((note) => note.recordings.map((recording) => recording.id)) : []));
    void sweepAudio(new Set(kept)).catch(() => {});
    void sweepOrigins(new Set(store.docs.map((item) => item.id))).catch(() => {});
  }, []);

  return (
    <div className="app">
      <header>
        <nav aria-label="Mode">
          {MODES.map((item) => (
            <button key={item.id} type="button" aria-current={item.id === mode ? "page" : undefined} onClick={() => leave(() => store.setMode(item.id))}>
              {item.name}
            </button>
          ))}
        </nav>
        <div className="bar">
          <button type="button" className="icon" aria-label={`All ${page}s`} onClick={() => (setNews(""), setSheet("pages"))}>
            <Icon name="pages" />
          </button>
          <input id="title" aria-label="Title" placeholder={`Untitled ${page}`} value={doc.title} autoComplete="off" onChange={(event) => change({ ...doc, title: event.target.value }, "title")} />
          <button type="button" className="icon" aria-label="Undo" disabled={!store.canUndo} onPointerDown={(event) => event.preventDefault()} onClick={() => store.undo(doc.id)}>
            <Icon name="undo" />
          </button>
          {mode !== "board" && (
            <button type="button" className="icon" aria-label="Send to desktop" disabled={isBlank(doc)} onClick={() => setSheet("send")}>
              <Icon name="send" />
            </button>
          )}
          <button type="button" className="icon" aria-label={`New ${page}`} onClick={() => leave(() => store.addDoc(mode))}>
            <Icon name="plus" />
          </button>
        </div>
        {!store.saved && <p className="warning" role="alert">This phone isn't letting the app save. Copy anything you want to keep.</p>}
      </header>

      {doc.mode === "scratch" && <Scratch key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "notes" && <NotesScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "write" && <WriteScreen key={doc.id} doc={doc} change={change} turn={store.turn} undo={() => store.undo(doc.id)} voice={voice} leave={leave} />}
      {doc.mode === "outline" && <OutlineScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "board" && <BoardScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      <VoiceBar mode={mode} voice={voice} />

      {sheet === "pages" && (
        <Sheet title={`Your ${page}s`} onClose={() => setSheet(null)}>
          <ul className="pages">
            {store.docs
              .filter((item) => item.mode === mode)
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .map((item) => (
                <li key={item.id} className={item.id === doc.id ? "current" : ""}>
                  <button type="button" onClick={() => leave(() => (store.openDoc(item), setSheet(null)))}>
                    {docName(item)}
                    <small>{new Date(item.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small>
                  </button>
                  <button type="button" className="icon" aria-label={`Delete ${docName(item)}`} onClick={() => leave(() => (store.removeDoc(item), setGone(isBlank(item) ? null : item)))}>
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
          </ul>
          {mode === "write" && (
            <>
              <label className={opening ? "pick busy" : "pick"}>
                {opening ? "Opening…" : "Open a desktop book"}
                <input
                  type="file"
                  disabled={opening}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (!file) return;
                    setOpening(true);
                    setNews("");
                    void stopDictation()
                      .then(() => store.openBook(file))
                      .then((said) => (setSheet(null), setNews(said)))
                      .catch((reason) => setNews(reason instanceof Error ? reason.message : "That book could not be opened."))
                      .finally(() => setOpening(false));
                  }}
                />
              </label>
              <p className="hint">On the desktop, use Tools, Export, Novel Surgeon Project, and send that file to this phone. Opening a newer copy of a book keeps what you wrote here.</p>
              {news && <p role="alert">{news}</p>}
            </>
          )}
        </Sheet>
      )}
      {sheet === "send" && doc.mode !== "board" && <SendSheet doc={doc} onClose={() => setSheet(null)} />}
      {news && !sheet && (
        <div className="toast" role="status">
          <p>{news}</p>
          <button type="button" onClick={() => setNews("")}>
            OK
          </button>
        </div>
      )}
      {gone && (
        <div className="toast" role="status">
          <span>Deleted {docName(gone)}</span>
          <button type="button" onClick={() => (store.restoreDoc(gone), setGone(null))}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    close.current?.focus();
    const key = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="scrim" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button ref={close} type="button" className="icon" aria-label="Close" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Scratch({ doc, change, voice }: { doc: ScratchDoc; change: (doc: Doc, key?: string) => void; voice: Voice }) {
  const pad = useRef<HTMLTextAreaElement>(null);
  /** Where the cursor goes after words are put in by voice. */
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current !== null) pad.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
    voice.current = {
      hear: (text) => {
        const field = pad.current!;
        const before = joinSpoken(doc.text.slice(0, field.selectionStart), text);
        const after = doc.text.slice(field.selectionEnd);
        caret.current = before.length;
        change({ ...doc, text: before + (after && !/^\s/.test(after) && !/\s$/.test(before) ? " " : "") + after });
        if (!after) field.scrollTop = field.scrollHeight;
      },
    };
  });
  // Opens with the cursor at the end, ready to write.
  const start = useCallback((field: HTMLTextAreaElement | null) => {
    pad.current = field;
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(field.value.length, field.value.length);
    if (field) field.scrollTop = field.scrollHeight;
  }, []);
  return (
    <main className="scratch">
      <textarea id="pad" ref={start} aria-label="Scratchpad" placeholder="Get it down. Sort it out later." autoCapitalize="sentences" value={doc.text} onChange={(event) => change({ ...doc, text: event.target.value }, "text")} />
    </main>
  );
}
