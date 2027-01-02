import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import abbeyRuins from "../assets/home-abbey-ruins.webp";
import apothecary from "../assets/home-apothecary.webp";
import desk from "../assets/home-desk.webp";
import drugJars from "../assets/home-drug-jars.webp";
import hands from "../assets/home-hands.webp";
import library from "../assets/home-library.webp";
import moonlitThames from "../assets/home-moonlit-thames.webp";
import readingRoom from "../assets/home-reading-room.webp";
import scholarsTable from "../assets/home-scholars-table.webp";
import starChart from "../assets/home-star-chart.webp";
import worldMap from "../assets/home-world-map.webp";

/** The pictures behind the projects page. Photographs are dark and drawings are light, so each is blended its own way (see `.home-art`). */
export type HomeArt = { id: string; name: string; url: string; kind: "photo" | "drawing" | "own" };

export const HOME_ART: HomeArt[] = [
  { id: "library", name: t("Library"), url: library, kind: "photo" },
  { id: "apothecary", name: t("Apothecary"), url: apothecary, kind: "photo" },
  { id: "desk", name: t("Writing Desk"), url: desk, kind: "photo" },
  { id: "scholars-table", name: t("Scholar’s Table"), url: scholarsTable, kind: "photo" },
  { id: "drug-jars", name: t("Drug Jars"), url: drugJars, kind: "photo" },
  { id: "moonlit-thames", name: t("Moonlit Thames"), url: moonlitThames, kind: "photo" },
  { id: "reading-room", name: t("Reading Room"), url: readingRoom, kind: "drawing" },
  { id: "abbey-ruins", name: t("Abbey Ruins"), url: abbeyRuins, kind: "drawing" },
  { id: "hands", name: t("Hands"), url: hands, kind: "drawing" },
  { id: "world-map", name: t("World Map"), url: worldMap, kind: "drawing" },
  { id: "star-chart", name: t("Star Chart"), url: starChart, kind: "drawing" },
];
export const NO_ART = "none";
export const OWN_ART = "own";

/** The longest side a picture of the writer's own is kept at. */
const LARGEST = 1920;

let own: string | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setOwn(picture: Blob | null): void {
  if (own) URL.revokeObjectURL(own);
  own = picture ? URL.createObjectURL(picture) : null;
  for (const listener of listeners) listener();
}

/** The address of the writer's own picture, or null when there is none. */
export function useOwnHomeArt(): string | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      loading ??= transact("readonly", (store) => store.get(OWN_ART) as IDBRequest<Blob | undefined>).then((picture) => {
        if (picture && !own) setOwn(picture);
      }, () => undefined);
      return () => listeners.delete(listener);
    },
    () => own,
  );
}

/** Keeps a picture of the writer's own. Rejects when the file isn't a picture. */
export async function addHomeArt(file: File): Promise<void> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, LARGEST / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  const kept = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.85));
  if (!kept) throw new Error(t("That picture could not be read."));
  // Without room to keep it, it still shows until the app closes.
  await transact("readwrite", (store) => store.put(kept, OWN_ART)).catch(() => undefined);
  setOwn(kept);
}

export async function forgetHomeArt(): Promise<void> {
  await transact("readwrite", (store) => store.delete(OWN_ART)).catch(() => undefined);
  setOwn(null);
}

function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open("novel-surgeon-home", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("pictures");
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      const work = open.result.transaction("pictures", mode);
      const request = run(work.objectStore("pictures"));
      work.oncomplete = () => (open.result.close(), done(request.result));
      work.onabort = work.onerror = () => (open.result.close(), fail(work.error ?? request.error));
    };
  });
}
