import { t } from "../../src/i18n";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { ORIGIN_KEPT, picturesFrom } from "./origins";
import { ownPictures } from "./pictures";

/** `ready` once it is known which are here: some may have been left on the desktop. */
export type Shown = { pictures: Record<string, string>; ready: boolean };

/** Addresses to show these pictures by: added on this phone, or else in the desktop book the page came with. */
export function usePictures(paths: string[], bookId?: string): Shown {
  const [found, setFound] = useState<{ pictures: Record<string, string>; wanted: string }>({ pictures: {}, wanted: "" });
  const [file, setFile] = useState(0);
  useEffect(() => {
    const look = () => setFile((now) => now + 1);
    window.addEventListener(ORIGIN_KEPT, look);
    return () => window.removeEventListener(ORIGIN_KEPT, look);
  }, []);
  const wanted = [...new Set(paths)].sort().join("\n");
  useEffect(() => {
    if (!wanted) return;
    const names = wanted.split("\n");
    let made: Record<string, string> = {};
    let gone = false;
    const drop = () => Object.values(made).forEach((address) => URL.revokeObjectURL(address));
    void ownPictures(names)
      .then(async (own) => {
        const here = Object.fromEntries(own.map(({ path, blob }) => [path, URL.createObjectURL(blob)]));
        const rest = names.filter((path) => !here[path]);
        return { ...here, ...(bookId && rest.length ? await picturesFrom(bookId, rest) : {}) };
      })
      .then((found) => ((made = found), gone ? drop() : setFound({ pictures: found, wanted })))
      .catch(() => {});
    return () => ((gone = true), drop());
  }, [bookId, wanted, file]);
  return { pictures: found.pictures, ready: found.wanted === wanted };
}

/** Asks where a picture comes from: the camera, or those on the phone. */
export function PictureSheet({ title = "Picture", many, trouble, onPick, onRemove, onClose }: { title?: string; /** Whether several can be chosen at once. */ many?: boolean; trouble: string; onPick: Pick; onRemove?: () => void; onClose: () => void }) {
  // Outside the page it was opened from, whose paper colors are not for sheets.
  return createPortal(
    <Sheet title={title} onClose={onClose}>
      <div className="actions">
        <PictureButton label={t("Take a picture")} icon="camera" capture onPick={onPick} />
        <PictureButton label={many ? t("Choose pictures") : t("Choose a picture")} icon="picture" many={many} onPick={onPick} />
        {onRemove && <button type="button" onClick={onRemove}>{t("Remove picture")}</button>}
      </div>
      {trouble && <p role="alert">{trouble}</p>}
    </Sheet>,
    document.body,
  );
}

type Pick = (file: File | undefined, all: File[]) => void;

export function PictureButton({ label, icon, capture, many, onPick }: { label: string; icon: "camera" | "picture"; capture?: boolean; many?: boolean; onPick: Pick }) {
  return (
    <label className="pick from">
      <span><Icon name={icon} /> {label}</span>
      <input type="file" accept="image/*" multiple={many} capture={capture ? "environment" : undefined} aria-label={label} onChange={(event) => {
        const files = [...(event.target.files ?? [])];
        event.target.value = "";
        onPick(files[0], files);
      }} />
    </label>
  );
}
