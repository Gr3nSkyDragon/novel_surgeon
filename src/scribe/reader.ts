import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import { bytesToBase64 } from "../storage/store";
import { everyWay, type Read } from "./lines";
import type { Moved } from "./stacks";

/** The handwritten pages on this computer, and reading them. The reading is done by electron/scribe.cjs, so only in the installed app. */
export type ModelId = "light" | "quick" | "careful";
export type ModelState = { id: ModelId; ready: boolean; size: number; memory: number };
type Answer<T> = { ok: true; value: T } | { ok: false; stopped: boolean; said: string } | null;
type Bridge = {
  status: () => Promise<Answer<{ able: boolean; memory: number; busy: boolean; models: ModelState[] }>>;
  download: (model: ModelId) => Promise<Answer<void>>;
  read: (model: ModelId, jpeg: Uint8Array) => Promise<Answer<string>>;
  stop: () => Promise<Answer<void>>;
  rest: () => Promise<Answer<void>>;
  remove: (model: ModelId) => Promise<Answer<void>>;
  onProgress: (hear: (news: { done: number; total: number; checking: boolean }) => void) => () => void;
};
const bridge = () => (window as unknown as { novelSurgeonDesk?: { scribe?: Bridge } }).novelSurgeonDesk?.scribe;

export class Stopped extends Error {}
async function settle<T>(asked: Promise<Answer<T>>): Promise<T> {
  const answer = await asked;
  if (!answer) throw new Error(t("Reading needs the installed app."));
  if (answer.ok) return answer.value;
  throw answer.stopped ? new Stopped() : new Error(answer.said);
}

/** Kept here, not in the window, so a long download goes on when Scribe is closed. */
export type ReaderState = { able: boolean | null; memory: number; models: ModelState[]; getting: { id: ModelId; done: number; total: number; checking: boolean } | null; trouble: string };
let state: ReaderState = { able: null, memory: 0, models: [], getting: null, trouble: "" };
const watchers = new Set<() => void>();
const set = (patch: Partial<ReaderState>) => {
  state = { ...state, ...patch };
  watchers.forEach((watch) => watch());
};
export const useReader = () => useSyncExternalStore((watch) => (watchers.add(watch), () => void watchers.delete(watch)), () => state);

export async function lookAtReader(): Promise<void> {
  const desk = bridge();
  if (!desk) return set({ able: false });
  const { able, memory, models } = await settle(desk.status());
  set({ able, memory, models });
}
export async function getModel(id: ModelId): Promise<void> {
  const desk = bridge();
  if (!desk || state.getting) return;
  set({ getting: { id, done: 0, total: state.models.find((model) => model.id === id)?.size ?? 1, checking: false }, trouble: "" });
  const off = desk.onProgress((news) => set({ getting: { id, ...news } }));
  try {
    await settle(desk.download(id));
  } catch (reason) {
    if (!(reason instanceof Stopped)) set({ trouble: reason instanceof Error ? reason.message : t("The download stopped. Try again to go on from there.") });
  } finally {
    off();
    set({ getting: null });
    await lookAtReader();
  }
}
export const stopReader = () => void bridge()?.stop();
/** Lets the model go, once nothing more is to be read. */
export const restReader = () => void bridge()?.rest?.();
export const removeModel = (id: ModelId) => settle(bridge()!.remove(id)).then(lookAtReader);
export const readPage = async (id: ModelId, jpeg: Blob) => settle(bridge()!.read(id, new Uint8Array(await jpeg.arrayBuffer())));

/* ---------- The pages ---------- */

export type Page = { id: string; at: number; /** When the photo last changed. */ changed: number; words?: Read; stack?: string; order?: number };
const AT = "/api/library/pages";
export const photoOf = ({ id, changed }: Page) => `${AT}/${encodeURIComponent(id)}?${Math.round(changed)}`;

async function call<T>(path: string, method = "GET", body?: object): Promise<T> {
  const reply = await fetch(`${AT}${path}`, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body && JSON.stringify(body) });
  const said = (await reply.json().catch(() => ({}))) as T & { error?: string };
  if (!reply.ok) throw new Error(said.error ?? t("The missives couldn't be reached."));
  return said;
}
export const listPages = async () => (await call<{ pages: Page[] }>("")).pages.map((page) => (page.words ? { ...page, words: { ...everyWay(page.words.written), ...page.words } } : page));
export const PAGES_CAME = "novel-surgeon:pages";
/** Keeps a page. One with the same id takes the place of the old photo. */
export async function keepPage(id: string, jpeg: Uint8Array, at = Date.now(), stack = ""): Promise<void> {
  await call(`/${encodeURIComponent(id)}`, "PUT", { jpeg: bytesToBase64(jpeg), at, stack });
  window.dispatchEvent(new Event(PAGES_CAME));
}
export const keepWords = (id: string, words: Read) => call(`/${encodeURIComponent(id)}`, "PUT", { words });
export const sortPage = ({ id, ...where }: Moved) => call(`/${encodeURIComponent(id)}`, "PUT", where);
export const dropPage = (id: string) => call(`/${encodeURIComponent(id)}`, "DELETE");
