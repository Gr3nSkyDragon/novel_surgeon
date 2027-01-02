import { t } from "../../src/i18n";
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
import { tabOf } from "./tabs";
import { foldIn, outlineChanged, pageFile } from "./model/pages";
import { lacks, originOf } from "./origins";
import { snapshotsToSend } from "./snaps";
import { pictureBytes, pictureText } from "./pictures";
import { settle, toMarkdown, toNumbered } from "./model/outline";
import { setSettings, useSettings } from "./settings";
import { useSyncSaid } from "./sync";
import { Pair } from "./Pair";
import { docName, isBlank, projectOf, type Doc, type OutlineDoc, type WriteDoc } from "./store";
import { toBase64 } from "./voice/wav";

/** What each level turns into on the desktop. */
function landing(doc: OutlineDoc): string {
  const deepest = Math.max(...settle(doc.points.filter((point) => point.text.trim())).map((point) => point.depth));
  if (deepest <= 0 && !doc.home?.outline) return t("Points become chapters.");
  if (deepest === 1 && !doc.home?.outline) return t("Numbers become chapters, and letters become beats.");
  const base = t("Numbers become acts, letters chapters, and numerals (i, ii) beats.");
  return deepest > 2 ? t("{base} Deeper points become beats too.", { base }) : base;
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
function arrives(doc: Doc, whole: boolean, fresh: boolean): string {
  if (whole && fresh) return t("A book the desktop doesn't have yet is added there.");
  if (whole) return t("Outline changes wait for your OK on the desktop.");
  if (doc.mode === "write") return t("Adds a new chapter. To update one, send the whole project.");
  if (doc.mode === "outline") return landing(doc);
  if (doc.mode === "notes" && doc.notes.some((note) => note.recordings.length)) return t("Recordings stay on this phone.");
  return "";
}

type Props = { doc: Doc; /** The project it is in. */ book?: WriteDoc; docs: Doc[]; onImport: (find: () => Promise<File>) => void; importing: boolean; /** What went wrong with the last import. */ problem: string; onClose: () => void };

/** Everything that goes to the desktop or comes from it. Both ways have the same two routes, called the same. */
export function DeskSheet({ doc, book, docs, onImport, importing, problem, onClose }: Props) {
  const [said, setSaid] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [whole, setWhole] = useState(!!book);
  /** What to go on with once paired with the desktop. */
  const [scanning, setScanning] = useState<"send" | "import" | null>(null);
  const [paired, setPaired] = useState(() => !!pairedDesk());
  const { sync } = useSettings();
  const syncing = useSyncSaid();
  const markdown = wordsOf(doc, whole);
  const hint = arrives(doc, whole, !book?.look);
  const native = Capacitor.isNativePlatform();
  const tell = (text: string, bad = false) => (setSaid(text), setWrong(bad));

  const make = async (): Promise<{ name: string; title: string; bytes: Uint8Array<ArrayBuffer>; missing?: boolean; /** Some pictures were left on the desktop. */ left?: boolean }> => {
    const chapter = doc.mode === "write" && !whole ? doc.project.chapters.find((item) => item.id === doc.at)?.title : "";
    const project = book?.title.trim() || t("Untitled");
    const title = chapter || (whole || doc.mode === "write" ? project : doc.mode === "board" || !book ? docName(doc) : `${project} ${tabOf(doc.mode).name}`);
    const name = title.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || t("Untitled");
    if (whole && book) {
      const origin = await originOf(book.id);
      const full = foldIn(book, docs);
      const shown = bookPictures(full.project, full.texts);
      const own = await pictureBytes(shown);
      const left = !!origin && (await lacks(origin, shown.filter((path) => !own.some((item) => item.path === path))));
      return { title, name: `${name}.novelsurgeon`, bytes: await bookFile(full, title, origin, own, await snapshotsToSend(book.id)), left, missing: !!book.look && !origin };
    }
    if (doc.mode !== "write") {
      const file = pageFile(doc, doc.title.trim() || doc.home?.board?.name || title);
      const shown = doc.mode === "board" ? doc.canvas.ideas.flatMap((idea) => idea.picture ?? []) : doc.mode === "bible" ? bookPictures({ boards: [], bible: doc.bible }) : [];
      const pictures = shown.length ? { pictures: await pictureText(shown) } : {};
      return { title, name: `${name}.novelsurgeon`, bytes: new TextEncoder().encode(writePages({ ...file, ...pictures })) };
    }
    return { title, name: `${name}.md`, bytes: new TextEncoder().encode(markdown) };
  };
  /** The project's outline as a file of its own, if it was changed here: it moves chapters, so the desktop shows it first. */
  const outlineFile = (): { name: string; bytes: Uint8Array<ArrayBuffer> } | null => {
    const outline = whole && docs.find((item): item is OutlineDoc => item.mode === "outline" && projectOf(item) === book!.id);
    if (!outline || !outline.points.some((point) => point.text.trim()) || !outlineChanged(outline)) return null;
    return { name: "Outline.novelsurgeon", bytes: new TextEncoder().encode(writePages(pageFile(outline, ""))) };
  };
  const run = async (act: () => Promise<string>) => {
    setBusy(true);
    tell("");
    try {
      tell(await act());
    } catch (error) {
      if (!/cancel/i.test(String(error))) tell(error instanceof Error && !("code" in error) ? error.message : t("Couldn't open sharing."), true);
    } finally {
      setBusy(false);
    }
  };
  const send = () =>
    run(async () => {
      const file = await make();
      const said = await sendToDesk(file.name, file.bytes);
      const outline = outlineFile();
      return outline ? `${said} ${(await sendToDesk(outline.name, outline.bytes)).replace(/^Sent\. /, "")}` : said;
    });
  const share = () =>
    run(async () => {
      const file = await make();
      const files: string[] = [];
      for (const { name, bytes } of [file, outlineFile()].filter((item) => !!item)) {
        files.push((await Filesystem.writeFile({ path: name, data: await toBase64(new Blob([bytes])), directory: Directory.Cache })).uri);
      }
      await Share.share({ title: file.title, files });
      return file.left ? t("The pictures you left on the desktop aren't in this file. There, use Import Files in the original book to keep them.") : file.missing ? t("The book's pictures are missing on this phone. On the desktop, use Import Files in the original book to keep them.") : "";
    });
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      tell("Copied");
    } catch {
      tell(t("Couldn't copy. Select the text above."), true);
    }
  };

  const fetch = () => onImport(bookFromDesk);
  const working = busy || importing;
  const route = (way: "send" | "import") => (paired ? (way === "send" ? send() : fetch()) : setScanning(way));

  if (scanning) {
    return (
      <Sheet title={t("Pair with Your Desktop")} onClose={() => setScanning(null)}>
        <Pair onPaired={() => (setPaired(true), setScanning(null), scanning === "send" ? void send() : fetch())} />
      </Sheet>
    );
  }
  return (
    <Sheet title={t("Desktop")} onClose={onClose}>
      {(!isBlank(doc) || !!book) && (
        <section className="way" aria-labelledby="send-way">
          <h3 id="send-way">{t("Send to Desktop")}</h3>
          {book && (
            <div className="choice" role="group" aria-label={t("What to Send")}>
              <button type="button" aria-pressed={!whole} onClick={() => setWhole(false)}>{doc.mode === "write" ? t("This Chapter") : doc.mode === "board" ? t("This Board") : t("Only {name}", { name: tabOf(doc.mode).name })}</button>
              <button type="button" aria-pressed={whole} onClick={() => setWhole(true)}>{t("Whole Project")}</button>
            </div>
          )}
          {doc.mode !== "board" && !(whole && doc.mode !== "write") && markdown && <pre tabIndex={0}>{doc.mode === "outline" ? toNumbered(doc.points) : markdown.length > 5000 ? `${markdown.slice(0, 5000)}…` : markdown}</pre>}
          {hint && <p className="hint">{hint}</p>}
          <div className="actions">
            {native && <button type="button" className="primary" disabled={working || (!whole && isBlank(doc))} onClick={() => route("send")}>{busy ? t("Working…") : t("Send Over Wi-Fi")}</button>}
            {native && <button type="button" disabled={working || (!whole && isBlank(doc))} onClick={share}>{t("Send as a File")}</button>}
            {markdown && !(whole && doc.mode !== "write") && <button type="button" className={native ? "" : "primary"} onClick={() => copy(markdown)}>{t("Copy Text")}</button>}
            {doc.mode === "outline" && !whole && <button type="button" onClick={() => copy(toNumbered(doc.points))}>{t("Copy with Numbers")}</button>}
          </div>
          <p role={wrong ? "alert" : "status"}>{said}</p>
        </section>
      )}
      <section className="way" aria-labelledby="import-way">
        <h3 id="import-way">{t("Receive from Desktop")}</h3>
        <p className="hint">{t("Brings the project open there. Keeps what you wrote here.")}</p>
        <div className="actions">
          {native && <button type="button" className="primary" disabled={working} onClick={() => route("import")}>{importing ? t("Working…") : t("Receive Over Wi-Fi")}</button>}
          <label className={working ? "pick busy" : "pick"}>
            {importing && !native ? t("Working…") : t("Import from a File")}
            <input
              type="file"
              aria-label={t("Import from a File")}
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
      {native && paired && (
        <section className="way">
          <label className="switch">
            <span>{t("Sync Automatically")}</span>
            <input type="checkbox" role="switch" checked={sync} onChange={(event) => setSettings({ sync: event.target.checked })} />
          </label>
          <p className="hint" role="status">{sync ? syncing : t("Turn it on in the desktop’s phone window too.")}</p>
        </section>
      )}
      <p className="hint">
        {native ? t("For Wi-Fi, click the phone button at the top of the desktop app. For a file, use Tools > Export > Novel Surgeon Project there.") : t("Wi-Fi needs the phone app. For a file, use Tools > Export > Novel Surgeon Project there.")}
        {native && paired && <button type="button" className="link" onClick={() => (unpair(), setPaired(false))}>{t("Forget This Desktop")}</button>}
      </p>
    </Sheet>
  );
}
