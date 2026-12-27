import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "../App";
import { PictureButton } from "../PictureSheet";
import { toBase64 } from "../voice/wav";
import { detailsOf, downloadModel, gigabytes, isUnable, readPage, stopReader, usePageReader, wasStopped } from "./reader";
import { dropPage, keepPage, markSent, savedPages, sharePages, type SavedPage } from "./saved";
import { pairedDesk, sendPage } from "../desk";
import { Pair } from "../Pair";
import { Crop } from "../../../src/scribe/Crop";
import { everyWay, WAYS, type Lines, type Read } from "../../../src/scribe/lines";
import { cut, jpegOf, KEPT, openPhoto, rowsOf, snap, turn, type Found } from "../../../src/scribe/photo";
import { turned, wholeOf } from "../../../src/scribe/shape";
import { applyFix, nameFixes, tidy } from "../../../src/scribe/tidy";
import { setSettings, useSettings } from "../settings";

/** As large as the reader on the phone can use. */
const PAGE = 1600;

type Cropping = Found & { photo: HTMLCanvasElement; /** The saved page it came from. */ from?: string };
type Step =
  | { at: "photo" }
  | { at: "pair" }
  | ({ at: "crop"; busy: "" | "Reading…" | "Saving…" } & Cropping)
  | ({ at: "model" } & Cropping)
  | ({ at: "check"; page: string; text: Read } & Cropping);

const why = (reason: unknown) => (wasStopped(reason) ? "" : reason instanceof Error ? reason.message : "Something went wrong. Try again.");

/**
 * Handwritten pages. Any phone can photograph them and save them for the
 * desktop. One with the right chip can also turn a page into words itself.
 * `names` are those in the book, for the ones it misreads.
 */
export function PageSheet({ outline, names, project, onInsert, onClose }: { /** For the Outline tab. */ outline: boolean; names: string[]; project: string; onInsert: (text: string) => void; onClose: () => void }) {
  const { able, ready } = usePageReader();
  const { lines: usual } = useSettings();
  const [lines, setLines] = useState<Lines>(outline ? "outline" : usual);
  /** The model comes first, unless the writer would rather only save pages for now. */
  const [later, setLater] = useState(false);
  const [step, setStep] = useState<Step>({ at: "photo" });
  const [trouble, setTrouble] = useState<{ said: string; details?: string } | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      stopReader();
    };
  }, []);
  const shown = step.at === "check" ? step.page : "";
  useEffect(() => () => URL.revokeObjectURL(shown), [shown]);
  const fail = (reason: unknown) => here.current && setTrouble(why(reason) ? { said: why(reason), details: detailsOf(reason) } : null);
  const go = (next: Step) => (setTrouble(null), setStep(next));

  const pick = (file: Blob | undefined, from?: string) => {
    if (!file) return;
    setTrouble(null);
    openPhoto(file).then((photo) => here.current && go({ at: "crop", photo, ...(from ? { corners: wholeOf(photo.width, photo.height) } : snap(photo)), from, busy: "" }), fail);
  };
  const read = async ({ photo, corners, found, from }: Cropping) => {
    const page = { photo, corners, found, from };
    go({ at: "crop", ...page, busy: "Reading…" });
    try {
      const jpeg = await cut(page, PAGE);
      const text = tidy(await readPage(await toBase64(jpeg)));
      if (!here.current) return;
      if (!text) throw new Error("No words found on that page.");
      setStep({ at: "check", ...page, page: URL.createObjectURL(jpeg), text: everyWay(text, await rowsOf(jpeg).catch(() => [])) });
    } catch (reason) {
      if (!here.current) return;
      setStep({ at: "crop", ...page, busy: "" });
      fail(reason);
    }
  };
  const save = async ({ photo, corners, found, from }: Cropping) => {
    const page = { photo, corners, found, from };
    go({ at: "crop", ...page, busy: "Saving…" });
    try {
      const jpeg = await cut(page, KEPT);
      await turning.current;
      await keepPage(jpeg, project, from);
      if (here.current) setStep({ at: "photo" });
    } catch (reason) {
      if (!here.current) return;
      setStep({ at: "crop", ...page, busy: "" });
      fail(reason);
    }
  };

  /** A saved page stays the way it was turned. One turn after another, so the last is the one kept. */
  const turning = useRef<Promise<unknown>>(Promise.resolve());
  const rotate = (page: Extract<Step, { at: "crop" }>) => {
    const photo = turn(page.photo);
    go({ ...page, photo, corners: turned(page.corners, page.photo.height) });
    if (page.from) turning.current = turning.current.then(async () => keepPage(await jpegOf(photo), project, page.from)).catch(fail);
  };

  return (
    <Sheet title={step.at === "check" ? "Check the words" : step.at === "pair" ? "Pair with your desktop" : "Handwritten pages"} onClose={step.at === "pair" ? () => go({ at: "photo" }) : onClose}>
      {step.at === "photo" && able && !ready && !later ? (
        <Download onReady={() => setTrouble(null)} onUnable={fail} onLater={() => setLater(true)} />
      ) : step.at === "photo" ? (
        <>
          <div className="actions">
            <PictureButton label="Take a picture" icon="camera" capture onPick={(file) => pick(file)} />
            <PictureButton label="Choose a picture" icon="picture" onPick={(file) => pick(file)} />
          </div>
          <SavedPages onOpen={pick} onTrouble={fail} onPair={() => go({ at: "pair" })} />
        </>
      ) : step.at === "pair" ? (
        <Pair onPaired={() => go({ at: "photo" })} />
      ) : step.at === "model" ? (
        <Download onReady={() => void read(step)} onUnable={(reason) => (setStep({ ...step, at: "crop", busy: "" }), fail(reason))} />
      ) : step.at === "crop" ? (
        <>
          <Crop photo={step.photo} corners={step.corners} still={!!step.busy} onMove={(corners) => setStep({ ...step, corners })} />
          <div className="actions">
            {step.busy ? (
              step.busy === "Reading…" && <button type="button" onClick={stopReader}>Stop</button>
            ) : (
              <>
                <button type="button" onClick={() => void turning.current.then(() => go({ at: "photo" }))}>Back</button>
                <button type="button" onClick={() => rotate(step)}>Rotate</button>
                {step.from && <DeletePage key={step.from} onDelete={() => void turning.current.then(() => dropPage(step.from!)).then(() => go({ at: "photo" }), fail)} />}
                <button type="button" className={able ? "" : "primary"} onClick={() => void save(step)}>Save</button>
                {able && <button type="button" className="primary" onClick={() => (ready ? void read(step) : go({ ...step, at: "model" }))}>Read</button>}
              </>
            )}
          </div>
          {(step.busy || !step.found) && <p className="hint" role="status">{step.busy || "Drag the corners to the page."}</p>}
        </>
      ) : (
        <Check page={step.page} text={step.text} lines={lines} onLines={(next) => {
            setLines(next);
            // The Outline tab always starts with an outline.
            if (!outline) setSettings({ lines: next });
          }} names={names} onText={(text) => setStep({ ...step, text })}>
          <button type="button" onClick={() => go({ ...step, at: "crop", busy: "" })}>Back</button>
          <button type="button" className="primary" disabled={!step.text[lines].trim()} onClick={() => onInsert(step.text[lines].trim())}>Insert</button>
        </Check>
      )}
      {trouble && (
        <p role="alert">
          {trouble.said}
          {trouble.details && <> <button type="button" className="link" onClick={() => void navigator.clipboard.writeText(trouble.details!)}>Copy details</button></>}
        </p>
      )}
    </Sheet>
  );
}

/** Nothing brings a page back, so it takes a second tap. */
function DeletePage({ onDelete }: { onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return <button type="button" onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? "Tap to delete" : "Delete"}</button>;
}

/** Pages kept on the phone, to send to the desktop. */
function SavedPages({ onOpen, onTrouble, onPair }: { onOpen: (page: Blob, id: string) => void; onTrouble: (reason: unknown) => void; onPair: () => void }) {
  const [pages, setPages] = useState<(SavedPage & { address: string })[]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");
  const made = useRef<string[]>([]);
  const here = useRef(true);
  const look = async () => {
    const found = await savedPages();
    if (!here.current) return;
    made.current.forEach((address) => URL.revokeObjectURL(address));
    const shown = found.map((page) => ({ ...page, address: URL.createObjectURL(page.jpeg) }));
    made.current = shown.map(({ address }) => address);
    setPages(shown);
  };
  useEffect(() => {
    here.current = true;
    look().catch(onTrouble);
    return () => {
      here.current = false;
      made.current.forEach((address) => URL.revokeObjectURL(address));
    };
  }, []);
  if (!pages.length) return said ? <p role="status">{said}</p> : null;
  const waiting = pages.filter((page) => !page.sent);
  const run = async (act: () => Promise<string>) => {
    setBusy(true);
    setSaid("");
    try {
      const news = await act();
      if (here.current) setSaid(news);
    } catch (reason) {
      if (here.current && !/cancel/i.test(String(reason))) onTrouble(reason);
    } finally {
      if (here.current) {
        setBusy(false);
        await look().catch(onTrouble);
      }
    }
  };
  const send = (some: SavedPage[]) => {
    if (!pairedDesk()) return onPair();
    void run(async () => {
      for (const [index, page] of some.entries()) {
        if (some.length > 1) setSaid(`Sending ${index + 1} of ${some.length}…`);
        await sendPage(page);
        await markSent(page.id);
      }
      return "Sent to Scribe.";
    });
  };
  return (
    <section className="way" aria-labelledby="saved-pages">
      <h3 id="saved-pages">Saved pages</h3>
      <div className="saved-pages">
        {pages.map(({ id, at, jpeg, address, sent }) => (
          <button key={id} type="button" disabled={busy} aria-label={`Page saved ${new Date(at).toLocaleString()}${sent ? ", sent" : ""}`} onClick={() => onOpen(jpeg, id)}>
            <img src={address} alt="" />
            {sent && <small>Sent</small>}
          </button>
        ))}
      </div>
      {Capacitor.isNativePlatform() && (
        <div className="actions">
          {waiting.length > 0 ? (
            <button type="button" disabled={busy} onClick={() => send(waiting)}>{busy ? "Working…" : waiting.length === 1 ? "Send 1 to desktop" : `Send ${waiting.length} to desktop`}</button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => send(pages)}>Send again</button>
              <button type="button" disabled={busy} onClick={() => void run(async () => (await Promise.all(pages.map(({ id }) => dropPage(id))), "Deleted from this phone."))}>Delete sent pages</button>
            </>
          )}
          <button type="button" disabled={busy} onClick={() => void run(async () => (await sharePages(pages).catch((reason) => { throw /cancel/i.test(String(reason)) ? reason : new Error("Couldn't open sharing."); }), ""))}>{pages.length === 1 ? "Send as a file" : "Send as files"}</button>
        </div>
      )}
      {said && <p role="status">{said}</p>}
    </section>
  );
}

/** The model is too large to come with the app, so it is fetched the first time. */
function Download({ onReady, onUnable, onLater }: { onReady: () => void; onUnable: (reason: unknown) => void; onLater?: () => void }) {
  const { missing } = usePageReader();
  const [left, setLeft] = useState<number | null>(null);
  const [trouble, setTrouble] = useState("");
  const [busy, setBusy] = useState(false);
  const all = useRef(missing);
  const here = useRef(true);
  useEffect(() => ((here.current = true), () => void (here.current = false)), []);
  const start = () => {
    setBusy(true);
    setTrouble("");
    setLeft(null);
    all.current = Math.max(all.current, missing);
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    downloadModel(setLeft)
      .then(() => here.current && onReady())
      .catch((reason) => {
        // Known to the sheet first, which may have put this away already.
        if (isUnable(reason)) onUnable(new Error("This phone can only save pages."));
        else if (here.current) setTrouble(why(reason));
      })
      .finally(() => (setBusy(false), void lock?.then((held) => held?.release())));
  };
  return (
    <>
      <p>One-time download, {gigabytes(missing)}</p>
      {busy && <progress aria-label="Download" max={all.current} value={left === null ? undefined : left < 0 ? undefined : all.current - left} />}
      <div className="actions">
        {busy ? <button type="button" onClick={stopReader}>Stop</button> : (
          <>
            {onLater && <button type="button" onClick={onLater}>Only save pages</button>}
            <button type="button" className="primary" onClick={start}>Download</button>
          </>
        )}
      </div>
      {busy && <p className="hint" role="status">{left === null ? "Checking this phone…" : left < 0 ? "Checking the download…" : `${gigabytes(left)} left. Keep the app open.`}</p>}
      {trouble && <p role="alert">{trouble}</p>}
    </>
  );
}

/** The page over its words. The reader can write something believable that isn't there, so both are always shown. */
function Check({ page, text, lines, onLines, names, onText, children }: { page: string; text: Read; lines: Lines; onLines: (lines: Lines) => void; names: string[]; onText: (text: Read) => void; children: React.ReactNode }) {
  const [near, setNear] = useState(false);
  const fixes = nameFixes(text[lines], names);
  return (
    <>
      <div className={near ? "page-photo near" : "page-photo"}>
        <button type="button" aria-label={near ? "See the whole width" : "See it larger"} onClick={() => setNear(!near)}>
          <img src={page} alt="The page" />
        </button>
      </div>
      {fixes.length > 0 && (
        <div className="fixes" role="group" aria-label="Names from your book">
          {fixes.map((fix) => (
            <button key={fix.from} type="button" onClick={() => onText({ written: applyFix(text.written, fix), joined: applyFix(text.joined, fix), outline: applyFix(text.outline, fix) })}>{fix.from} → {fix.to}</button>
          ))}
        </div>
      )}
      <div className="choice three" role="group" aria-label="Lines">
        {WAYS.map(([way, name]) => <button key={way} type="button" aria-pressed={lines === way} onClick={() => onLines(way)}>{name}</button>)}
      </div>
      <textarea className="page-words" aria-label="Words" value={text[lines]} onChange={(event) => onText({ ...text, [lines]: event.target.value })} />
      <div className="actions">{children}</div>
    </>
  );
}
