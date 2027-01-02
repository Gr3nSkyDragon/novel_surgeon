import { t, tx } from "../i18n";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import {
  COVER_FILE,
  COVER_RATIO,
  COVER_SETTINGS_FILE,
  COVER_SOURCE_PREFIX,
  DEFAULT_CROP,
  KINDLE,
  coverAdvice,
  cropRect,
  settleCrop,
  type CoverCrop,
  type CoverSettings,
} from "../model/cover";
import { coverChanged, decodePicture, extensionFor, loadSavedCover, mimeFor, type Picture } from "../state/coverPicture";
import { listSpareCovers, spareCoverTitle, spareCoverUrl, type SpareCover } from "../storage/library";
import type { ProjectStore } from "../storage/store";
import { CloseIcon, ImageIcon } from "./Icons";

type CoverStore = Pick<ProjectStore, "readBytes" | "writeBytes" | "remove">;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** Draw the cover at Kindle's ideal size and return it as JPEG bytes. */
async function renderCover(picture: Picture, crop: CoverCrop): Promise<Uint8Array> {
  const image = new Image();
  image.src = picture.url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = KINDLE.width;
  canvas.height = KINDLE.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error(t("Couldn’t draw the cover."));
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const rect = cropRect(picture.width, picture.height, crop);
  context.drawImage(image, rect.x, rect.y, rect.w, rect.h, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error(t("Couldn’t save the cover."));
  return new Uint8Array(await blob.arrayBuffer());
}

export async function removeCover(store: CoverStore): Promise<void> {
  const raw = await store.readBytes(COVER_SETTINGS_FILE).catch(() => null);
  if (raw) {
    try {
      await store.remove((JSON.parse(decoder.decode(raw)) as CoverSettings).source);
    } catch {
      // A missing original is fine.
    }
  }
  await Promise.all([store.remove(COVER_FILE), store.remove(COVER_SETTINGS_FILE)].map((step) => step.catch(() => undefined)));
  coverChanged();
}

/** Saves a picture as the book's cover, cropped, with the original beside it. */
async function saveCover(store: CoverStore, picture: Picture, crop: CoverCrop, about: Pick<CoverSettings, "hideShelfTitle" | "spare">): Promise<void> {
  const cover = await renderCover(picture, crop);
  let settings: CoverSettings = { source: `${COVER_SOURCE_PREFIX}.${extensionFor(picture.mime)}`, crop, ...about };
  if (picture.fresh) {
    await removeCover(store);
    await store.writeBytes(settings.source, picture.bytes);
  } else {
    const raw = await store.readBytes(COVER_SETTINGS_FILE);
    if (raw) settings = { ...(JSON.parse(decoder.decode(raw)) as CoverSettings), crop, hideShelfTitle: about.hideShelfTitle };
  }
  await store.writeBytes(COVER_FILE, cover);
  await store.writeBytes(COVER_SETTINGS_FILE, encoder.encode(JSON.stringify(settings)));
  coverChanged();
}

async function spareCoverPicture(cover: SpareCover): Promise<Picture> {
  const answer = await fetch(spareCoverUrl(cover));
  if (!answer.ok) throw new Error(t("That cover is gone."));
  return decodePicture(new Uint8Array(await answer.arrayBuffer()), mimeFor(cover.name), true);
}

/** Puts a spare cover on a book as it is, cut to shape around the middle. */
export async function wearSpareCover(store: CoverStore, cover: SpareCover): Promise<void> {
  const picture = await spareCoverPicture(cover);
  try {
    await saveCover(store, picture, DEFAULT_CROP, { spare: cover.name });
  } finally {
    URL.revokeObjectURL(picture.url);
  }
}

/** Turn the overlaid shelf title on or off without reopening the cover editor. */
export async function setCoverHideShelfTitle(store: CoverStore, hideShelfTitle: boolean): Promise<void> {
  const raw = await store.readBytes(COVER_SETTINGS_FILE).catch(() => null);
  if (!raw) return;
  const settings = JSON.parse(decoder.decode(raw)) as CoverSettings;
  await store.writeBytes(
    COVER_SETTINGS_FILE,
    encoder.encode(JSON.stringify({ ...settings, hideShelfTitle: hideShelfTitle || undefined } satisfies CoverSettings)),
  );
}

/**
 * Pick a cover picture and crop it to Kindle's shape. Pictures of another
 * shape can be cropped (drag and zoom) or stretched, with a warning about
 * what each does to the picture.
 */
export function CoverEditor({ title, store, onClose, onSaved }: { title: string; store: CoverStore; onClose: () => void; onSaved: () => void }) {
  const [picture, setPicture] = useState<Picture | null>(null);
  const [crop, setCrop] = useState<CoverCrop>(DEFAULT_CROP);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [hideShelfTitle, setHideShelfTitle] = useState(false);
  /** The covers no book wears, and the one picked. */
  const [spares, setSpares] = useState<SpareCover[]>([]);
  const [spare, setSpare] = useState<string>();

  useEffect(() => {
    let live = true;
    // A book outside the library, in a browser, has nowhere to look.
    listSpareCovers().then(({ covers }) => live && setSpares(covers.filter((cover) => !cover.book)), () => undefined);
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    void loadSavedCover(store).then((saved) => {
      if (!live) return;
      if (saved) {
        setPicture(saved.picture);
        setCrop(saved.crop);
        setHideShelfTitle(saved.hideShelfTitle);
      }
      setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [store]);

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture.url);
  }, [picture]);

  useEffect(() => {
    // Capture first and stop there, so a Settings dialog underneath stays open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    if (!file.type.startsWith("image/")) {
      setProblem(t("{name} is not a picture. Choose a JPEG, PNG or WebP image.", { name: file.name }));
      return;
    }
    try {
      const next = await decodePicture(new Uint8Array(await file.arrayBuffer()), file.type, true);
      setPicture(next);
      setSpare(undefined);
      setCrop(DEFAULT_CROP);
    } catch {
      setProblem(t("Novel Surgeon could not open {name}. Try saving it as a JPEG or PNG first.", { name: file.name }));
    }
  };

  const chooseSpare = async (cover: SpareCover) => {
    setProblem(null);
    try {
      setPicture(await spareCoverPicture(cover));
      setSpare(cover.name);
      setCrop(DEFAULT_CROP);
    } catch {
      setProblem(t("Novel Surgeon could not open {name}.", { name: cover.name }));
    }
  };

  const save = async () => {
    if (!picture) return;
    setBusy(true);
    setProblem(null);
    try {
      await saveCover(store, picture, crop, { hideShelfTitle: hideShelfTitle || undefined, spare });
      onSaved();
      onClose();
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : t("The cover could not be saved."));
      setBusy(false);
    }
  };

  // On the page itself, so a dialog it is opened from (Settings) cannot box it in.
  return createPortal(
    <div className="modal-back" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="cover-dialog" role="dialog" aria-modal="true" aria-labelledby="cover-title">
        <header className="settings-head">
          <h2 id="cover-title">{tx("Cover for “{title}”", { title })}</h2>
          <button type="button" className="icon-button" aria-label={t("Close")} onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        {loading ? (
          <p className="muted cover-loading">{t("Opening…")}</p>
        ) : !picture ? (
          <>
          <label
            className={`cover-drop${over ? " over" : ""}${spares.length ? " short" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setOver(false);
              void choose(event.dataTransfer.files[0]);
            }}
          >
            <ImageIcon size={34} />
            <strong>{t("Choose a picture, or drop one here")}</strong>
            <span className="muted">
              {t("Kindle size {width} × {height}. Other shapes can be cropped.", { width: KINDLE.width.toLocaleString(), height: KINDLE.height.toLocaleString() })}
            </span>
            <input type="file" accept="image/*" onChange={(event) => void choose(event.target.files?.[0])} />
          </label>
          {spares.length > 0 && (
            <section className="cover-spares" aria-labelledby="cover-spares">
              <h3 id="cover-spares">{t("Spare Covers")}</h3>
              <div className="spare-grid small">
                {spares.map((cover) => (
                  <button key={cover.name} type="button" className="spare-cover" title={spareCoverTitle(cover)} aria-label={spareCoverTitle(cover)} onClick={() => void chooseSpare(cover)}>
                    <img src={spareCoverUrl(cover)} alt="" loading="lazy" decoding="async" draggable={false} />
                  </button>
                ))}
              </div>
            </section>
          )}
          </>
        ) : (
          <CropPage picture={picture} crop={crop} onCrop={setCrop} onReplace={(file) => void choose(file)} onSpares={spares.length ? () => setPicture(null) : undefined} />
        )}
        {problem && (
          <p className="cover-problem" role="alert">
            {problem}
          </p>
        )}
        {picture ? (
          <label className="cover-shelf-title muted">
            <input type="checkbox" checked={!hideShelfTitle} onChange={(event) => setHideShelfTitle(!event.target.checked)} />
            {t("Show book title on the shelf")}
          </label>
        ) : null}
        <footer className="cover-foot">
          <button type="button" className="ghost" onClick={onClose}>
            {t("Cancel")}
          </button>
          <button type="button" className="primary" disabled={!picture || busy} onClick={() => void save()}>
            {busy ? t("Saving…") : t("Save cover")}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

function CropPage({ picture, crop, onCrop, onReplace, onSpares }: { picture: Picture; crop: CoverCrop; onCrop: (crop: CoverCrop) => void; onReplace: (file: File | undefined) => void; onSpares?: () => void }) {
  const frameH = Math.round(Math.min(440, Math.max(260, window.innerHeight - 330)));
  const frameW = Math.round(frameH * COVER_RATIO);
  const stageW = frameW + 160;
  const stageH = frameH + 40;
  const rect = cropRect(picture.width, picture.height, crop);
  const stretched = crop.fit === "stretch";
  const drag = useRef<{ x: number; y: number; crop: CoverCrop } | null>(null);
  const advice = useMemo(() => coverAdvice(picture.width, picture.height, crop), [picture.width, picture.height, crop]);
  const shapeMatches = Math.abs(picture.width / picture.height / COVER_RATIO - 1) < 0.03;

  const update = useCallback((next: CoverCrop) => onCrop(settleCrop(picture.width, picture.height, next)), [onCrop, picture.width, picture.height]);

  // Screen pixels per picture pixel, and where the picture sits on the stage.
  const scaleX = frameW / rect.w;
  const scaleY = frameH / rect.h;
  const frameLeft = (stageW - frameW) / 2;
  const frameTop = (stageH - frameH) / 2;
  const imageStyle: CSSProperties = {
    width: picture.width * scaleX,
    height: picture.height * scaleY,
    left: frameLeft - rect.x * scaleX,
    top: frameTop - rect.y * scaleY,
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (stretched) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, y: event.clientY, crop };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const dx = (event.clientX - start.x) / scaleX / picture.width;
    const dy = (event.clientY - start.y) / scaleY / picture.height;
    update({ ...start.crop, cx: start.crop.cx - dx, cy: start.crop.cy - dy });
  };
  const nudge = (dx: number, dy: number) => update({ ...crop, cx: crop.cx + dx / scaleX / picture.width, cy: crop.cy + dy / scaleY / picture.height });

  return (
    <div className="crop-page">
      <div
        className={stretched ? "crop-stage stretched" : "crop-stage"}
        style={{ width: stageW, height: stageH }}
        tabIndex={0}
        role="application"
        aria-label={t("Cover crop. Drag or use the arrow keys to move the picture; scroll or use plus and minus to zoom.")}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={(event) => {
          if (stretched) return;
          update({ ...crop, zoom: Math.min(5, Math.max(1, crop.zoom * Math.exp(-event.deltaY * 0.0015))) });
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 40 : 10;
          if (event.key === "ArrowLeft") nudge(-step, 0);
          else if (event.key === "ArrowRight") nudge(step, 0);
          else if (event.key === "ArrowUp") nudge(0, -step);
          else if (event.key === "ArrowDown") nudge(0, step);
          else if (event.key === "+" || event.key === "=") update({ ...crop, zoom: Math.min(5, crop.zoom * 1.1) });
          else if (event.key === "-") update({ ...crop, zoom: Math.max(1, crop.zoom / 1.1) });
          else return;
          event.preventDefault();
        }}
      >
        <img src={picture.url} alt="" draggable={false} className="crop-image" style={imageStyle} />
        <div className="crop-frame" style={{ left: frameLeft, top: frameTop, width: frameW, height: frameH }} aria-hidden="true">
          <span className="crop-spine" />
        </div>
      </div>

      <div className="crop-side">
        <div className="crop-facts">
          <span>
            {t("Your picture")}{" "}<strong>{picture.width.toLocaleString()} × {picture.height.toLocaleString()}</strong>
          </span>
          <span>
            {t("Kindle cover")}{" "}<strong>{KINDLE.width.toLocaleString()} × {KINDLE.height.toLocaleString()}</strong>
          </span>
        </div>

        {!shapeMatches && (
          <div className="setting-line">
            <span className="setting-label">{t("Fit")}</span>
            <div className="segmented" role="radiogroup" aria-label={t("Fit")}>
              {(
                [
                  ["crop", t("Crop to fit")],
                  ["stretch", t("Stretch to fit")],
                ] as const
              ).map(([fit, label]) => (
                <button key={fit} type="button" role="radio" aria-checked={crop.fit === fit} className={crop.fit === fit ? "on" : ""} onClick={() => update({ ...crop, fit })}>
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!stretched && (
          <label className="crop-zoom">
            <span className="setting-label">{t("Zoom")}</span>
            <input type="range" min={1} max={5} step={0.01} value={crop.zoom} onChange={(event) => update({ ...crop, zoom: Number(event.target.value) })} />
          </label>
        )}

        <ul className="cover-advice">
          {advice.map((item) => (
            <li key={item.text} className={item.tone}>
              {item.text}
            </li>
          ))}
        </ul>

        <div className="cover-previews" aria-label={t("How it will look")}>
          <CoverThumb picture={picture} crop={crop} width={60} />
          <CoverThumb picture={picture} crop={crop} width={80} />
          <span className="muted small">{t("On your shelf")}</span>
        </div>

        <div className="row">
          <label className="ghost small file-button">
            {t("Choose a different picture")}
            <input type="file" accept="image/*" onChange={(event) => onReplace(event.target.files?.[0])} />
          </label>
          {onSpares && (
            <button type="button" className="ghost small" onClick={onSpares}>
              {t("Spare Covers")}
            </button>
          )}
          {!stretched && (crop.zoom !== 1 || crop.cx !== 0.5 || crop.cy !== 0.5) && (
            <button type="button" className="ghost small" onClick={() => update({ ...DEFAULT_CROP, fit: crop.fit })}>
              {t("Re-center")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** A small cover drawn the way it will be saved. */
function CoverThumb({ picture, crop, width }: { picture: Picture; crop: CoverCrop; width: number }) {
  const height = width / COVER_RATIO;
  const rect = cropRect(picture.width, picture.height, crop);
  const sx = width / rect.w;
  const sy = height / rect.h;
  return (
    <span className="cover cover-thumb" style={{ width, height }} aria-hidden="true">
      <img src={picture.url} alt="" style={{ position: "absolute", width: picture.width * sx, height: picture.height * sy, left: -rect.x * sx, top: -rect.y * sy, maxWidth: "none" }} />
      <span className="cover-spine" />
    </span>
  );
}
