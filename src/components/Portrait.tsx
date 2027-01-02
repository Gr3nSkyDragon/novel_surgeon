import { t } from "../i18n";
import { useRef, useState } from "react";
import type { Entry } from "../model/bible";
import { useStudio } from "../state/studio";
import { CloseIcon, ImageIcon } from "./Icons";

/** The longest side a picture is kept at. */
const LONGEST = 1600;

/** A picture no larger than it needs to be. One that is small enough stays exactly as it was. */
export async function fitted(file: File, longest = LONGEST): Promise<{ bytes: Uint8Array; mime: string }> {
  const bitmap = await createImageBitmap(file);
  const shrink = longest / Math.max(bitmap.width, bitmap.height);
  if (shrink < 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * shrink));
    canvas.height = Math.max(1, Math.round(bitmap.height * shrink));
    const pen = canvas.getContext("2d")!;
    // A see-through picture would turn black as a JPEG.
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.88));
    if (small) return { bytes: new Uint8Array(await small.arrayBuffer()), mime: "image/jpeg" };
  }
  bitmap.close();
  // The kinds a book can hold. Anything else the browser can read becomes a PNG.
  if (/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return { bytes: new Uint8Array(await file.arrayBuffer()), mime: file.type };
  return asPng(new Uint8Array(await file.arrayBuffer()));
}

/** Any picture the browser can read, as a PNG. */
export async function asPng(bytes: Uint8Array): Promise<{ bytes: Uint8Array; mime: string }> {
  const drawn = await createImageBitmap(new Blob([bytes.slice()]));
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [drawn.width, drawn.height];
  canvas.getContext("2d")!.drawImage(drawn, 0, 0);
  const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  if (!png) throw new Error("unreadable");
  return { bytes: new Uint8Array(await png.arrayBuffer()), mime: "image/png" };
}

/** An entry's main picture: click to choose one, or drop one on it. */
export function Portrait({ entry, onSet }: { entry: Entry; onSet: (picture: string | undefined) => void }) {
  const studio = useStudio();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const url = entry.picture && studio.assetUrls[entry.picture];
  const name = entry.name.trim() || t("this entry");
  const take = async (file: File | undefined) => {
    if (!file) return;
    try {
      const { bytes, mime } = await fitted(file);
      const path = await studio.storeImage(bytes, mime);
      if (path) onSet(path);
    } catch {
      studio.notify(t("Couldn’t read that picture. Try another."));
    }
  };
  return (
    <div className="portrait-wrap">
      <button
        type="button"
        className={`portrait${url ? " filled" : ""}${over ? " over" : ""}`}
        aria-label={url ? t("Change the Picture of {name}", { name }) : t("Add a Picture of {name}", { name })}
        title={url ? t("Change the Picture") : t("Add a Picture")}
        onClick={() => input.current?.click()}
        onDragOver={(event) => {
          if (![...event.dataTransfer.types].includes("Files")) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setOver(false);
          void take(event.dataTransfer.files[0]);
        }}
      >
        {url ? <img src={url} alt="" draggable={false} /> : <><ImageIcon size={20} /><span>{t("Picture")}</span></>}
      </button>
      {entry.picture && (
        <button type="button" className="portrait-remove" aria-label={t("Remove the Picture of {name}", { name })} title={t("Remove the Picture")} onClick={() => onSet(undefined)}>
          <CloseIcon size={12} />
        </button>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          void take(file);
        }}
      />
    </div>
  );
}
