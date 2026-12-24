import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Sheet } from "./App";
import { Icon } from "./Icon";
import { picturesFrom } from "./origins";
import { ownPictures } from "./pictures";

/** Addresses to show these pictures by: added on this phone, or else in the desktop book the page came with. */
export function usePictures(paths: string[], bookId?: string): Record<string, string> {
  const [pictures, setPictures] = useState<Record<string, string>>({});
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
      .then((found) => ((made = found), gone ? drop() : setPictures(found)))
      .catch(() => {});
    return () => ((gone = true), drop());
  }, [bookId, wanted]);
  return pictures;
}

/** Asks where a picture comes from: the camera, or those on the phone. */
export function PictureSheet({ title = "Picture", trouble, onPick, onRemove, onClose }: { title?: string; trouble: string; onPick: (file: File | undefined) => void; onRemove?: () => void; onClose: () => void }) {
  // Outside the page it was opened from, whose paper colors are not for sheets.
  return createPortal(
    <Sheet title={title} onClose={onClose}>
      <div className="actions">
        <PictureButton label="Take a picture" icon="camera" capture onPick={onPick} />
        <PictureButton label="Choose a picture" icon="picture" onPick={onPick} />
        {onRemove && <button type="button" onClick={onRemove}>Remove picture</button>}
      </div>
      {trouble && <p role="alert">{trouble}</p>}
    </Sheet>,
    document.body,
  );
}

function PictureButton({ label, icon, capture, onPick }: { label: string; icon: "camera" | "picture"; capture?: boolean; onPick: (file: File | undefined) => void }) {
  return (
    <label className="pick from">
      <span><Icon name={icon} /> {label}</span>
      <input type="file" accept="image/*" capture={capture ? "environment" : undefined} aria-label={label} onChange={(event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        onPick(file);
      }} />
    </label>
  );
}
