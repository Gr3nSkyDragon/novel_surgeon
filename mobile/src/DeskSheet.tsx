import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { useState } from "react";
import { bookPictures } from "../../src/model/bible";
import { bibleMarkdown } from "./model/bible";
import { writePages } from "../../src/model/phone";
import { Sheet } from "./App";
import { bookFromDesk, pairedDesk, sendToDesk, unpair } from "./desk";
import { bookFile, bookMarkdown } from "./model/book";
import { foldIn, pageFile } from "./model/pages";
import { lacks, originOf } from "./origins";
import { snapshotsToSend } from "./snaps";
import { pictureBytes, pictureText } from "./pictures";
import { settle, toMarkdown, toNumbered } from "./model/outline";
import { Pair } from "./Pair";
import { docName, isBlank, type Doc, type OutlineDoc } from "./store";
import { toBase64 } from "./voice/wav";

/** What each level turns into on the desktop. */
function landing(doc: OutlineDoc): string {
  const deepest = Math.max(...settle(doc.points.filter((point) => point.text.trim())).map((point) => point.depth));
  if (deepest <= 0 && !doc.home) return "Points become chapters.";
  if (deepest === 1 && !doc.home) return "Numbers become chapters, and letters become beats.";
  const base = "Numbers become acts, letters chapters, and numerals (i, ii) beats.";
  return deepest > 2 ? `${base} Deeper points become beats too.` : base;
}

/** The words on their own, to copy. A board has none worth copying without its layout. */
function wordsOf(doc: Doc, whole: boolean): string {
  if (doc.mode === "outline") return toMarkdown(doc.points);
  if (doc.mode === "notes") return doc.notes.map((note) => note.text.trim()).filter(Boolean).join("\n\n");
  if (doc.mode === "write") return bookMarkdown(doc, doc.title.trim() || "Untitled", whole ? undefined : doc.at);
  if (doc.mode === "scratch") return doc.text;
  if (doc.mode === "bible") return bibleMarkdown(doc.bible);
  return "";
}

/** Only what nobody would guess. */
function arrives(doc: Doc, whole: boolean): string {
  if (doc.mode === "write") return whole ? "" : "Adds a new chapter. To update one, send the whole book.";
  if (doc.mode === "outline") return landing(doc);
  if (doc.mode === "notes" && doc.notes.some((note) => note.recordings.length)) return "Recordings stay on this phone.";
  return "";
}

type Props = { doc: Doc; docs: Doc[]; onImport: (find: () => Promise<File>) => void; importing: boolean; /** What went wrong with the last import. */ problem: string; onClose: () => void };

/** Everything that goes to the desktop or comes from it. Both ways have the same two routes, called the same. */
export function DeskSheet({ doc, docs, onImport, importing, problem, onClose }: Props) {
  const [said, setSaid] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [whole, setWhole] = useState(doc.mode === "write" && !!doc.look);
  /** What to go on with once paired with the desktop. */
  const [scanning, setScanning] = useState<"send" | "import" | null>(null);
  const [paired, setPaired] = useState(() => !!pairedDesk());
  const markdown = wordsOf(doc, whole);
  const native = Capacitor.isNativePlatform();
  const tell = (text: string, bad = false) => (setSaid(text), setWrong(bad));

  const make = async (): Promise<{ name: string; title: string; bytes: Uint8Array<ArrayBuffer>; missing?: boolean; /** Some pictures were left on the desktop. */ left?: boolean }> => {
    const chapter = doc.mode === "write" && !whole ? doc.project.chapters.find((item) => item.id === doc.at)?.title : "";
    const title = chapter || (doc.mode === "write" ? doc.title.trim() || "Untitled" : docName(doc));
    const name = title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Untitled";
    if (doc.mode !== "write") {
      const file = pageFile(doc, doc.title.trim() || doc.home?.board?.name || title);
      const shown = doc.mode === "board" ? doc.canvas.ideas.flatMap((idea) => idea.picture ?? []) : doc.mode === "bible" ? bookPictures({ boards: [], bible: doc.bible }) : [];
      const pictures = shown.length ? { pictures: await pictureText(shown) } : {};
      return { title, name: `${name}.novelsurgeon`, bytes: new TextEncoder().encode(writePages({ ...file, ...pictures })) };
    }
    if (!whole) return { title, name: `${name}.md`, bytes: new TextEncoder().encode(markdown) };
    const origin = await originOf(doc.id);
    const book = foldIn(doc, docs);
    const shown = bookPictures(book.project);
    const own = await pictureBytes(shown);
    const left = !!origin && (await lacks(origin, shown.filter((path) => !own.some((item) => item.path === path))));
    return { title, name: `${name}.novelsurgeon`, bytes: await bookFile(book, title, origin, own, await snapshotsToSend(doc.id)), left, missing: !!doc.look && !origin };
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
      return file.left ? "The pictures you left on the desktop aren't in this file. There, use Import Files in the original book to keep them." : file.missing ? "The book's pictures are missing on this phone. On the desktop, use Import Files in the original book to keep them." : "";
    });
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      tell("Copied");
    } catch {
      tell("Couldn't copy. Select the text above.", true);
    }
  };

  const fetch = () => onImport(bookFromDesk);
  const working = busy || importing;
  const route = (way: "send" | "import") => (paired ? (way === "send" ? send() : fetch()) : setScanning(way));

  if (scanning) {
    return (
      <Sheet title="Pair with your desktop" onClose={() => setScanning(null)}>
        <Pair onPaired={() => (setPaired(true), setScanning(null), scanning === "send" ? void send() : fetch())} />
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
          {arrives(doc, whole) && <p className="hint">{arrives(doc, whole)}</p>}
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
        <h3 id="import-way">Receive from desktop</h3>
        <p className="hint">Keeps what you wrote here.</p>
        <div className="actions">
          {native && <button type="button" className="primary" disabled={working} onClick={() => route("import")}>{importing ? "Working…" : "Receive over Wi-Fi"}</button>}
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
        {native ? "For Wi-Fi, open Tools > Apprentice on the desktop. " : "Wi-Fi needs the phone app. "}
        {"For a file, use Tools > Export > Novel Surgeon Project there."}
        {native && paired && <button type="button" className="link" onClick={() => (unpair(), setPaired(false))}>Forget this desktop</button>}
      </p>
    </Sheet>
  );
}
