import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { useState } from "react";
import { Sheet } from "./App";
import { bookFile, bookMarkdown } from "./model/book";
import { originOf } from "./origins";
import { settle, toMarkdown, toNumbered } from "./model/outline";
import { docName, type NotesDoc, type OutlineDoc, type ScratchDoc, type WriteDoc } from "./store";
import { toBase64 } from "./voice/wav";

/** What each level turns into in the desktop's "From an outline…". */
function landing(doc: OutlineDoc): string {
  const deepest = Math.max(...settle(doc.points.filter((point) => point.text.trim())).map((point) => point.depth));
  if (deepest <= 0) return "On the desktop, each point becomes a chapter.";
  if (deepest === 1) return "On the desktop, numbers become chapters and letters become their beats.";
  const base = "On the desktop, numbers become acts, letters become chapters and numerals (i, ii) become beats.";
  return deepest > 2 ? `${base} Anything deeper also becomes a beat, so it loses its extra nesting.` : base;
}

function wordsOf(doc: ScratchDoc | NotesDoc | WriteDoc | OutlineDoc, whole: boolean): string {
  if (doc.mode === "outline") return toMarkdown(doc.points);
  if (doc.mode === "notes") return doc.notes.map((note) => note.text.trim()).filter(Boolean).join("\n\n");
  if (doc.mode === "write") return bookMarkdown(doc, doc.title.trim() || "Untitled", whole ? undefined : doc.at);
  return doc.text;
}

export function SendSheet({ doc, onClose }: { doc: ScratchDoc | NotesDoc | WriteDoc | OutlineDoc; onClose: () => void }) {
  const [said, setSaid] = useState("");
  const [whole, setWhole] = useState(false);
  const markdown = wordsOf(doc, whole);
  const native = Capacitor.isNativePlatform();

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setSaid("Copied");
    } catch {
      setSaid("Couldn't copy. Select the text above instead.");
    }
  };
  const share = async (book = false) => {
    try {
      const chapter = doc.mode === "write" && !whole && !book ? doc.project.chapters.find((item) => item.id === doc.at)?.title : "";
      const title = chapter || (doc.mode === "write" ? doc.title.trim() || "Untitled" : docName(doc));
      const name = title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Untitled";
      const file =
        book && doc.mode === "write"
          ? await Filesystem.writeFile({ path: `${name}.novelsurgeon`, data: await toBase64(new Blob([await bookFile(doc, title, await originOf(doc.id))])), directory: Directory.Cache })
          : await Filesystem.writeFile({ path: `${name}.md`, data: markdown, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title, files: [file.uri] });
    } catch (error) {
      if (!/cancel/i.test(String(error))) setSaid("Couldn't open sharing. Copy it instead.");
    }
  };

  if (doc.mode === "write") {
    return (
      <Sheet title="Send to desktop" onClose={onClose}>
        <div className="choice" role="group" aria-label="What to send">
          <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>This chapter</button>
          <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>Whole book</button>
        </div>
        <pre tabIndex={0}>{markdown.length > 5000 ? `${markdown.slice(0, 5000)}…` : markdown}</pre>
        {whole ? (
          <p>Share the book file, then on the desktop open the same book, choose Import Files and pick it. Only what you changed here comes in, and nothing there is overwritten. If the desktop doesn't have this book yet, choose Import a project on the projects page. If Import Files won't take the file, update the desktop app first.</p>
        ) : (
          <p>Share the text file, then open a book on the desktop and choose Import Files. It comes in as a new chapter each time. To update the same chapter instead, send the whole book.</p>
        )}
        <div className="actions">
          {native && whole && <button type="button" className="primary" onClick={() => share(true)}>Share book file</button>}
          {native && <button type="button" className={whole ? "" : "primary"} onClick={() => share()}>Share text file</button>}
          <button type="button" className={native ? "" : "primary"} onClick={() => copy(markdown)}>Copy text</button>
        </div>
        {!native && <p className="hint">Sharing files works in the Android app.</p>}
        <p role="status">{said}</p>
      </Sheet>
    );
  }

  return (
    <Sheet title="Send to desktop" onClose={onClose}>
      <p>{doc.mode === "outline" ? landing(doc) : `Paste this into the desktop scratchpad, or share it as a file.${doc.mode === "notes" ? " This sends the words. Share a recording from its own note." : ""}`}</p>
      <pre tabIndex={0}>{doc.mode === "outline" ? toNumbered(doc.points) : markdown}</pre>
      <div className="actions">
        {native && (
          <button type="button" className="primary" onClick={() => share()}>
            Share file
          </button>
        )}
        <button type="button" className={native ? "" : "primary"} onClick={() => copy(markdown)}>
          Copy for desktop
        </button>
        {doc.mode === "outline" && (
          <button type="button" onClick={() => copy(toNumbered(doc.points))}>
            Copy with numbers
          </button>
        )}
      </div>
      {doc.mode === "outline" && <p className="hint">In Novel Surgeon, open Outline, choose From an outline… and paste it there.</p>}
      <p role="status">{said}</p>
    </Sheet>
  );
}
