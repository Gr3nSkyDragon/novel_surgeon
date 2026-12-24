import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { joinSpoken } from "../../src/model/scratch";
import { BibleScreen } from "./BibleScreen";
import { BoardScreen } from "./BoardScreen";
import { Icon } from "./Icon";
import { NotesScreen } from "./NotesScreen";
import { OutlineScreen } from "./OutlineScreen";
import { DeskSheet } from "./DeskSheet";
import { SettingsSheet } from "./SettingsSheet";
import { setSettings, useSettings } from "./settings";
import { tabOf } from "./tabs";
import { belongs } from "./model/pages";
import { docName, isBlank, useStore, type Doc, type Mode, type ScratchDoc } from "./store";
import { PicturesSheet, picturesOffered, withChoice, type Choice, type Offer } from "./BookPictures";
import { WriteScreen } from "./WriteScreen";
import { VoiceBar, type Voice } from "./VoiceBar";
import { sweepOrigins } from "./origins";
import { sweepSnapshots } from "./snaps";
import { sweepPictures } from "./pictures";
import { sweepAudio } from "./voice/audioStore";
import { stopDictation, usePartial } from "./voice/dictation";
import { useLiveText } from "../../src/dictation/liveText";

const listed = new Intl.ListFormat("en-US");

export function App() {
  const store = useStore();
  const { doc, mode, change } = store;
  const [sheet, setSheet] = useState<"pages" | "desk" | "settings" | null>(null);
  const [gone, setGone] = useState<Doc | null>(null);
  const [reader, setReader] = useState(false);
  const [news, setNews] = useState("");
  /** Hidden tabs that the book just received has work in. */
  const [unseen, setUnseen] = useState<Mode[]>([]);
  const { tabs, hidden, tabStyle } = useSettings();
  const shown = tabs.filter((id) => !hidden.includes(id));
  const [opening, setOpening] = useState(false);
  /** Which of an arriving book's pictures to bring in, waiting for an answer. Null is to stop. */
  const [asking, setAsking] = useState<{ offer: Offer; answer: (choice: Choice | null) => void } | null>(null);
  const voice: Voice = useRef(null);
  /** Words still being written down belong to the page they were said on, so it stays until they are. */
  const leave = (act: () => void) => void stopDictation().then(act);
  const tell = (said: string, inHidden: Mode[] = []) => (setNews(said), setUnseen(inHidden));
  const openBook = (find: () => Promise<File>) => {
    setOpening(true);
    tell("");
    void stopDictation()
      .then(find)
      .then(async (file) => {
        const offer = await picturesOffered(file);
        const choice = offer && (await new Promise<Choice | null>((answer) => setAsking({ offer, answer })));
        setAsking(null);
        if (offer && !choice) return;
        const { said, modes } = await store.openBook(offer && choice ? await withChoice(file, offer, choice) : file);
        setSheet(null);
        tell(said || (mode === "write" || hidden.includes("write") ? "" : "The book is in Write."), modes.filter((id) => hidden.includes(id)));
      })
      .catch((reason) => tell(reason instanceof Error ? reason.message : "Couldn't open that book."))
      .finally(() => setOpening(false));
  };
  const closeReader = useCallback(() => setReader(false), []);
  const { page } = tabOf(mode);
  /** The desktop book this page came with, whose file has its pictures. */
  const bookId = store.docs.find((item) => item.mode === "write" && belongs(doc, item.project))?.id;

  useEffect(() => {
    document.querySelector("header nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [mode, tabStyle]);

  // A hidden tab can't stay open.
  const stray = !shown.includes(mode);
  useEffect(() => {
    if (stray) leave(() => store.setMode(shown[0]));
  }, [stray]);

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 6000);
    return () => clearTimeout(timer);
  }, [gone]);

  useEffect(() => {
    const kept = store.docs.flatMap((item) => (item.mode === "notes" ? item.notes.flatMap((note) => note.recordings.map((recording) => recording.id)) : []));
    void sweepAudio(new Set(kept)).catch(() => {});
    void sweepPictures(store.docs).catch(() => {});
    void sweepOrigins(new Set(store.docs.map((item) => item.id))).catch(() => {});
    void sweepSnapshots(new Set(store.docs.map((item) => item.id))).catch(() => {});
  }, []);

  return (
    <div className="app">
      <header>
        {shown.length > 1 && (
          <nav aria-label="Mode" className={tabStyle}>
            {shown.map(tabOf).map(({ id, name, icon }) => (
              <button key={id} type="button" aria-label={name} aria-current={id === mode ? "page" : undefined} onClick={() => leave(() => store.setMode(id))}>
                {tabStyle === "icons" && <Icon name={icon} />}
                {(tabStyle === "text" || id === mode) && <span>{name}</span>}
              </button>
            ))}
          </nav>
        )}
        <div className="bar">
          <button type="button" className="icon" aria-label={`All ${page}s`} onClick={() => (tell(""), setSheet("pages"))}>
            <Icon name="pages" />
          </button>
          <input id="title" aria-label="Title" placeholder={`Untitled ${page}`} value={doc.title} autoComplete="off" onChange={(event) => change({ ...doc, title: event.target.value }, "title")} />
          {doc.mode === "write" && (
            <button type="button" className="icon" aria-label="Read as a book" disabled={isBlank(doc)} onClick={() => leave(() => setReader(true))}>
              <Icon name="book" />
            </button>
          )}
          <button type="button" className="icon" aria-label="Undo" disabled={!store.canUndo} onPointerDown={(event) => event.preventDefault()} onClick={() => store.undo(doc.id)}>
            <Icon name="undo" />
          </button>
          <button type="button" className="icon" aria-label="Desktop: send or receive" onClick={() => (tell(""), setSheet("desk"))}>
            <Icon name="desk" />
          </button>
          <button type="button" className="icon" aria-label={`New ${page}`} onClick={() => leave(() => store.addDoc(mode))}>
            <Icon name="plus" />
          </button>
        </div>
        {!store.saved && <p className="warning" role="alert">Can't save on this phone. Copy anything you want to keep.</p>}
      </header>

      {doc.mode === "scratch" && <Scratch key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "notes" && <NotesScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "write" && <WriteScreen key={doc.id} doc={doc} docs={store.docs} change={change} turn={store.turn} undo={() => store.undo(doc.id)} voice={voice} leave={leave} reader={reader} closeReader={closeReader} />}
      {doc.mode === "outline" && <OutlineScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "board" && <BoardScreen key={doc.id} doc={doc} bookId={bookId} change={change} voice={voice} />}
      {doc.mode === "bible" && <BibleScreen key={doc.id} doc={doc} bookId={bookId} change={change} voice={voice} />}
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
                    <small>{item.mode !== "write" && item.home && item.home.title !== docName(item) ? `${item.home.title} · ` : ""}{new Date(item.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small>
                  </button>
                  <button type="button" className="icon" aria-label={`Delete ${docName(item)}`} onClick={() => leave(() => (store.removeDoc(item), setGone(isBlank(item) ? null : item)))}>
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
          </ul>
          <button type="button" className="to-settings" onClick={() => (tell(""), setSheet("desk"))}>
            <Icon name="desk" /> Send or receive
          </button>
          <button type="button" className="to-settings" onClick={() => setSheet("settings")}>
            <Icon name="gear" /> Settings
          </button>
        </Sheet>
      )}
      {asking && <PicturesSheet offer={asking.offer} onChoose={asking.answer} onClose={() => asking.answer(null)} />}
      {sheet === "desk" && !asking && <DeskSheet doc={doc} docs={store.docs} onImport={openBook} importing={opening} problem={news} onClose={() => setSheet(null)} />}
      {sheet === "settings" && <SettingsSheet onClose={() => setSheet(null)} />}
      {(news || unseen.length > 0) && !sheet && (
        <div className="toast" role="status">
          <p>{[news, unseen.length > 0 && `There's also work in ${listed.format(unseen.map((id) => tabOf(id).name))}.`].filter(Boolean).join(" ")}</p>
          {unseen.length > 0 && (
            <button type="button" onClick={() => (setSettings({ hidden: hidden.filter((id) => !unseen.includes(id)) }), tell(""))}>
              {unseen.length > 1 ? "Show tabs" : "Show tab"}
            </button>
          )}
          <button type="button" onClick={() => tell("")}>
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
    const key = (event: KeyboardEvent) => event.key === "Escape" && (event.preventDefault(), onClose());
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
  const live = useLiveText(pad, doc.text, usePartial(), (text) => change({ ...doc, text }, "text"));
  /** Where the cursor goes after words are put in by voice. */
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current !== null) pad.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
    voice.current = {
      hear: (text) => {
        const field = pad.current!;
        const before = joinSpoken(doc.text.slice(0, live.spot().from), text);
        const after = doc.text.slice(live.spot().to);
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
      <textarea id="pad" ref={start} aria-label="Scratchpad" placeholder="Get it down. Sort it out later." autoCapitalize="sentences" value={live.value} onChange={(event) => live.onChange(event.target.value)} />
    </main>
  );
}
