import { useEffect, useState } from "react";
import { COVER_FILE } from "../../src/model/cover";
import { ORIGIN_KEPT, picturesFrom } from "./origins";

/**
 * A book's cover, out of the desktop file it came in. For the list it is made
 * small once and kept while the app is open, so a long list neither opens
 * every book's file again nor holds every cover at full size.
 */
const WIDTH = 160;
const small = new Map<string, Promise<string | null>>();
// Another copy of a book may have another cover.
if (typeof window !== "undefined") window.addEventListener(ORIGIN_KEPT, () => small.clear());

async function shrink(bookId: string): Promise<string | null> {
  const address = (await picturesFrom(bookId, [COVER_FILE]))[COVER_FILE];
  if (!address) return null;
  try {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = Math.round((WIDTH * picture.naturalHeight) / picture.naturalWidth);
    canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(address);
  }
}

/** Nothing for a book without one. */
export function Cover({ bookId }: { bookId: string }) {
  const [picture, setPicture] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!small.has(bookId)) small.set(bookId, shrink(bookId).catch(() => null));
    void small.get(bookId)!.then((found) => live && setPicture(found));
    return () => void (live = false);
  }, [bookId]);
  return picture ? <img className="cover" src={picture} alt="" /> : null;
}
