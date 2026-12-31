import { useSyncExternalStore } from "react";
import type { Picture } from "../model/pictures";

/** Addresses the pictures in chapters can be shown from, for the page and whatever else shows prose. */
let urls: Record<string, string> = {};
const hearers = new Set<() => void>();

export const pictureUrl = (path: string): string | undefined => urls[path];
export function setPictureUrls(next: Record<string, string>): void {
  urls = next;
  hearers.forEach((hear) => hear());
}
export function onPictureUrls(hear: () => void): () => void {
  hearers.add(hear);
  return () => void hearers.delete(hear);
}
export const usePictureUrl = (path: string) => useSyncExternalStore(onPictureUrls, () => urls[path]);

/** Keeps a picture file with the book. Null when it can't be read. */
type Keep = (file: File) => Promise<Pick<Picture, "src" | "ratio"> | null>;
let keep: Keep | null = null;
export function lendPictures(next: Keep): () => void {
  keep = next;
  return () => {
    if (keep === next) keep = null;
  };
}
export const keepPicture: Keep = async (file) => (keep ? keep(file) : null);
