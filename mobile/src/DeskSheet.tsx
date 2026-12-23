import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { useState } from "react";
import { writePages } from "../../src/model/phone";
import { Sheet } from "./App";
import { bookFromDesk, pairedDesk, sendToDesk, unpair } from "./desk";
import { bookFile, bookMarkdown } from "./model/book";
import { foldIn, pageFile } from "./model/pages";
import { originOf } from "./origins";
import { pictureBytes, pictureText } from "./pictures";
import { settle, toMarkdown, toNumbered } from "./model/outline";
import { Scanner } from "./Scanner";
import { docName, isBlank, type Doc, type OutlineDoc } from "./store";
import { toBase64 } from "./voice/wav";

/** What each level turns into on the desktop. */
function landing(doc: OutlineDoc): string {
  const deepest = Math.max(...settle(doc.points.filter((point) => point.text.trim())).map((point) => point.depth));
  if (deepest <= 0 && !doc.home) return "Each point becomes a chapter.";
  if (deepest === 1 && !doc.home) return "Numbers become chapters and letters become their beats.";
  const base = "Numbers become acts, letters become chapters and numerals (i, ii) become beats.";
  return deepest > 2 ? `${base} Anything deeper also becomes a beat, so it loses its extra nesting.` : base;
}

/** The words on their own, to copy. A board has none worth copying without its layout. */
function wordsOf(doc: Doc, whole: boolean): string {
  if (doc.mode === "outline") return toMarkdown(doc.points);
  if (doc.mode === "notes") return doc.notes.map((note) => note.text.trim()).filter(Boolean).join("\n\n");
  if (doc.mode === "write") return bookMarkdown(doc, doc.title.trim() || "Untitled", whole ? undefined : doc.at);
  if (doc.mode === "scratch") return doc.text;
  return "";
}

function arrives(doc: Doc, whole: boolean): string {
  if (doc.mode === "write")
    return whole
      ? "Only what you changed here goes into the desktop's copy. Nothing there is overwritten, and its ornaments, fonts and covers stay as they are."
      : "It comes in as a new chapter each time. To update the same chapter instead, send the whole book.";
  if (doc.mode === "outline") return `The desktop shows what will change before it lays anything out. ${landing(doc)}`;
  const again = "Sending it again updates it.";
  if (doc.mode === "board") return `It goes into the open book's ${doc.home?.board?.kind === "mood" ? "Mood Board" : "Brainstorm"}, laid out as it is here, with its pictures. ${again}`;
  if (doc.mode === "notes") return `These go into the open book's notes. ${again} Recordings stay on this phone; share one from its own note.`;
  return `This goes into the open book's scratchpad. ${again}`;
}

type Props = { doc: Doc; docs: Doc[]; onImport: (find: () => Promise<File>) => void; importing: boolean; /** What went wrong with the last import. */ problem: string; onClose: () => void };

/** Everything that goes to the desktop or comes from it. Both ways have the same two routes, called the same. */
export function DeskSheet({ doc, docs, onImport, importing, problem, onClose }: Props) {
  const [said, setSaid] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [whole, setWhole] = useState(doc.mode === "write" && !!doc.look);
  /** What to go on with once the desktop's code is scanned. */
  const [scanning, setScanning] = useState<"send" | "import" | null>(null);
  const [paired, setPaired] = useState(() => !!pairedDesk());
  const markdown = wordsOf(doc, whole);
  const native = Capacitor.isNativePlatform();
  const tell = (text: string, bad = false) => (setSaid(text), setWrong(bad));

  const make = async (): Promise<{ name: string; title: string; bytes: Uint8Array<ArrayBuffer>; missing?: boolean }> => {
    const chapter = doc.mode === "write" && !whole ? doc.project.chapters.find((item) => item.id === doc.at)?.title : "";
    const title = chapter || (doc.mode === "write" ? doc.title.trim() || "Untitled" : docName(doc));
    const name = title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Untitled";
    if (doc.mode !== "write") {
      const file = pageFile(doc, doc.title.trim() || doc.home?.board?.name || title);
      const pictures = doc.mode === "board" ? { pictures: await pictureText(doc.canvas.ideas.flatMap((idea) => idea.picture ?? [])) } : {};
      return { title, name: `${name}.novelsurgeon`, bytes: new TextEncoder().encode(writePages({ ...file, ...pictures })) };
    }
    if (!whole) return { title, name: `${name}.md`, bytes: new TextEncoder().encode(markdown) };
    const origin = await originOf(doc.id);
    const book = foldIn(doc, docs);
    return { title, name: `${name}.novelsurgeon`, bytes: await bookFile(book, title, origin, await pictureBytes(book.project.boards.flatMap((board) => board.nodes.flatMap((node) => node.image ?? [])))), missing: !!doc.look && !origin };
  };
  const run = async (act: () => Promise<string>) => {
    setBusy(true);
    tell("");
    try {
      tell(await act());
    } catch (error) {
      if (!/cancel/i.test(String(error))) tell(error instanceof Error && !("code" in error) ? error.message : "Couldn't open sharing.", true);
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const file = await make();
      return sendToDesk(file.name, file.bytes);
    });
  const share = () =>
    run(async () => {
      const file = await make();
      const { uri } = await Filesystem.writeFile({ path: file.name, data: await toBase64(new Blob([file.bytes])), directory: Directory.Cache });
      await Share.share({ title: file.title, files: [uri] });
      return file.missing ? "This phone no longer has the book's picture files. Bring this into the desktop's own copy with Import Files, which still has them." : "";
    });
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      tell("Copied");
    } catch {
      tell("Couldn't copy. Select the text above instead.", true);
    }
  };

  const fetch = () => onImport(bookFromDesk);
  const working = busy || importing;
  const route = (way: "send" | "import") => (paired ? (way === "send" ? send() : fetch()) : setScanning(way));

  if (scanning) {
    return (
      <Sheet title="Connect to your desktop" onClose={() => setScanning(null)}>
        <Scanner onPaired={() => (setPaired(true), setScanning(null), scanning === "send" ? void send() : fetch())} />
      </Sheet>
    );
  }
  return (
    <Sheet title="Desktop" onClose={onClose}>
      {!isBlank(doc) && (
        <section className="way" aria-labelledby="send-way">
          <h3 id="send-way">Send to desktop</h3>
          {doc.mode === "write" && (
            <div className="choice" role="group" aria-label="What to send">
              <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>This chapter</button>
              <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>Whole book</button>
            </div>
          )}
          {doc.mode !== "board" && <pre tabIndex={0}>{doc.mode === "outline" ? toNumbered(doc.points) : markdown.length > 5000 ? `${markdown.slice(0, 5000)}…` : markdown}</pre>}
          <p className="hint">{arrives(doc, whole)}</p>
          <div className="actions">
            {native && <button type="button" className="primary" disabled={working} onClick={() => route("send")}>{busy ? "Working…" : "Send over Wi-Fi"}</button>}
            {native && <button type="button" disabled={working} onClick={share}>Send as a file</button>}
            {markdown && <button type="button" className={native ? "" : "primary"} onClick={() => copy(markdown)}>Copy text</button>}
            {doc.mode === "outline" && <button type="button" onClick={() => copy(toNumbered(doc.points))}>Copy with numbers</button>}
          </div>
          <p role={wrong ? "alert" : "status"}>{said}</p>
        </section>
      )}
      <section className="way" aria-labelledby="import-way">
        <h3 id="import-way">Import from desktop</h3>
        <p className="hint">Brings in a book, with its notes, scratchpad, outline and boards in the other tabs. If it's already here, what you wrote here is kept.</p>
        <div className="actions">
          {native && <button type="button" className="primary" disabled={working} onClick={() => route("import")}>{importing ? "Working…" : "Import over Wi-Fi"}</button>}
          <label className={working ? "pick busy" : "pick"}>
            {importing && !native ? "Working…" : "Import from a file"}
            <input
              type="file"
              aria-label="Import from a file"
              disabled={working}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) onImport(async () => file);
              }}
            />
          </label>
        </div>
        {problem && <p role="alert">{problem}</p>}
      </section>
      <p className="hint">
        {native ? "Wi-Fi: first open Tools, Apprentice on the desktop. It imports the book that is open there. " : "Wi-Fi and sending files work in the Android app. "}
        {"Files: the desktop makes one with Tools, Export, Novel Surgeon Project"}
        {native ? ", and takes one from the phone with Import Files." : "."}
        {native && doc.mode === "write" && whole && !doc.look && " If the desktop doesn't have this book yet, choose Import a project on its projects page instead."}
        {native && paired && <button type="button" className="link" onClick={() => (unpair(), setPaired(false))}>Forget this desktop</button>}
      </p>
    </Sheet>
  );
}
