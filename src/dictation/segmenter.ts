/** Audio is handled at the rate the speech model expects. */
export const SAMPLE_RATE = 16000;
/** Samples per frame (64 ms). */
export const FRAME = 1024;

const seconds = (value: number) => Math.round((value * SAMPLE_RATE) / FRAME);
/** Kept from just before speech starts, so first consonants are not clipped. */
const LEAD_IN = seconds(0.35);
/** A pause this long ends a phrase. */
const PAUSE = seconds(0.8);
/** Shorter blips are a cough or a chair, and make the model invent words. */
const MIN_VOICED = seconds(0.25);
/** The model hears at most 30 seconds at a time. */
const MAX_PHRASE = seconds(25);
const LOOK_BACK = seconds(5);
const QUIETEST = 0.006;

type Frame = { samples: Float32Array; level: number };

/**
 * Cuts a microphone stream into phrases at the speaker's pauses, so words can
 * appear while they are still talking. Feed it frames; it hands back a phrase
 * whenever one is finished.
 */
export class Segmenter {
  private lead: Frame[] = [];
  private phrase: Frame[] = [];
  /** Frames of silence since the last word, and of speech in this phrase. */
  quiet = 0;
  voiced = 0;
  private floor = QUIETEST / 3;

  push(samples: Float32Array): Float32Array | null {
    const frame = { samples, level: loudness(samples) };
    const speaking = frame.level > Math.max(QUIETEST, this.floor * 3);
    if (!speaking) this.floor += (frame.level - this.floor) * 0.05;

    if (this.phrase.length === 0) {
      if (!speaking) {
        this.lead = [...this.lead, frame].slice(-LEAD_IN);
        return null;
      }
      this.phrase = [...this.lead, frame];
      this.lead = [];
      this.voiced = 1;
      this.quiet = 0;
      return null;
    }

    this.phrase.push(frame);
    if (speaking) {
      this.voiced += 1;
      this.quiet = 0;
    } else {
      this.quiet += 1;
    }
    if (this.quiet >= PAUSE) return this.flush();
    if (this.phrase.length >= MAX_PHRASE) return this.splitAtQuietest();
    return null;
  }

  get frames(): number {
    return this.phrase.length;
  }

  /** The phrase being said, up to now, once there is enough of it to be words. */
  soFar(): Float32Array | null {
    return this.voiced >= MIN_VOICED ? join(this.phrase) : null;
  }

  /** Whatever is being said right now, when the speaker stops dictating. */
  flush(): Float32Array | null {
    const { phrase, voiced } = this;
    this.phrase = [];
    this.lead = [];
    this.voiced = 0;
    this.quiet = 0;
    return voiced >= MIN_VOICED ? join(phrase) : null;
  }

  /** Nobody paused for 25 seconds: cut at the softest recent moment, not mid-word. */
  private splitAtQuietest(): Float32Array {
    let cut = this.phrase.length - 1;
    for (let index = this.phrase.length - LOOK_BACK; index < this.phrase.length; index += 1) {
      if (this.phrase[index].level < this.phrase[cut].level) cut = index;
    }
    const done = this.phrase.slice(0, cut + 1);
    this.phrase = this.phrase.slice(cut + 1);
    this.voiced = this.phrase.length;
    this.quiet = 0;
    return join(done);
  }
}

export function loudness(samples: Float32Array): number {
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  return Math.sqrt(sum / Math.max(1, samples.length));
}

function join(frames: Frame[]): Float32Array {
  const joined = new Float32Array(frames.reduce((sum, frame) => sum + frame.samples.length, 0));
  let at = 0;
  for (const frame of frames) {
    joined.set(frame.samples, at);
    at += frame.samples.length;
  }
  return joined;
}
