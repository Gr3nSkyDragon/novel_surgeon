import { useCallback, useEffect, useRef, useState } from "react";
import { BoardScreen } from "./BoardScreen";
import { Icon } from "./Icon";
import { OutlineScreen } from "./OutlineScreen";
import { SendSheet } from "./SendSheet";
import { docName, isBlank, useStore, type Doc, type Mode, type ScratchDoc } from "./store";

const MODES: { id: Mode; name: string; page: string }[] = [
  { id: "scratch", name: "Scratchpad", page: "page" },
  { id: "outline", name: "Outline", page: "outline" },
  { id: "board", name: "Brainstorm", page: "board" },
];

export function App() {
  const store = useStore();
  const { doc, mode, change } = store;
  const [sheet, setSheet] = useState<"pages" | "send" | null>(null);
  const [gone, setGone] = useState<Doc | null>(null);
  const page = MODES.find((item) => item.id === mode)!.page;

  useEffect(() => {
    if (!gone) return;
    const timer = setTimeout(() => setGone(null), 6000);
    return () => clearTimeout(timer);
  }, [gone]);

  return (
    <div className="app">
      <header>
        <nav aria-label="Mode">
          {MODES.map((item) => (
            <button key={item.id} type="button" aria-current={item.id === mode ? "page" : undefined} onClick={() => store.setMode(item.id)}>
              {item.name}
            </button>
          ))}
        </nav>
        <div className="bar">
          <button type="button" className="icon" aria-label={`All ${page}s`} onClick={() => setSheet("pages")}>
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
          <button type="button" className="icon" aria-label={`New ${page}`} onClick={() => store.addDoc(mode)}>
            <Icon name="plus" />
          </button>
        </div>
        {!store.saved && <p className="warning" role="alert">This phone isn't letting the app save. Copy anything you want to keep.</p>}
      </header>

      {doc.mode === "scratch" && <Scratch key={doc.id} doc={doc} change={change} />}
      {doc.mode === "outline" && <OutlineScreen key={doc.id} doc={doc} change={change} />}
      {doc.mode === "board" && <BoardScreen key={doc.id} doc={doc} change={change} />}

      {sheet === "pages" && (
        <Sheet title={`Your ${page}s`} onClose={() => setSheet(null)}>
          <ul className="pages">
            {store.docs
              .filter((item) => item.mode === mode)
              .sort((a, b) => b.updatedAt - a.updatedAt)
              .map((item) => (
                <li key={item.id} className={item.id === doc.id ? "current" : ""}>
                  <button type="button" onClick={() => (store.openDoc(item), setSheet(null))}>
                    {docName(item)}
                    <small>{new Date(item.updatedAt).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</small>
                  </button>
                  <button type="button" className="icon" aria-label={`Delete ${docName(item)}`} onClick={() => (store.removeDoc(item), setGone(isBlank(item) ? null : item))}>
                    <Icon name="trash" />
                  </button>
                </li>
              ))}
          </ul>
        </Sheet>
      )}
      {sheet === "send" && doc.mode !== "board" && <SendSheet doc={doc} onClose={() => setSheet(null)} />}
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

function Scratch({ doc, change }: { doc: ScratchDoc; change: (doc: Doc, key?: string) => void }) {
  // Opens with the cursor at the end, ready to write.
  const start = useCallback((field: HTMLTextAreaElement | null) => {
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
