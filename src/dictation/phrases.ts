import { FRAME, Segmenter } from "./segmenter";
import { speechToText } from "./speech";

/** New speech worth another look while someone is talking (half a second). */
const MORE = 8;
/** A silence this long probably ends the phrase, so what is heard then can stand as its final words. */
const SETTLED = 4;
/** Between looks, at least this long, and at least half as long as the last one took, so a slow machine keeps up. */
const REST = 400;

/** Given half a sentence, the model likes to make up an ending, or say it all twice. */
function guess(text: string): string {
  return text
    // The start of "[music]" or "*wind*".
    .replace(/\s*[[(*][^\])*]*$/, "")
    .replace(/^(.{4,}?)[\s,.]+\1(?:[\s,.]+\S{1,3})?[.,]*$/i, "$1")
    .replace(/(?:\.+|[,;:!?…-])$/, "");
}

type Look = { voiced: number; settled: boolean; words: Promise<string> };
type Hooks = {
  /** The words of the phrase being said, so far. They may still change. "" once they are written down. */
  live: (text: string) => void;
  /** A finished phrase. */
  text: (text: string) => void;
  /** Phrases said but not written down yet. */
  waiting: (count: number) => void;
  failed: () => void;
};

/**
 * Turns sound into words, a phrase at a time. With `live`, the phrase being
 * said is also written down again and again as it grows, so its words show
 * while the speaker is still talking.
 */
export class Phrases {
  private segmenter = new Segmenter();
  private look: Look | null = null;
  private looking = false;
  private rested = 0;
  private waiting = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private write: (sound: Float32Array) => Promise<string>,
    private on: Hooks,
    private live: boolean,
    private mend: (heard: string) => string = (heard) => heard,
  ) {}

  hear(frame: Float32Array): void {
    const { voiced, frames } = this.segmenter;
    const phrase = this.segmenter.push(frame);
    if (phrase) this.finish(phrase, phrase.length === (frames + 1) * FRAME ? voiced : -1);
    else if (this.live) this.glance();
  }

  /** The speaker stopped: whatever was being said is a phrase too. */
  end(): void {
    const { voiced } = this.segmenter;
    const phrase = this.segmenter.flush();
    if (phrase) this.finish(phrase, voiced);
    else if (this.waiting === 0) this.on.live("");
  }

  private glance(): void {
    if (this.looking || this.waiting > 0) return;
    const { voiced, quiet } = this.segmenter;
    const settled = quiet >= SETTLED;
    const last = this.look;
    if (settled ? last?.settled && last.voiced === voiced : voiced - (last?.voiced ?? 0) < MORE || performance.now() < this.rested) return;
    const sound = this.segmenter.soFar();
    if (!sound) return;
    this.looking = true;
    const began = performance.now();
    const look: Look = { voiced, settled, words: this.write(sound) };
    this.look = look;
    look.words
      .then((heard) => {
        const text = speechToText(this.mend(heard));
        if (this.look === look) this.on.live(settled ? text : guess(text));
      })
      // The finished phrase gets its own try, and says so if it fails.
      .catch(() => this.look === look && (this.look = null))
      .finally(() => {
        this.looking = false;
        const now = performance.now();
        this.rested = now + Math.max(REST, (now - began) / 2);
      });
  }

  private finish(sound: Float32Array, voiced: number): void {
    const { look } = this;
    // Nothing was said since the last look, so its words are the final ones.
    const words = look?.settled && look.voiced === voiced ? look.words : this.write(sound);
    this.on.waiting((this.waiting += 1));
    this.queue = this.queue
      .then(() => words)
      .then((heard) => {
        const text = speechToText(this.mend(heard));
        if (text) this.on.text(text);
      })
      .catch(() => this.on.failed())
      .then(() => {
        this.look = null;
        this.on.live("");
        this.on.waiting((this.waiting -= 1));
      });
    // Handled above, in its turn.
    words.catch(() => {});
  }
}
