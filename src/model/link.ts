import type { CustomDesk } from "./deskThemes";

/**
 * What the phone and the desktop say to each other over the home network. They
 * share a key, from meeting (meet.ts) or from the QR code, that only they have, and everything is locked with it, so
 * whatever carries the bytes cannot read or change them. The desktop opens each
 * conversation with a fresh greeting that every message is tied to: one that
 * is recorded and played back later opens nothing.
 */
export type Pairing = { key: string; port: number; hosts: string[] };
export type Message =
  /** From the phone: take this file in, or let me have the open book. */
  | { type: "send"; name: string }
  | { type: "fetch" }
  /** From the phone, by itself: what it knows of this book, and with it a file of what changed there, if anything did (see state/phoneSync). */
  | SyncAsk
  /** From the phone: a missive, for Scribe, and the stack it goes in. */
  | { type: "page"; id: string; at: number; stack?: string }
  /** From the desktop: what came of it, or the book. Either brings the desk's colors, for the phone to match. */
  | { type: "done"; ok: boolean; said: string; desk?: DeskLook }
  | { type: "book"; name: string; desk?: DeskLook }
  /** To a sync: nothing to do, the newer copy, or why not now. */
  | { type: "synced"; state: string; file: boolean; assets: string[]; desk?: DeskLook }
  | { type: "wait"; why: "off" | "busy" | "closed" }
  /** From the desktop, to a phone it has just met (see meet.ts): what the QR code says. */
  | { type: "paired"; code: string };
/** `state` is the desktop's book as the phone last had it, and `assets` the pictures and fonts it has no need of. */
export type SyncAsk = { type: "sync"; book: BookKey; state: string; assets: string[]; name?: string; /** Someone is writing on the phone, so nothing should come back yet. */ hold?: boolean };
/** Enough to tell whether two copies are one book (see model/phone's sameBook). */
export type BookKey = { createdAt?: number; chapters: string[] };
/** With a scheme of the writer's own, `theme` is the nearest built-in one, for a phone that doesn't know `custom` yet. */
export type DeskLook = { theme: string; accent: string; custom?: CustomDesk };

export const LINK_PORT = 47821;
const MARK = "NOVELSURGEON1";

export const newKey = (): string => toText(crypto.getRandomValues(new Uint8Array(32)));
export const pairingText = ({ key, port, hosts }: Pairing): string => [MARK, key, port, hosts.join(",")].join("/");

export function readPairing(text: string): Pairing | null {
  const [mark, key, port, hosts, ...rest] = text.trim().split("/");
  if (mark !== MARK || rest.length || !/^[\w-]{43}$/.test(key ?? "") || !/^\d{1,5}$/.test(port ?? "") || !hosts) return null;
  const list = hosts.split(",").filter((host) => /^\d{1,3}(\.\d{1,3}){3}$/.test(host));
  return list.length && Number(port) > 0 && Number(port) < 65536 ? { key, port: Number(port), hosts: list } : null;
}

export const toText = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export const fromText = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (char) => char.charCodeAt(0));
const keyOf = (key: string) => crypto.subtle.importKey("raw", fromText(key), "AES-GCM", false, ["encrypt", "decrypt"]);
const tie = (from: "phone" | "desk", hello: Uint8Array) => new Uint8Array([...new TextEncoder().encode(`${MARK} ${from} `), ...hello]);

/** A locked message: twelve bytes picked at random, then the message and its file. */
export async function seal(key: string, from: "phone" | "desk", hello: Uint8Array, message: Message, file: Uint8Array = new Uint8Array()): Promise<Uint8Array<ArrayBuffer>> {
  const head = new TextEncoder().encode(JSON.stringify(message));
  const open = new Uint8Array(4 + head.length + file.length);
  new DataView(open.buffer).setUint32(0, head.length);
  open.set(head, 4);
  open.set(file, 4 + head.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const locked = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: tie(from, hello) }, await keyOf(key), open));
  const out = new Uint8Array(12 + locked.length);
  out.set(iv);
  out.set(locked, 12);
  return out;
}

/** Throws when it was not locked with this key, for this conversation, by the other side. */
export async function unseal(key: string, from: "phone" | "desk", hello: Uint8Array, sealed: Uint8Array): Promise<{ message: Message; file: Uint8Array<ArrayBuffer> }> {
  const open = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: sealed.slice(0, 12), additionalData: tie(from, hello) }, await keyOf(key), sealed.slice(12)));
  const size = new DataView(open.buffer).getUint32(0);
  return { message: JSON.parse(new TextDecoder().decode(open.slice(4, 4 + size))) as Message, file: open.slice(4 + size) };
}
