import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "../App";
import { PictureButton } from "../PictureSheet";
import { toBase64 } from "../voice/wav";
import { downloadModel, gigabytes, readPage, stopReader, usePageReader, wasStopped } from "./reader";
import { flatSize, flatten, sound, turned, wholeOf, type Corners, type Spot } from "./shape";
import { applyFix, nameFixes, tidy } from "./tidy";

/** The photo is kept larger than the reader needs, so a page that fills only part of it stays sharp. */
const PHOTO = 2800;
const PAGE = 1600;

type Step =
  | { at: "photo" }
  | { at: "crop"; photo: HTMLCanvasElement; corners: Corners; reading: boolean }
  | { at: "check"; photo: HTMLCanvasElement; corners: Corners; page: string; text: string };

const why = (reason: unknown) => (wasStopped(reason) ? "" : reason instanceof Error ? reason.message : "Something went wrong. Try again.");

function sheetOf(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = Object.assign(document.createElement("canvas"), { width, height });
  return [canvas, canvas.getContext("2d", { willReadFrequently: true })!];
}

async function open(file: File): Promise<HTMLCanvasElement> {
  const found = await createImageBitmap(file).catch(() => {
    throw new Error("Couldn't open that picture. Try another.");
  });
  const shrink = Math.min(1, PHOTO / Math.max(found.width, found.height));
  const [canvas, pen] = sheetOf(Math.max(1, Math.round(found.width * shrink)), Math.max(1, Math.round(found.height * shrink)));
  pen.drawImage(found, 0, 0, canvas.width, canvas.height);
  found.close();
  return canvas;
}

function turn(photo: HTMLCanvasElement): HTMLCanvasElement {
  const [canvas, pen] = sheetOf(photo.height, photo.width);
  pen.translate(photo.height, 0);
  pen.rotate(Math.PI / 2);
  pen.drawImage(photo, 0, 0);
  return canvas;
}

async function cut(photo: HTMLCanvasElement, corners: Corners): Promise<Blob> {
  const size = flatSize(corners, PAGE);
  const flat = flatten(photo.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, photo.width, photo.height), corners, size);
  const [canvas, pen] = sheetOf(size.width, size.height);
  const paper = pen.createImageData(size.width, size.height);
  paper.data.set(flat.data);
  pen.putImageData(paper, 0, 0);
  const jpeg = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!jpeg) throw new Error("Couldn't cut out that page. Try again.");
  return jpeg;
}

/** Turns a photo of a handwritten page into words. `names` are those in the book, for the ones it misreads. */
export function PageSheet({ names, onInsert, onClose }: { names: string[]; onInsert: (text: string) => void; onClose: () => void }) {
  const { ready } = usePageReader();
  const [step, setStep] = useState<Step>({ at: "photo" });
  const [trouble, setTrouble] = useState("");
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

  const pick = (file: File | undefined) => {
    if (!file) return;
    setTrouble("");
    open(file).then(
      (photo) => here.current && setStep({ at: "crop", photo, corners: wholeOf(photo.width, photo.height), reading: false }),
      (reason) => here.current && setTrouble(why(reason)),
    );
  };
  const read = async (photo: HTMLCanvasElement, corners: Corners) => {
    setTrouble("");
    setStep({ at: "crop", photo, corners, reading: true });
    try {
      const jpeg = await cut(photo, corners);
      const text = tidy(await readPage(await toBase64(jpeg)));
      if (!here.current) return;
      if (!text) throw new Error("No words found on that page.");
      setStep({ at: "check", photo, corners, page: URL.createObjectURL(jpeg), text });
    } catch (reason) {
      if (!here.current) return;
      setTrouble(why(reason));
      setStep({ at: "crop", photo, corners, reading: false });
    }
  };

  return (
    <Sheet title={step.at === "check" ? "Check the words" : "Transcribe a page"} onClose={onClose}>
      {!ready ? (
        <Download />
      ) : step.at === "photo" ? (
        <div className="actions">
          <PictureButton label="Take a picture" icon="camera" capture onPick={pick} />
          <PictureButton label="Choose a picture" icon="picture" onPick={pick} />
        </div>
      ) : step.at === "crop" ? (
        <>
          <Crop photo={step.photo} corners={step.corners} still={step.reading} onMove={(corners) => setStep({ ...step, corners })} />
          <div className="actions">
            {step.reading ? (
              <button type="button" onClick={stopReader}>Stop</button>
            ) : (
              <>
                <button type="button" onClick={() => setStep({ at: "photo" })}>Another picture</button>
                <button type="button" onClick={() => setStep({ ...step, photo: turn(step.photo), corners: turned(step.corners, step.photo.height) })}>Rotate</button>
                <button type="button" className="primary" onClick={() => void read(step.photo, step.corners)}>Read</button>
              </>
            )}
          </div>
          <p className="hint" role="status">{step.reading ? "Reading…" : "Drag the corners to the edges of the page."}</p>
        </>
      ) : (
        <Check page={step.page} text={step.text} names={names} onText={(text) => setStep({ ...step, text })}>
          <button type="button" onClick={() => setStep({ at: "crop", photo: step.photo, corners: step.corners, reading: false })}>Back</button>
          <button type="button" className="primary" disabled={!step.text.trim()} onClick={() => onInsert(step.text.trim())}>Insert</button>
        </Check>
      )}
      {trouble && <p role="alert">{trouble}</p>}
    </Sheet>
  );
}

/** The model is too large to come with the app, so it is fetched when it is first wanted. */
function Download() {
  const { missing } = usePageReader();
  const [left, setLeft] = useState<number | null>(null);
  const [trouble, setTrouble] = useState("");
  const [busy, setBusy] = useState(false);
  const all = useRef(missing);
  const start = () => {
    setBusy(true);
    setTrouble("");
    setLeft(null);
    all.current = Math.max(all.current, missing);
    const lock = navigator.wakeLock?.request("screen").catch(() => null);
    downloadModel(setLeft)
      .catch((reason) => setTrouble(why(reason)))
      .finally(() => (setBusy(false), void lock?.then((held) => held?.release())));
  };
  return (
    <>
      <p>Pages are read on this phone, with a one-time {gigabytes(missing)} download.</p>
      {busy && <progress aria-label="Download" max={all.current} value={left === null ? undefined : left < 0 ? undefined : all.current - left} />}
      <div className="actions">
        {busy ? <button type="button" onClick={stopReader}>Stop</button> : <button type="button" className="primary" onClick={start}>Download</button>}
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
