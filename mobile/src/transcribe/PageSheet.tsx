import { Capacitor } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "../App";
import { PictureButton } from "../PictureSheet";
import { toBase64 } from "../voice/wav";
import { detailsOf, downloadModel, gigabytes, isUnable, readPage, stopReader, usePageReader, wasStopped } from "./reader";
import { dropPage, keepPage, savedPages, sharePages, type SavedPage } from "./saved";
import { findPage, LOOK } from "./find";
import { flatSize, flatten, sound, turned, wholeOf, type Corners, type Spot } from "./shape";
import { applyFix, nameFixes, tidy } from "./tidy";

/** The photo is kept larger than the reader needs, so a page that fills only part of it stays sharp. */
const PHOTO = 2800;
const PAGE = 1600;

/** Saved for the desktop, which may have a sharper reader than the phone's. */
const KEPT = 2400;

type Cropping = { photo: HTMLCanvasElement; corners: Corners; /** The corners were found, not just those of the photo. */ found?: boolean; /** The saved page it came from. */ from?: string };
type Step =
  | { at: "photo" }
  | ({ at: "crop"; busy: "" | "Reading…" | "Saving…" } & Cropping)
  | ({ at: "model" } & Cropping)
  | ({ at: "check"; page: string; text: string } & Cropping);

const why = (reason: unknown) => (wasStopped(reason) ? "" : reason instanceof Error ? reason.message : "Something went wrong. Try again.");

function sheetOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
}

async function open(file: Blob): Promise<HTMLCanvasElement> {
  const found = await createImageBitmap(file).catch(() => {
    throw new Error("Couldn't open that picture. Try another.");
  });
  const shrink = Math.min(1, PHOTO / Math.max(found.width, found.height));
  const [canvas, pen] = sheetOf(Math.max(1, Math.round(found.width * shrink)), Math.max(1, Math.round(found.height * shrink)));
  pen.drawImage(found, 0, 0, canvas.width, canvas.height);
  found.close();
  return canvas;
}

/** Puts the corners on the page, if it can be made out. */
function snap(photo: HTMLCanvasElement): Pick<Cropping, "corners" | "found"> {
  const shrink = Math.min(1, LOOK / Math.max(photo.width, photo.height));
  const [canvas, pen] = sheetOf(Math.max(3, Math.round(photo.width * shrink)), Math.max(3, Math.round(photo.height * shrink)));
  pen.imageSmoothingQuality = "high";
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height);
  const page = findPage(pen.getImageData(0, 0, canvas.width, canvas.height));
  if (!page) return { corners: wholeOf(photo.width, photo.height) };
  return { corners: page.map(({ x, y }) => ({ x: (x * photo.width) / canvas.width, y: (y * photo.height) / canvas.height })) as Corners, found: true };
}

function turn(photo: HTMLCanvasElement): HTMLCanvasElement {
  const [canvas, pen] = sheetOf(photo.height, photo.width);
  pen.translate(photo.height, 0);
  pen.rotate(Math.PI / 2);
  pen.drawImage(photo, 0, 0);
  return canvas;
}

async function jpegOf(canvas: HTMLCanvasElement): Promise<Blob> {
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!jpeg) throw new Error("Couldn't keep that page. Try again.");
  return jpeg;
}

async function cut({ photo, corners }: Cropping, longest: number): Promise<Blob> {
  const size = flatSize(corners, longest);
  const flat = flatten(photo.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, photo.width, photo.height), corners, size);
  const [canvas, pen] = sheetOf(size.width, size.height);
  const paper = pen.createImageData(size.width, size.height);
  paper.data.set(flat.data);
  pen.putImageData(paper, 0, 0);
  return jpegOf(canvas);
}

/**
 * Handwritten pages. Any phone can photograph them and save them for the
 * desktop. One with the right chip can also turn a page into words itself.
 * `names` are those in the book, for the ones it misreads.
 */
export function PageSheet({ names, project, onInsert, onClose }: { names: string[]; project: string; onInsert: (text: string) => void; onClose: () => void }) {
  const { able, ready } = usePageReader();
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
    open(file).then((photo) => here.current && go({ at: "crop", photo, ...(from ? { corners: wholeOf(photo.width, photo.height) } : snap(photo)), from, busy: "" }), fail);
  };
  const read = async ({ photo, corners, found, from }: Cropping) => {
    const page = { photo, corners, found, from };
    go({ at: "crop", ...page, busy: "Reading…" });
    try {
      const jpeg = await cut(page, PAGE);
      const text = tidy(await readPage(await toBase64(jpeg)));
      if (!here.current) return;
      if (!text) throw new Error("No words found on that page.");
      setStep({ at: "check", ...page, page: URL.createObjectURL(jpeg), text });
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
    <Sheet title={step.at === "check" ? "Check the words" : "Handwritten pages"} onClose={onClose}>
      {step.at === "photo" && able && !ready && !later ? (
        <Download onReady={() => setTrouble(null)} onUnable={fail} onLater={() => setLater(true)} />
      ) : step.at === "photo" ? (
        <>
          <div className="actions">
            <PictureButton label="Take a picture" icon="camera" capture onPick={(file) => pick(file)} />
            <PictureButton label="Choose a picture" icon="picture" onPick={(file) => pick(file)} />
          </div>
          <SavedPages onOpen={pick} onTrouble={fail} />
        </>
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
          <p className="hint" role="status">{step.busy || (step.found ? "Drag a corner if it's off." : "Drag the corners to the edges of the page.")}</p>
        </>
      ) : (
        <Check page={step.page} text={step.text} names={names} onText={(text) => setStep({ ...step, text })}>
          <button type="button" onClick={() => go({ ...step, at: "crop", busy: "" })}>Back</button>
          <button type="button" className="primary" disabled={!step.text.trim()} onClick={() => onInsert(step.text.trim())}>Insert</button>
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

/** Pages waiting to go to the desktop. */
function SavedPages({ onOpen, onTrouble }: { onOpen: (page: Blob, id: string) => void; onTrouble: (reason: unknown) => void }) {
  const [pages, setPages] = useState<(SavedPage & { address: string })[]>([]);
  useEffect(() => {
    let made: string[] = [];
    let gone = false;
    const drop = () => made.forEach((address) => URL.revokeObjectURL(address));
    savedPages().then((found) => {
      if (gone) return;
      const shown = found.map((page) => ({ ...page, address: URL.createObjectURL(page.jpeg) }));
      made = shown.map(({ address }) => address);
      setPages(shown);
    }, onTrouble);
    return () => ((gone = true), drop());
  }, []);
  if (!pages.length) return null;
  return (
    <section className="way" aria-labelledby="saved-pages">
      <h3 id="saved-pages">Saved pages</h3>
      <div className="saved-pages">
        {pages.map(({ id, at, jpeg, address }) => (
          <button key={id} type="button" aria-label={`Page saved ${new Date(at).toLocaleString()}`} onClick={() => onOpen(jpeg, id)}>
            <img src={address} alt="" />
          </button>
        ))}
      </div>
      {Capacitor.isNativePlatform() && (
        <div className="actions">
          <button type="button" onClick={() => void sharePages(pages).catch((reason) => !/cancel/i.test(String(reason)) && onTrouble(new Error("Couldn't open sharing.")))}>{pages.length === 1 ? "Send as a file" : "Send as files"}</button>
        </div>
      )}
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
        if (isUnable(reason)) onUnable(new Error("This phone can't read pages, but it can save them for the desktop."));
        else if (here.current) setTrouble(why(reason));
      })
      .finally(() => (setBusy(false), void lock?.then((held) => held?.release())));
  };
  return (
    <>
      <p>Pages are read on this phone, with a one-time {gigabytes(missing)} download.</p>
      {busy && <progress aria-label="Download" max={all.current} value={left === null ? undefined : left < 0 ? undefined : all.current - left} />}
      <div className="actions">
        {busy ? <button type="button" onClick={stopReader}>Stop</button> : (
          <>
            {onLater && <button type="button" onClick={onLater}>Only save pages</button>}
            <button type="button" className="primary" onClick={start}>Download</button>
          </>
        )}
      </div>
      {busy && <p className="hint" role="status">{left === null ? "Checking this phone…" : left < 0 ? "Checking the download…" : `${gigabytes(left)} left. Keep Apprentice open.`}</p>}
      {trouble && <p role="alert">{trouble}</p>}
    </>
  );
}

const CORNERS = ["Top left", "Top right", "Bottom right", "Bottom left"];
const STEPS: Record<string, Spot> = { ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 }, ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 } };

function Crop({ photo, corners, still, onMove }: { photo: HTMLCanvasElement; corners: Corners; still: boolean; onMove: (corners: Corners) => void }) {
  const frame = useRef<HTMLDivElement>(null);
  const { width, height } = photo;
  const show = useCallback((canvas: HTMLCanvasElement | null) => {
    if (canvas) canvas.getContext("2d")!.drawImage(photo, 0, 0, canvas.width, canvas.height);
  }, [photo]);
  const move = (index: number, { x, y }: Spot) => {
    const next = corners.with(index, { x: Math.min(Math.max(x, 0), width), y: Math.min(Math.max(y, 0), height) }) as Corners;
    if (sound(next)) onMove(next);
  };
  const shrink = Math.min(1, 1200 / Math.max(width, height));
  return (
    <div className="crop" style={{ "--shape": width / height } as React.CSSProperties}>
      <div ref={frame} className="photo">
        <canvas key={`${width} ${height}`} ref={show} width={Math.round(width * shrink)} height={Math.round(height * shrink)} />
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={`M0 0H${width}V${height}H0zM${corners.map(({ x, y }) => `${x} ${y}`).join("L")}z`} />
          <polygon points={corners.map(({ x, y }) => `${x},${y}`).join(" ")} />
        </svg>
        {!still && corners.map((corner, index) => (
          <button
            key={CORNERS[index]}
            type="button"
            aria-label={`${CORNERS[index]} corner`}
            style={{ left: `${(corner.x / width) * 100}%`, top: `${(corner.y / height) * 100}%` }}
            onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
            onPointerMove={(event) => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const box = frame.current!.getBoundingClientRect();
              move(index, { x: ((event.clientX - box.left) / box.width) * width, y: ((event.clientY - box.top) / box.height) * height });
            }}
            onKeyDown={(event) => {
              const by = STEPS[event.key];
              if (!by) return;
              event.preventDefault();
              move(index, { x: corner.x + (by.x * width) / 100, y: corner.y + (by.y * height) / 100 });
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** The page over its words. The reader can write something believable that isn't there, so both are always shown. */
function Check({ page, text, names, onText, children }: { page: string; text: string; names: string[]; onText: (text: string) => void; children: React.ReactNode }) {
  const [near, setNear] = useState(false);
  const fixes = nameFixes(text, names);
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
            <button key={fix.from} type="button" onClick={() => onText(applyFix(text, fix))}>{fix.from} → {fix.to}</button>
          ))}
        </div>
      )}
      <textarea className="page-words" aria-label="Words" value={text} onChange={(event) => onText(event.target.value)} />
      <div className="actions">{children}</div>
    </>
  );
}
