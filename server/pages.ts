import fs from "node:fs";
import path from "node:path";
import type { LibraryReply } from "./library.ts";

/**
 * Photos of handwritten pages, for Scribe, in a folder beside the books: a JPEG
 * for each, and next to it the words read from it so far.
 */
const HOME = "Handwritten Pages";
const NAME = /^[\w-]{1,80}$/;

/** The words each way (see src/scribe/lines.ts). */
type Note = { at: number; words?: { written: string; joined: string; outline?: string }; /** The stack it is sorted into, and its place there (see src/scribe/stacks.ts). */ stack?: string; order?: number };

const reply = (status: number, body: unknown): LibraryReply => ({ status, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function readNote(file: string): Note | null {
  try {
    const note = JSON.parse(fs.readFileSync(file, "utf8")) as Note;
    return typeof note?.at === "number" ? note : null;
  } catch {
    return null;
  }
}

/** Written whole, then moved into place, so a crash never leaves half a file. */
function write(file: string, data: string | Uint8Array): void {
  fs.writeFileSync(`${file}.tmp`, data);
  fs.renameSync(`${file}.tmp`, file);
}

export async function answerPages(root: string, method: string, id: string, body: () => Promise<unknown>): Promise<LibraryReply> {
  const home = path.join(root, HOME);
  if (!id) {
    if (method !== "GET") return reply(405, { error: "That request is not allowed." });
    const names = fs.existsSync(home) ? fs.readdirSync(home).filter((name) => name.endsWith(".jpg") && NAME.test(name.slice(0, -4))) : [];
    const pages = names.map((name) => {
      const stat = fs.statSync(path.join(home, name));
      const note = readNote(path.join(home, `${name.slice(0, -4)}.json`));
      return { id: name.slice(0, -4), at: note?.at ?? stat.mtimeMs, changed: stat.mtimeMs, words: note?.words, stack: note?.stack, order: note?.order };
    });
    return reply(200, { pages: pages.sort((a, b) => (a.order ?? a.at) - (b.order ?? b.at)) });
  }
  if (!NAME.test(id)) return reply(400, { error: "That is not a missive." });
  const [photo, about] = [path.join(home, `${id}.jpg`), path.join(home, `${id}.json`)];
  if (method === "GET") {
    if (!fs.existsSync(photo)) return reply(404, { error: "That missive is gone." });
    return { status: 200, headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store" }, body: fs.readFileSync(photo) };
  }
  if (method === "PUT") {
    const { jpeg, at, words, stack, order } = (await body()) as { jpeg?: string } & Partial<Note>;
    fs.mkdirSync(home, { recursive: true });
    if (typeof jpeg === "string") {
      const bytes = Buffer.from(jpeg, "base64");
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return reply(400, { error: "That is not a photo." });
      write(photo, bytes);
    } else if (!fs.existsSync(photo)) return reply(404, { error: "That missive is gone." });
    const old = readNote(about);
    const kept = words ?? old?.words;
    // A photo sent again stays where the writer sorted it.
    const [pile, spot] = typeof jpeg === "string" && old ? [old.stack, old.order] : [typeof stack === "string" ? stack.trim().slice(0, 120) : old?.stack, typeof order === "number" ? order : old?.order];
    write(about, JSON.stringify({ at: old?.at ?? (typeof at === "number" ? at : Date.now()), ...(kept ? { words: { written: String(kept.written), joined: String(kept.joined), ...(kept.outline === undefined ? {} : { outline: String(kept.outline) }) } } : {}), ...(pile ? { stack: pile } : {}), ...(spot === undefined ? {} : { order: spot }) }));
    return reply(200, { ok: true });
  }
  if (method === "DELETE") {
    for (const file of [photo, about]) fs.rmSync(file, { force: true });
    return reply(200, { ok: true });
  }
  return reply(405, { error: "That request is not allowed." });
}
