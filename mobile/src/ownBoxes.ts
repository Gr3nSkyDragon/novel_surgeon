import { useEffect } from "react";
import type { OwnBox } from "../../src/model/types";
import { ORIGIN_KEPT, originOf } from "./origins";

/** The message designs a book carries, from the desktop file it came in. */
export function useOwnBoxes(bookId: string | undefined, boxes: OwnBox[] | undefined): void {
  const wanted = boxes?.length ? JSON.stringify(boxes) : "";
  useEffect(() => {
    if (!bookId || !wanted) return;
    const look = async () => {
      const origin = await originOf(bookId);
      if (!origin) return;
      const [{ default: JSZip }, { holdBoxes }] = await Promise.all([import("jszip"), import("../../src/model/ownBoxes")]);
      const zip = await JSZip.loadAsync(await origin.arrayBuffer());
      await holdBoxes(JSON.parse(wanted), async (path) => zip.file(path)?.async("uint8array"));
    };
    const again = () => void look().catch(() => {});
    again();
    window.addEventListener(ORIGIN_KEPT, again);
    return () => window.removeEventListener(ORIGIN_KEPT, again);
  }, [bookId, wanted]);
}
