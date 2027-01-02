import { t, tn, tx } from "../../../src/i18n";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "../App";
import { Icon } from "../Icon";
import { PictureButton } from "../PictureSheet";
import { toBase64 } from "../voice/wav";
import { detailsOf, downloadModel, gigabytes, isUnable, readPage, stopReader, usePageReader, wasStopped } from "./reader";
import { sessionsOf } from "./sessions";
import { dropPage, keepPage, markSent, savedPages, sharePages, type SavedPage } from "./saved";
import { pairedDesk, sendPage } from "../desk";
import { Pair } from "../Pair";
import { Crop } from "../../../src/scribe/Crop";
import { everyWay, WAYS, type Lines, type Read } from "../../../src/scribe/lines";
import { cut, jpegOf, KEPT, openPhoto, rowsOf, snap, turn, type Found } from "../../../src/scribe/photo";
import { stackName } from "../../../src/scribe/stacks";
import { turned, wholeOf } from "../../../src/scribe/shape";
import { applyFix, nameFixes, tidy } from "../../../src/scribe/tidy";
import { setSettings, useSettings } from "../settings";

/** As large as the reader on the phone can use. */
const PAGE = 1600;

type Cropping = Found & { photo: HTMLCanvasElement; /** The missive it came from. */ from?: string; /** The project it goes with. */ project: string };
type Step =
  | { at: "photo" }
  | { at: "pair" }
  | ({ at: "crop"; busy: string } & Cropping)
  | ({ at: "model" } & Cropping)
  | ({ at: "check"; page: string; text: Read } & Cropping);

const why = (reason: unknown) => (wasStopped(reason) ? "" : reason instanceof Error ? reason.message : t("Something went wrong. Try again."));

/**
 * Two things done with a handwritten page. Missives are photos kept on the
 * phone, in stacks, to send to the desktop; any phone can. One with the right
 * chip can also turn a page into words itself: for the page being written, or
 * as a loose page.
 * `names` are those in the book, for the ones it misreads.
 */
export function PageSheet({ stack, outline, names, project, books, onInsert, onLoose, onPhoto, onClose }: { /** Opens the missives, not a page to read. */ stack: boolean; /** For the Outline tab. */ outline: boolean; names: string[]; project: string; /** Every project's name, by its id. */ books: Map<string, string>; /** Missing where there is nowhere to put words. */ onInsert?: (text: string) => void; /** Words to keep as a loose page. */ onLoose: (text: string, lines: Lines) => void; /** The photo on its way into Missives, after this has closed. */ onPhoto: (kept: Promise<void>) => void; onClose: () => void }) {
  const { able, ready } = usePageReader();
  const { lines: usual } = useSettings();
  const [lines, setLines] = useState<Lines>(outline ? "outline" : usual);
  const [asked, setLoose] = useState(stack);
  const loose = asked || !able;
  /** Whether a photo that has been read is kept as a missive too. */
  const [keep, setKeep] = useState(true);
  const [step, setStep] = useState<Step>({ at: "photo" });
  const [trouble, setTrouble] = useState<{ said: string; details?: string } | null>(null);
  /** Chosen together, and cut out one after another. */
  const waiting = useRef<Blob[]>([]);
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

  const pick = (file: Blob | undefined, from?: SavedPage) => {
    if (!file) return go({ at: "photo" });
    setTrouble(null);
    openPhoto(file).then((photo) => here.current && go({ at: "crop", photo, ...(from ? { corners: wholeOf(photo.width, photo.height) } : snap(photo)), from: from?.id, project: from ? from.project : project, busy: "" }), fail);
  };
  const read = async ({ photo, corners, found, from, project }: Cropping) => {
    const page = { photo, corners, found, from, project };
    go({ at: "crop", ...page, busy: t("Reading…") });
    try {
      const jpeg = await cut(page, PAGE);
      const text = tidy(await readPage(await toBase64(jpeg)));
      if (!here.current) return;
      if (!text) throw new Error(t("No words found in that missive."));
      setStep({ at: "check", ...page, page: URL.createObjectURL(jpeg), text: everyWay(text, await rowsOf(jpeg).catch(() => [])) });
    } catch (reason) {
      if (!here.current) return;
      setStep({ at: "crop", ...page, busy: "" });
      fail(reason);
    }
  };
  const save = async ({ photo, corners, found, from, project }: Cropping) => {
    const page = { photo, corners, found, from, project };
    go({ at: "crop", ...page, busy: t("Saving…") });
    try {
      const jpeg = await cut(page, KEPT);
      await turning.current;
      await keepPage(jpeg, project, from);
      if (!here.current) return;
      setLoose(true);
      pick(waiting.current.shift());
    } catch (reason) {
      if (!here.current) return;
      setStep({ at: "crop", ...page, busy: "" });
      fail(reason);
    }
  };

  /** Words on their way out of here, which closes this. The photo follows once they are safe: it takes a lot of the phone's memory. */
  const finish = (page: Extract<Step, { at: "check" }>, use: (text: string) => void) => {
    use(page.text[lines].trim());
    if (keep && !page.from) onPhoto(new Promise((done) => setTimeout(done, 300)).then(async () => keepPage(await cut(page, KEPT), page.project)));
  };

  /** A saved page stays the way it was turned. One turn after another, so the last is the one kept. */
  const turning = useRef<Promise<unknown>>(Promise.resolve());
  const rotate = (page: Extract<Step, { at: "crop" }>) => {
    const photo = turn(page.photo);
    go({ ...page, photo, corners: turned(page.corners, page.photo.height) });
    if (page.from) turning.current = turning.current.then(async () => keepPage(await jpegOf(photo), page.project, page.from)).catch(fail);
  };

  return (
    <Sheet title={step.at === "check" ? t("Check the Words") : step.at === "pair" ? t("Pair with Your Desktop") : loose ? t("Missives") : t("Read a Missive")} onClose={step.at === "pair" ? () => go({ at: "photo" }) : onClose}>
      {step.at === "photo" && !loose && !ready ? (
        <Download onReady={() => setTrouble(null)} onUnable={fail} onLater={() => setLoose(true)} />
      ) : step.at === "photo" ? (
        <>
          <div className="actions">
            <PictureButton label={t("Take a Picture")} icon="camera" capture onPick={(file) => file && pick(file)} />
            <PictureButton label={loose ? t("Choose Pictures") : t("Choose a Picture")} icon="picture" many={loose} onPick={(file, all) => file && ((waiting.current = all.slice(1)), pick(file))} />
          </div>
          {loose ? <SavedPages books={books} onOpen={(page) => pick(page.jpeg, page)} onTrouble={fail} onPair={() => go({ at: "pair" })} /> : <button type="button" className="to-settings" onClick={() => setLoose(true)}><Icon name="pages" />{" "}{t("Missives")}</button>}
        </>
      ) : step.at === "pair" ? (
        <Pair onPaired={() => go({ at: "photo" })} />
      ) : step.at === "model" ? (
        <Download onReady={() => void read(step)} onUnable={(reason) => (setStep({ ...step, at: "crop", busy: "" }), fail(reason))} />
      ) : step.at === "crop" ? (
        <>
          <Crop photo={step.photo} corners={step.corners} still={!!step.busy} onMove={(corners) => setStep({ ...step, corners })} />
          {loose && books.size > 0 && (
            <label className="setting">
              {t("Goes With")}
              <select value={books.has(step.project) ? step.project : ""} disabled={!!step.busy} onChange={(event) => setStep({ ...step, project: event.target.value })}>
                <option value="">{t("No Project")}</option>
                {[...books].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
          )}
          <div className="actions">
            {step.busy ? (
              step.busy === t("Reading…") && <button type="button" onClick={stopReader}>{t("Stop")}</button>
            ) : (
              <>
                <button type="button" onClick={() => ((waiting.current = []), void turning.current.then(() => go({ at: "photo" })))}>{t("Back")}</button>
                <button type="button" onClick={() => rotate(step)}>{t("Rotate")}</button>
                {step.from && <DeletePage key={step.from} onDelete={() => void turning.current.then(() => dropPage(step.from!)).then(() => go({ at: "photo" }), fail)} />}
                <button type="button" className={loose ? "primary" : ""} onClick={() => void save(step)}>{step.from ? t("Save") : t("Add to Missives")}</button>
                {able && (!loose || step.from) && <button type="button" className={loose ? "" : "primary"} onClick={() => (ready ? void read(step) : go({ ...step, at: "model" }))}>{t("Read")}</button>}
              </>
            )}
          </div>
          {(step.busy || !step.found) && <p className="hint" role="status">{step.busy || t("Drag the corners to the page.")}</p>}
        </>
      ) : (
        <Check page={step.page} text={step.text} lines={lines} onLines={(next) => {
            setLines(next);
            // The Outline tab always starts with an outline.
            if (!outline) setSettings({ lines: next });
          }} names={names} onText={(text) => setStep({ ...step, text })} extra={!step.from && (
            <label className="switch">
              {t("Keep the Photo in Missives")}
              <input type="checkbox" role="switch" checked={keep} onChange={(event) => setKeep(event.target.checked)} />
            </label>
          )}>
          <button type="button" onClick={() => go({ ...step, at: "crop", busy: "" })}>{t("Back")}</button>
          {onInsert && <button type="button" disabled={!step.text[lines].trim()} onClick={() => finish(step, onInsert)}>{t("Insert Here")}</button>}
          <button type="button" className="primary" disabled={!step.text[lines].trim()} onClick={() => finish(step, (text) => onLoose(text, lines))}>{t("Save as Loose Page")}</button>
        </Check>
      )}
      {trouble && (
        <p role="alert">
          {trouble.said}
          {trouble.details && <> <button type="button" className="link" onClick={() => void navigator.clipboard.writeText(trouble.details!)}>{t("Copy Details")}</button></>}
        </p>
      )}
    </Sheet>
  );
}

/** Nothing brings a page back, so it takes a second tap. */
function DeletePage({ onDelete }: { onDelete: () => void }) {
  const [sure, setSure] = useState(false);
  return <button type="button" onClick={() => (sure ? onDelete() : setSure(true))}>{sure ? t("Tap to Delete") : t("Delete")}</button>;
}

/** The missives kept on the phone, in their stacks, to send to the desktop. */
function SavedPages({ books, onOpen, onTrouble, onPair }: { books: Map<string, string>; onOpen: (page: SavedPage) => void; onTrouble: (reason: unknown) => void; onPair: () => void }) {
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
  const stacks = sessionsOf(pages).map(({ project, at, pages: some }) => ({ name: stackName(at, books.get(project)), pages: some }));
  const nameOf = (page: SavedPage) => stacks.find((stack) => stack.pages.some(({ id }) => id === page.id))?.name ?? "";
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
        if (some.length > 1) setSaid(t("Sending {index} of {some}…", { index: index + 1, some: some.length }));
        await sendPage(page, nameOf(page));
        await markSent(page.id);
      }
      return t("Sent. They're in Scribe on the desktop.");
    });
  };
  return (
    <section className="way" aria-label={t("Missives")}>
      {stacks.map(({ name, pages: some }) => (
        <div key={some[0].id}>
          <h3>{name}</h3>
          <div className="saved-pages">
            {some.map((page) => (
              <button key={page.id} type="button" disabled={busy} aria-label={(page.sent ? t("Missive from {x}, Sent", { x: new Date(page.at).toLocaleString() }) : t("Missive from {x}", { x: new Date(page.at).toLocaleString() }))} onClick={() => onOpen(page)}>
                <img src={page.address} alt="" />
                {page.sent && <small>{t("Sent")}</small>}
              </button>
            ))}
          </div>
        </div>
      ))}
      {Capacitor.isNativePlatform() && (
        <div className="actions">
          {waiting.length > 0 ? (
            <button type="button" className="primary" disabled={busy} onClick={() => send(waiting)}>{busy ? t("Working…") : tn(waiting.length, "Send 1 to Desktop", "Send {waiting} to Desktop", { waiting: waiting.length })}</button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => send(pages)}>{t("Send Again")}</button>
              <button type="button" disabled={busy} onClick={() => void run(async () => (await Promise.all(pages.map(({ id }) => dropPage(id))), t("Deleted from this phone.")))}>{t("Delete Sent Missives")}</button>
            </>
          )}
          <button type="button" disabled={busy} onClick={() => void run(async () => (await sharePages(pages).catch((reason) => { throw /cancel/i.test(String(reason)) ? reason : new Error(t("Couldn't open sharing.")); }), ""))}>{pages.length === 1 ? t("Send as a File") : t("Send as Files")}</button>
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
        if (isUnable(reason)) onUnable(new Error(t("This phone can only save missives.")));
        else if (here.current) setTrouble(why(reason));
      })
      .finally(() => (setBusy(false), void lock?.then((held) => held?.release())));
  };
  return (
    <>
      <p>{tx("One-time download, {gigabytes}", { gigabytes: gigabytes(missing) })}</p>
      {busy && <progress aria-label={t("Download")} max={all.current} value={left === null ? undefined : left < 0 ? undefined : all.current - left} />}
      <div className="actions">
        {busy ? <button type="button" onClick={stopReader}>{t("Stop")}</button> : (
          <>
            {onLater && <button type="button" onClick={onLater}>{t("Only Save Missives")}</button>}
            <button type="button" className="primary" onClick={start}>{t("Download")}</button>
          </>
        )}
      </div>
      {busy && <p className="hint" role="status">{left === null ? t("Checking this phone…") : left < 0 ? t("Checking the download…") : t("{gigabytes} left. Keep the app open.", { gigabytes: gigabytes(left) })}</p>}
      {trouble && <p role="alert">{trouble}</p>}
    </>
  );
}

/** The page over its words. The reader can write something believable that isn't there, so both are always shown. */
function Check({ page, text, lines, onLines, names, onText, extra, children }: { page: string; text: Read; lines: Lines; onLines: (lines: Lines) => void; names: string[]; onText: (text: Read) => void; extra: React.ReactNode; children: React.ReactNode }) {
  const [near, setNear] = useState(false);
  const fixes = nameFixes(text[lines], names);
  return (
    <>
      <div className={near ? "page-photo near" : "page-photo"}>
        <button type="button" aria-label={near ? t("See the Whole Width") : t("See It Larger")} onClick={() => setNear(!near)}>
          <img src={page} alt={t("The missive")} />
        </button>
      </div>
      {fixes.length > 0 && (
        <div className="fixes" role="group" aria-label={t("Names from Your Book")}>
          {fixes.map((fix) => (
            <button key={fix.from} type="button" onClick={() => onText({ written: applyFix(text.written, fix), joined: applyFix(text.joined, fix), outline: applyFix(text.outline, fix) })}>{fix.from} → {fix.to}</button>
          ))}
        </div>
      )}
      <div className="choice three" role="group" aria-label={t("Lines")}>
        {WAYS.map(([way, name]) => <button key={way} type="button" aria-pressed={lines === way} onClick={() => onLines(way)}>{name}</button>)}
      </div>
      <textarea className="page-words" aria-label={t("Words")} value={text[lines]} onChange={(event) => onText({ ...text, [lines]: event.target.value })} />
      {extra}
      <div className="actions">{children}</div>
    </>
  );
}
