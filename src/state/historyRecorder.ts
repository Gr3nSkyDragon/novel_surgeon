import {
  HISTORY_FILE,
  LOG_EVERY_MS,
  appendLog,
  countWords,
  emptyHistory,
  parseHistory,
  recordEdit,
  recordImport,
  type WritingHistory,
} from "../model/history";
import type { ProjectStore } from "../storage/store";

/**
 * Keeps one open book's writing history: records edits as they happen and
 * writes history.json about once a minute and when the book closes.
 */
export class HistoryRecorder {
  private history: WritingHistory | null = null;
  private dirty = false;
  private lastLogAt = 0;
  private minute = { value: -1 };
  private timer: number | null = null;
  private soon: number | null = null;
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private store: ProjectStore,
    private manuscript: () => string,
    startedAt: number,
  ) {
    void store
      .readText(HISTORY_FILE)
      .then((raw) => {
        const loaded = parseHistory(raw);
        // Edits made while loading are merged into whatever was on disk.
        const pending = this.history;
        this.history = loaded ?? emptyHistory(startedAt);
        if (loaded) this.lastLogAt = loaded.log[loaded.log.length - 1]?.t ?? 0;
        if (pending) mergeDays(this.history, pending);
        if (!loaded) this.dirty = true;
      })
      .catch(() => {
        this.history ??= emptyHistory(startedAt);
      });
    this.timer = window.setInterval(() => void this.flush(), 60_000);
  }

  private get live(): WritingHistory {
    this.history ??= emptyHistory();
    return this.history;
  }

  edit(before: string, after: string): void {
    if (before === after) return;
    recordEdit(this.live, before, after, Date.now(), this.minute);
    this.dirty = true;
    // A new log gets its first fingerprint a few seconds in, not a minute later.
    if (this.live.log.length === 0 && this.soon === null && this.timer !== null) {
      this.soon = window.setTimeout(() => void this.flush(true), 5000);
    }
  }

  imported(before: Record<string, string>, after: Record<string, string>): void {
    const words = (texts: Record<string, string>) => Object.values(texts).reduce((sum, text) => sum + countWords(text), 0);
    recordImport(this.live, words(after) - words(before), Date.now());
    this.dirty = true;
  }

  /** The same book moved to a new home (Save to my library). */
  moveTo(store: ProjectStore): void {
    this.store = store;
    this.dirty = true;
    void this.flush(true);
  }

  snapshot(): WritingHistory | null {
    return this.history ? (JSON.parse(JSON.stringify(this.history)) as WritingHistory) : null;
  }

  flush(force = false): Promise<void> {
    this.writing = this.writing.then(async () => {
      if (!this.history || (!this.dirty && !force)) return;
      const now = Date.now();
      if (force || now - this.lastLogAt >= LOG_EVERY_MS) {
        if (await appendLog(this.history, this.manuscript(), now)) this.lastLogAt = now;
      }
      if (!this.dirty && !force) return;
      this.dirty = false;
      await this.store.writeText(HISTORY_FILE, `${JSON.stringify(this.history)}\n`);
    }).catch(() => {
      this.dirty = true;
    });
    return this.writing;
  }

  async dispose(): Promise<void> {
    if (this.timer !== null) window.clearInterval(this.timer);
    if (this.soon !== null) window.clearTimeout(this.soon);
    this.timer = null;
    await this.flush(true);
  }
}

function mergeDays(into: WritingHistory, from: WritingHistory): void {
  for (const [key, day] of Object.entries(from.days)) {
    const target = into.days[key];
    if (!target) {
      into.days[key] = day;
      continue;
    }
    target.typed += day.typed;
    target.pasted += day.pasted;
    target.imported += day.imported;
    target.removed += day.removed;
    target.minutes += day.minutes;
    day.hours.forEach((value, hour) => (target.hours[hour] += value));
  }
}
