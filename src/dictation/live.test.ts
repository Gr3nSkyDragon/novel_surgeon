import { describe, expect, it, vi } from "vitest";
import { typedAround, withLive } from "./liveText";
import { Phrases } from "./phrases";
import { FRAME } from "./segmenter";

const frames = (seconds: number, level: number) => Array.from({ length: Math.round((seconds * 16000) / FRAME) }, () => new Float32Array(FRAME).fill(level));

/** Speaks to it at real speed; the "model" hears one word for each half second of sound and takes `takes` ms. */
async function speak(sound: Float32Array[], live: boolean, takes = 200, stop = true) {
  vi.useFakeTimers();
  const events: string[] = [];
  let calls = 0;
  let busy = Promise.resolve();
  const write = (samples: Float32Array) => {
    calls += 1;
    const words = samples.filter((sample) => sample > 0.05).length / 8000;
    const done = busy.then(() => new Promise<void>((resolve) => setTimeout(resolve, takes)));
    busy = done;
    return done.then(() => `${Array.from({ length: Math.round(words) }, (_, at) => `w${at + 1}`).join(" ")}.`);
  };
  const phrases = new Phrases(write, { live: (text) => events.push(`~${text}`), text: (text) => events.push(text), waiting: () => {}, failed: () => events.push("failed") }, live);
  for (const frame of sound) {
    phrases.hear(frame);
    await vi.advanceTimersByTimeAsync(64);
  }
  if (stop) phrases.end();
  await vi.advanceTimersByTimeAsync(5000);
  vi.useRealTimers();
  return { events, calls };
}

describe("words while they are being said", () => {
  const talk = [...frames(0.5, 0), ...frames(4, 0.2), ...frames(1.5, 0), ...frames(2, 0.2), ...frames(1.5, 0)];

  it("grow as the phrase does, then give way to the finished phrase", async () => {
    const { events } = await speak(talk, true);
    const first = events.indexOf("w1 w2 w3 w4 w5 w6 w7 w8.");
    expect(first).toBeGreaterThan(3);
    expect(events[0]).toBe("~w1");
    expect(events[first + 1]).toBe("~");
    expect(events.filter((event) => !event.startsWith("~"))).toEqual(["w1 w2 w3 w4 w5 w6 w7 w8.", "w1 w2 w3 w4."]);
    expect(events.at(-1)).toBe("~");
  });

  it("come out the same, once each, with the setting off or on a slow machine", async () => {
    const said = ["w1 w2 w3 w4 w5 w6 w7 w8.", "w1 w2 w3 w4."];
    const off = await speak(talk, false);
    expect(off.events.filter((event) => event !== "~")).toEqual(said);
    expect(off.calls).toBe(2);
    const slow = await speak(talk, true, 2500);
    expect(slow.events.filter((event) => !event.startsWith("~"))).toEqual(said);
  });

  it("don't stutter when the model does", async () => {
    vi.useFakeTimers();
    const shown: string[] = [];
    const phrases = new Phrases(async () => "The crossing. The crossing.", { live: (text) => shown.push(text), text: () => {}, waiting: () => {}, failed: () => {} }, true);
    frames(1, 0.2).forEach((frame) => phrases.hear(frame));
    await vi.advanceTimersByTimeAsync(100);
    vi.useRealTimers();
    expect(shown).toEqual(["The crossing"]);
  });

  it("keep what was said when dictation is stopped mid-word", async () => {
    const { events } = await speak(frames(2, 0.2), true);
    expect(events.filter((event) => !event.startsWith("~"))).toEqual(["w1 w2 w3 w4."]);
  });
});

describe("showing them in a text", () => {
  it("puts them at the cursor", () => {
    expect(withLive("One two", "and more", { from: 3, to: 3 }).value).toBe("One and more two");
    expect(withLive("", "Hello").value).toBe("Hello");
    expect(withLive("End.", "\n\nNew").value).toBe("End.\n\nNew");
  });

  it("keeps typing before and after them, and never loses the text", () => {
    const text = "One two";
    const shown = withLive(text, "and more", { from: 3, to: 3 });
    expect(typedAround(shown, "One! and more two")).toEqual({ text: "One! two", spot: { from: 4, to: 4 } });
    expect(typedAround(shown, "One and more two three")?.text).toBe("One two three");
    expect(typedAround(shown, "One and mre two")).toBeNull();
    expect(typedAround(withLive("Mid|word", "x", { from: 4, to: 4 }), "Mid| x words")?.text).toBe("Mid|words");
  });
});
