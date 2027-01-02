import { t, tx } from "../../src/i18n";
import { holdArt } from "../../src/model/boxArt";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { joinSpoken } from "../../src/model/scratch";
import { BibleScreen } from "./BibleScreen";
import { useOwnBoxes } from "./ownBoxes";
import { BoardScreen } from "./BoardScreen";
import { Cover } from "./Cover";
import { Icon } from "./Icon";
import { NotesScreen } from "./NotesScreen";
import { OutlineScreen } from "./OutlineScreen";
import { DeskSheet } from "./DeskSheet";
import { SettingsSheet } from "./SettingsSheet";
import { PageSheet } from "./transcribe/PageSheet";
import { savedPages } from "./transcribe/saved";
import { setSettings, useSettings } from "./settings";
import { tabOf } from "./tabs";
import { chapters, dropChapter, titleChapter } from "./model/book";
import type { PageDoc } from "./model/pages";
import { LOOSE, booksIn, docName, hasMany, isBlank, looseIn, projectOf, useStore, type Doc, type Mode, type ScratchDoc, type WriteDoc } from "./store";
import { PicturesSheet, picturesOffered, withChoice, type Choice, type Offer } from "./BookPictures";
import { Chapter, WriteScreen } from "./WriteScreen";
import { LooseButton, LooseSheet } from "./LooseSheet";
import { VoiceBar, type Voice } from "./VoiceBar";
import { backUp, returnRest } from "./backups";
import { BackupsSheet, DeleteSheet, RestoreSheet } from "./BackupsSheet";
import { pagesOf, readCopy } from "./model/copies";
import { sweepOrigins } from "./origins";
import { useSync } from "./sync";
import { sweepSnapshots } from "./snaps";
import { sweepPictures } from "./pictures";
import { sweepAudio } from "./voice/audioStore";
import { stopDictation, useDictation, usePartial } from "./voice/dictation";
import { useLiveText } from "../../src/dictation/liveText";

const nameOf = (book: WriteDoc) => book.title.trim() || t("Untitled project");
const when = (at: number) => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const listed = new Intl.ListFormat("en-US");

export function App() {
  const store = useStore();
  const { doc, mode, change } = store;
  const [sheet, setSheet] = useState<"pages" | "desk" | "settings" | "backups" | "transcribe" | "loose" | null>(null);
  /** Just deleted, and still able to come back. */
  const [gone, setGone] = useState<{ name: string; docs: Doc[] } | null>(null);
  /** What was just done to the loose pages, while it can still be taken back. */
  const [turned, setTurned] = useState<{ said: string; before: Doc[]; after: Doc[] } | null>(null);
  /** The loose page open in a project's Scratchpad, in place of its own page. */
  const [leafId, setLeafId] = useState("");
  /** A loose page just made from a photo, to go to. */
  const [kept, setKept] = useState("");
  const [paging, setPaging] = useState(false);
  /** A backup waiting for a yes before it is put back. */
  const [returning, setReturning] = useState<Awaited<ReturnType<typeof readCopy>>>(null);
  const [moving, setMoving] = useState<PageDoc | null>(null);
  const [deleting, setDeleting] = useState<WriteDoc | null>(null);
  const [reader, setReader] = useState(false);
  const [news, setNews] = useState("");
  /** Hidden tabs that the book just received has work in. */
  const [unseen, setUnseen] = useState<Mode[]>([]);
  const { tabs, hidden, tabStyle, minimal, dictation } = useSettings();
  /** Words are being typed in Write, which in minimal mode leaves only the page. */
  const [typing, setTyping] = useState(false);
  const talking = useDictation().phase !== "idle";
  const bare = minimal && typing && mode === "write" && !reader && !sheet && !talking;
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
        const copy = await readCopy(file);
        if (copy) return void (setSheet(null), setReturning(copy));
        const offer = await picturesOffered(file);
        const choice = offer && (await new Promise<Choice | null>((answer) => setAsking({ offer, answer })));
        setAsking(null);
        if (offer && !choice) return;
        // Never in the way of the book: it only adds to what is here.
        await backUp(latest.current, { now: true }).catch(() => {});
        const { said, modes } = await store.openBook(offer && choice ? await withChoice(file, offer, choice) : file);
        setSheet(null);
        tell(said, modes.filter((id) => hidden.includes(id)));
      })
      .catch((reason) => tell(reason instanceof Error ? reason.message : t("Couldn't open that book.")))
      .finally(() => setOpening(false));
  };
  const restore = (copy: NonNullable<typeof returning>) => {
    setReturning(null);
    void stopDictation()
      .then(async () => {
        await backUp(latest.current, { now: true });
        await returnRest(copy);
        store.returnProject(copy.project, copy.docs);
        setSheet(null);
        tell(t("Restored {title}.", { title: copy.title }));
      })
      .catch((reason) => (setSheet(null), tell(t("Nothing was restored. {x}", { x: reason instanceof Error ? reason.message : t("Try again.") }))));
  };
  /** Every page as it is this moment, for what goes on after a wait. */
  const latest = useRef(store.docs);
  latest.current = store.docs;
  useEffect(() => {
    // On the way in and on the way out: a phone can close an app that is out of sight without a word.
    const check = () => void backUp(latest.current).catch(() => {});
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const closeReader = useCallback(() => setReader(false), []);
  const { page } = tabOf(mode);
  const { book } = store;
  /** The desktop file a project came in has its pictures. */
  const bookId = book?.id;
  useOwnBoxes(bookId, book?.project.own?.boxes);
  const art = book?.project.own?.art;
  useEffect(() => holdArt(art), [art]);
  useSync(latest, { project: bookId, free: (!sheet || sheet === "desk") && !opening && !asking && !returning && !moving && !deleting && !talking && !reader, writing: typing, open: async (file) => void (await store.openBook(file)) });
  const books = booksIn(store.docs).sort((a, b) => b.updatedAt - a.updatedAt);
  const many = hasMany(store.project, mode);
  const here = store.docs.filter((item) => item.mode === mode && projectOf(item) === store.project).sort((a, b) => b.updatedAt - a.updatedAt);
  /** A project's own pages go by its name. */
  const titled = many ? doc : (book ?? doc);

  useEffect(() => {
    document.querySelector("header nav [aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [mode, tabStyle]);

  // A hidden tab can't stay open.
  // Outside a project there is nothing to write in.
  const open = shown.filter((id) => book || id !== "write");
  const stray = open.length ? !open.includes(mode) : !book && mode !== "scratch";
  useEffect(() => {
    if (stray) leave(() => store.setMode(open[0] ?? "scratch"));
  }, [stray]);

  /** The scratchpad's one page in a project makes way for a clean one. */
  const pad = book && doc.mode === "scratch" ? doc : null;
  const loosePages = pad && book ? looseIn(book) : [];
  const leaf = loosePages.find(({ id }) => id === leafId);
  const newPad = () => leave(() => {
    const now = latest.current.find((item): item is ScratchDoc => item.id === pad?.id && item.mode === "scratch");
    if (now?.text.trim()) setTurned({ said: t("The last page is in Loose Pages"), ...store.turnPad(now) });
    setLeafId("");
  });
  /** The open book as it is this moment. */
  const bookNow = () => booksIn(latest.current).find((item) => item.id === bookId)!;
  /** Any page the Scratchpad can show: the project's own, one of its loose ones, or one in no project. */
  const openPage = (id: string) => leave(() => {
    if (hidden.includes("scratch")) setSettings({ hidden: hidden.filter((item) => item !== "scratch") });
    const page = latest.current.find((item) => item.id === id);
    if (page) store.openDoc(page);
    setLeafId(page ? "" : id);
    store.setMode("scratch");
    setPaging(false);
    setKept("");
  });
  const dropPage = (id: string, name: string) => leave(() => {
    const said = t("Deleted {name}", { name });
    const page = latest.current.find((item) => item.id === id);
    if (page) return void (store.removeDoc(page), setGone(isBlank(page) ? null : { name, docs: [page] }));
    const before = bookNow();
    store.change(dropChapter(before, id));
    setTurned({ said, before: [before], after: [store.now(before.id)] });
  });
  const pageRows = mode !== "scratch" ? [] : pad ? [{ id: pad.id, name: t("Scratchpad"), about: pad.text.trim().split("\n")[0] }, ...loosePages.map(({ id, title }) => ({ id, name: title || t("Untitled page"), about: "" }))] : here.map((item) => ({ id: item.id, name: docName(item), about: when(item.updatedAt) }));
  const pagesButton = pageRows.length > 1 && <LooseButton at={leaf?.id ?? doc.id} rows={pageRows} onOpen={() => setPaging(true)} />;
  const undoes = leaf && book ? book.id : doc.id;
  useEffect(() => {
    if (!kept) return;
    const timer = setTimeout(() => setKept(""), 6000);
    return () => clearTimeout(timer);
  }, [kept]);
  useEffect(() => {
    if (!turned) return;
    const timer = setTimeout(() => setTurned(null), 6000);
    return () => clearTimeout(timer);
  }, [turned]);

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
    <div className={bare ? "app only-page" : "app"}>
      <header>
        {shown.length > 1 && (
          <nav aria-label={t("Mode")} className={tabStyle}>
            {shown.map(tabOf).map(({ id, name, icon }) => (
              <button key={id} type="button" aria-label={name} aria-current={id === mode ? "page" : undefined} onClick={() => (id === "write" && !book ? setSheet("pages") : leave(() => store.setMode(id)))}>
                {tabStyle === "icons" && <Icon name={icon} />}
                {(tabStyle === "text" || id === mode) && <span>{name}</span>}
              </button>
            ))}
          </nav>
        )}
        <div className="bar">
          <button type="button" className="icon" aria-label={t("Projects")} onClick={() => (tell(""), setSheet("pages"))}>
            <Icon name="pages" />
          </button>
          <div className="named-in">
            {many && <small>{book ? nameOf(book) : t("No project")}</small>}
            <input id="title" aria-label={many ? t("Title") : t("Project title")} placeholder={many ? t("Untitled {page}", { page }) : t("Untitled project")} value={titled.title} autoComplete="off" onChange={(event) => change({ ...titled, title: event.target.value }, "title")} />
          </div>
          {doc.mode === "write" && (
            <button type="button" className="icon" aria-label={t("Read as a book")} disabled={isBlank(doc)} onClick={() => leave(() => setReader(true))}>
              <Icon name="book" />
            </button>
          )}
          <button type="button" className="icon" aria-label={t("Undo")} disabled={!store.canUndo(undoes)} onPointerDown={(event) => event.preventDefault()} onClick={() => store.undo(undoes)}>
            <Icon name="undo" />
          </button>
          <button type="button" className="icon" aria-label={t("Desktop: send or receive")} onClick={() => (tell(""), setSheet("desk"))}>
            <Icon name="desk" />
          </button>
          {pad && (
            <button type="button" className="icon" aria-label={t("New page")} disabled={!leaf && isBlank(pad)} onClick={newPad}>
              <Icon name="plus" />
            </button>
          )}
          {many && (
            <button type="button" className="icon" aria-label={t("New {page}", { page })} onClick={() => leave(() => store.addDoc(mode as PageDoc["mode"]))}>
              <Icon name="plus" />
            </button>
          )}
        </div>
        {!store.saved && <p className="warning" role="alert">{t("Can't save on this phone. Copy anything you want to keep.")}</p>}
      </header>

      {doc.mode === "scratch" && !leaf && <Scratch key={doc.id} doc={doc} change={change} voice={voice} pages={pagesButton} />}
      {leaf && book && (
        <main className="write">
          <Chapter
            key={leaf.id}
            noun="page"
            id={leaf.id}
            title={leaf.title}
            prose={book.texts[leaf.id] ?? ""}
            onTitle={(title) => change(titleChapter(bookNow(), leaf.id, title), `title ${leaf.id}`)}
            onProse={(text, spoken) => change({ ...bookNow(), texts: { ...bookNow().texts, [leaf.id]: text } }, spoken ? "" : `text ${leaf.id}`)}
            undo={() => store.undo(book.id)}
            voice={voice}
            chapterButton={pagesButton}
          />
        </main>
      )}
      {paging && <LooseSheet at={leaf?.id ?? doc.id} rows={pageRows} keep={pad?.id} onOpen={openPage} onDrop={(id, name) => (setPaging(false), dropPage(id, name))} onClose={() => setPaging(false)} />}
      {doc.mode === "notes" && <NotesScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "write" && <WriteScreen key={doc.id} doc={doc} docs={store.docs} change={change} turn={store.turn} undo={() => store.undo(doc.id)} voice={voice} leave={leave} reader={reader} closeReader={closeReader} bare={bare} setTyping={setTyping} />}
      {doc.mode === "outline" && <OutlineScreen key={doc.id} doc={doc} change={change} voice={voice} />}
      {doc.mode === "board" && <BoardScreen key={doc.id} doc={doc} bookId={bookId} change={change} voice={voice} />}
      {doc.mode === "bible" && <BibleScreen key={doc.id} doc={doc} bookId={bookId} change={change} voice={voice} />}
      {(dictation || mode !== "write" || talking) && <VoiceBar mode={mode} voice={voice} onPage={mode === "scratch" || mode === "write" || mode === "outline" ? () => leave(() => setSheet("transcribe")) : undefined} />}

      {sheet === "pages" && !moving && !deleting && (
        <Sheet title={t("Projects")} onClose={() => setSheet(null)}>
          {many && (
            <section>
              <h3>{book ? t("Boards in {nameOf}", { nameOf: nameOf(book) }) : mode === "scratch" ? t("Loose Pages") : t("Loose {page}s", { page })}</h3>
              <ul className="pages">
                {here.map((item) => (
                  <li key={item.id} className={item.id === doc.id ? "current" : ""}>
                    <button type="button" onClick={() => leave(() => (store.openDoc(item), setSheet(null)))}>
                      {docName(item)}
                      <small>{when(item.updatedAt)}</small>
                    </button>
                    {!book && books.length > 0 && !isBlank(item) && (
                      <button type="button" className="icon" aria-label={t("Move {docName} to a project", { docName: docName(item) })} onClick={() => setMoving(item as PageDoc)}>
                        <Icon name="next" />
                      </button>
                    )}
                    <button type="button" className="icon" aria-label={t("Delete {docName}", { docName: docName(item) })} onClick={() => leave(() => (store.removeDoc(item), setGone(isBlank(item) ? null : { name: docName(item), docs: [item] })))}>
                      <Icon name="trash" />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="to-settings" onClick={() => leave(() => (store.addDoc(mode as PageDoc["mode"]), setSheet(null)))}>
                <Icon name="plus" />{" "}{tx("New {page}", { page })}
              </button>
              <h3>{t("All projects")}</h3>
            </section>
          )}
          <ul className="pages">
            {books.map((item) => {
              const boards = store.docs.filter((other) => other.mode === "board" && projectOf(other) === item.id && !isBlank(other)).length;
              const { length } = chapters(item);
              return (
                <li key={item.id} className={item === book ? "current" : ""}>
                  <button type="button" className="covered" onClick={() => leave(() => (store.openProject(item.id), setSheet(null)))}>
                    <Cover bookId={item.id} />
                    <span>
                      {nameOf(item)}
                      <small>{[`${length} ${length === 1 ? "chapter" : "chapters"}`, boards && `${boards} ${boards === 1 ? "board" : "boards"}`].filter(Boolean).join(" · ")}</small>
                    </span>
                  </button>
                  <button type="button" className="icon" aria-label={t("Delete the project {nameOf}", { nameOf: nameOf(item) })} onClick={() => setDeleting(item)}>
                    <Icon name="trash" />
                  </button>
                </li>
              );
            })}
            <li className={book ? "" : "current"}>
              <button type="button" onClick={() => leave(() => (store.openProject(LOOSE), setSheet(null)))}>
                {t("No project")}
              </button>
            </li>
          </ul>
          <button type="button" className="to-settings" onClick={() => leave(() => (store.addProject(), setSheet(null)))}>
            <Icon name="plus" />{" "}{t("New project")}
          </button>
          <MissivesButton onOpen={() => leave(() => setSheet("loose"))} />
          <button type="button" className="to-settings" onClick={() => (tell(""), setSheet("desk"))}>
            <Icon name="desk" />{" "}{t("Send or receive")}
          </button>
          <button type="button" className="to-settings" onClick={() => setSheet("backups")}>
            <Icon name="undo" />{" "}{t("Backups")}
          </button>
          <button type="button" className="to-settings" onClick={() => setSheet("settings")}>
            <Icon name="gear" />{" "}{t("Settings")}
          </button>
        </Sheet>
      )}
      {moving && (
        <Sheet title={t("Move {docName} to", { docName: docName(moving) })} onClose={() => setMoving(null)}>
          {moving.mode !== "board" && <p className="hint">{t("Goes at the end of the project's page.")}</p>}
          <div className="options">
            {books.map((item) => <button key={item.id} type="button" onClick={() => leave(() => (store.moveDoc(moving, item), setMoving(null), setSheet(null)))}>{nameOf(item)}</button>)}
          </div>
        </Sheet>
      )}
      {deleting && (
        <DeleteSheet
          name={nameOf(deleting)}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            await stopDictation();
            // Only this one, so that trouble with another project can't hold it up.
            await backUp(pagesOf(latest.current, deleting.id), { now: true });
            setGone({ name: nameOf(deleting), docs: store.removeProject(deleting.id) });
            setDeleting(null);
          }}
        />
      )}
      {asking && <PicturesSheet offer={asking.offer} onChoose={asking.answer} onClose={() => asking.answer(null)} />}
      {sheet === "desk" && !asking && <DeskSheet key={`desk-${doc.id}`} doc={doc} book={book} docs={store.docs} onImport={openBook} importing={opening} problem={news} onClose={() => setSheet(null)} />}
      {sheet === "backups" && !returning && <BackupsSheet project={store.project} docs={store.docs} onRestore={setReturning} onClose={() => setSheet(null)} />}
      {returning && <RestoreSheet copy={returning} docs={store.docs} onRestore={() => restore(returning)} onClose={() => setReturning(null)} />}
      {(sheet === "transcribe" || sheet === "loose") && (
        <PageSheet
          stack={sheet === "loose"}
          books={new Map(books.map((item) => [item.id, nameOf(item)]))}
          outline={mode === "outline"}
          project={store.project}
          names={store.docs.flatMap((item) => (item.mode === "bible" && projectOf(item) === store.project ? item.bible.entries.flatMap((entry) => [entry.name, ...entry.aliases]) : []))}
          onClose={closeSheet}
          onLoose={(text, lines) => {
            tell("");
            setKept(store.keepLoose(text, lines));
            setSheet(null);
          }}
          onPhoto={(photo) => void photo.catch(() => tell(t("The words are saved. The photo couldn't be.")))}
          onInsert={mode !== "scratch" && mode !== "write" && mode !== "outline" ? undefined : (text) => {
            // On a line of its own, wherever the cursor is.
            if (voice.current?.points) voice.current.points(text);
            else voice.current?.hear(`\n\n${text}`);
            setSheet(null);
          }}
        />
      )}
      {sheet === "settings" && <SettingsSheet onClose={() => setSheet(null)} />}
      {(news || unseen.length > 0) && !sheet && (
        <div className="toast" role="status">
          <p>{[news, unseen.length > 0 && `There's also work in ${listed.format(unseen.map((id) => tabOf(id).name))}.`].filter(Boolean).join(" ")}</p>
          {unseen.length > 0 && (
            <button type="button" onClick={() => (setSettings({ hidden: hidden.filter((id) => !unseen.includes(id)) }), tell(""))}>
              {unseen.length > 1 ? t("Show tabs") : t("Show tab")}
            </button>
          )}
          <button type="button" onClick={() => tell("")}>
            {t("OK")}
          </button>
        </div>
      )}
      {/* Putting it back is only safe until something else changes. */}
      {turned && !sheet && turned.after.every((item) => store.docs.includes(item)) && (
        <div className="toast" role="status">
          <span>{turned.said}</span>
          <button type="button" onClick={() => (turned.before.forEach((item) => change(item)), setTurned(null))}>
            {t("Undo")}
          </button>
        </div>
      )}
      {kept && !sheet && !news && (
        <div className="toast" role="status">
          <span>{t("Saved in Loose Pages")}</span>
          <button type="button" onClick={() => openPage(kept)}>
            {t("Open")}
          </button>
        </div>
      )}
      {gone && (
        <div className="toast" role="status">
          <span>{t("Deleted {name}", { name: gone.name })}</span>
          <button type="button" onClick={() => (store.restoreDocs(gone.docs), setGone(null))}>
            {t("Undo")}
          </button>
        </div>
      )}
    </div>
  );
}

/** The way to the photos kept for the desktop. */
function MissivesButton({ onOpen }: { onOpen: () => void }) {
  const [unsent, setUnsent] = useState(0);
  useEffect(() => void savedPages().then((pages) => setUnsent(pages.filter((page) => !page.sent).length)).catch(() => {}), []);
  return (
    <button type="button" className="to-settings" onClick={onOpen}>
      <Icon name="camera" />{" "}{t("Missives")}{" "}{unsent > 0 && <small>{tx("{unsent} to send", { unsent })}</small>}
    </button>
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
          <button ref={close} type="button" className="icon" aria-label={t("Close")} onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Scratch({ doc, change, voice, pages }: { doc: ScratchDoc; change: (doc: Doc, key?: string) => void; voice: Voice; /** The way to the other pages, if there are any. */ pages: React.ReactNode }) {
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
      <textarea id="pad" ref={start} aria-label={t("Scratchpad")} placeholder={t("Get it down. Sort it out later.")} autoCapitalize="sentences" value={live.value} onChange={(event) => live.onChange(event.target.value)} />
      {pages && <div className="writing-tools" onMouseDown={(event) => event.preventDefault()}>{pages}</div>}
    </main>
  );
}
