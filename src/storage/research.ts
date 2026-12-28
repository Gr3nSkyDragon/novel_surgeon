import { extensionOf, researchKind, RESEARCH_DIR, type ResearchItem } from "../model/research";
import { hashBytes, type ProjectStore } from "./store";

/** What a file is as research, and where it goes in the book's folder. Null for a kind that can't be shown. */
export async function asResearch(name: string, bytes: Uint8Array): Promise<Omit<ResearchItem, "id" | "at"> | null> {
  const kind = researchKind(name);
  if (!kind || !bytes.length) return null;
  const item = { title: name.split("/").pop()!.replace(/\.[^.]+$/, "").trim(), kind, file: `${RESEARCH_DIR}/${await hashBytes(bytes)}.${extensionOf(name)}` };
  if (kind !== "page") return item;
  const { pageTitle, readSavedPage } = await import("../model/savedPage");
  const page = readSavedPage(name, bytes.slice().buffer);
  const url = page.url && /^https?:/.test(page.url) ? page.url : undefined;
  return { ...item, title: pageTitle(page.html) || item.title, ...(url ? { url } : {}) };
}

export async function keepResearch(store: ProjectStore, name: string, bytes: Uint8Array): Promise<Omit<ResearchItem, "id" | "at"> | null> {
  const item = await asResearch(name, bytes);
  if (item) await store.writeBytes(item.file!, bytes);
  return item;
}
