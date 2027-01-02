/**
 * The desk's settings live in the window's own storage, which an update, a
 * reinstall or a cleanup can empty. A copy is kept in settings.json beside the
 * books, and put back before the desk starts, so nothing goes back to default.
 */

/** The settings worth keeping. Not what only says a download is done, or what was asked today. */
export const KEPT_KEYS = ["novel-surgeon.appearance", "novel-surgeon.goals", "novel-surgeon.home-page", "novel-surgeon.script-contact", "novel-surgeon.reading", "novel-surgeon.outlineCards", "novel-surgeon.outlineCardFlow", "novel-surgeon.outlineByTags", "novel-surgeon.sprints", "novel-surgeon.ideaGarden", "novel-surgeon.timelineOrder", "novel-surgeon.timelineLanes", "novel-surgeon.bibleTab", "novel-surgeon.fieldTemplates", "novel-surgeon.structures", "novel-surgeon.plotlinesMode", "novel-surgeon.plotlinesHidden", "novel-surgeon.plotlinesNotes", "novel-surgeon.plotlinesLayout", "novel-surgeon.timelineLayout", "novel-surgeon.tutorial", "novel-surgeon.grammar", "novel-surgeon.language"];
/** When the settings in this window were last copied out. */
const STAMP = "novel-surgeon.settings-at";
const URL = "/api/library/settings";

export type SettingsCopy = { savedAt?: number; values?: Record<string, string> };

/** Off until the copy has been read, so starting up can never overwrite it with defaults. */
let restored = false;
let timer: number | undefined;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage refused: the copy on disk still has it.
  }
}

/**
 * Which settings to start with: the copy on disk when this window has none,
 * or when the copy is newer. Returns what to put in the window, if anything,
 * and whether the window's own settings should be copied out instead.
 */
export function chooseSettings(copy: SettingsCopy, local: Record<string, string | null>, localAt: number): { put: Record<string, string>; push: boolean } {
  const values = copy.values ?? {};
  const kept = Object.fromEntries(KEPT_KEYS.flatMap((key) => (typeof values[key] === "string" ? [[key, values[key]]] : [])));
  const hasCopy = Object.keys(kept).length > 0;
  const hasLocal = KEPT_KEYS.some((key) => local[key] != null);
  if (hasCopy && (!hasLocal || (copy.savedAt ?? 0) >= localAt)) return { put: kept, push: false };
  return { put: {}, push: hasLocal };
}

/** Before the desk starts: bring back any settings the window has lost. */
export async function restoreSettings(): Promise<void> {
  try {
    const abort = new AbortController();
    const late = window.setTimeout(() => abort.abort(), 2500);
    const reply = await fetch(URL, { signal: abort.signal, cache: "no-store" });
    window.clearTimeout(late);
    if (!reply.ok) return;
    const copy = (await reply.json()) as SettingsCopy;
    const local = Object.fromEntries(KEPT_KEYS.map((key) => [key, read(key)]));
    const { put, push } = chooseSettings(copy, local, Number(read(STAMP)) || 0);
    for (const [key, value] of Object.entries(put)) write(key, value);
    if (Object.keys(put).length) write(STAMP, String(copy.savedAt ?? Date.now()));
    restored = true;
    if (push) void saveNow();
  } catch {
    // No books folder to keep a copy in (a plain browser), or it was slow to answer: the window's settings stand.
  } finally {
    restored = true;
  }
}

/** A setting changed: copy them all out shortly. */
export function keepSettings(): void {
  if (!restored) return;
  // Marked as changed now: if the copy can't be written, these still count as newer than it next time.
  write(STAMP, String(Date.now()));
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void saveNow(), 400);
}

async function saveNow(keepalive = false): Promise<void> {
  window.clearTimeout(timer);
  timer = undefined;
  const values: Record<string, string> = {};
  for (const key of KEPT_KEYS) {
    const value = read(key);
    if (value !== null) values[key] = value;
  }
  const savedAt = Date.now();
  try {
    const reply = await fetch(URL, { method: "PUT", keepalive, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ savedAt, values }) });
    if (reply.ok) write(STAMP, String(savedAt));
  } catch {
    // Tried again at the next change.
  }
}

if (typeof window !== "undefined") {
  // A change made just before closing still reaches the disk.
  window.addEventListener("pagehide", () => {
    if (timer !== undefined) void saveNow(true);
  });
}
