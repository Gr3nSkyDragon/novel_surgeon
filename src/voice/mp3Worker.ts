import { createMp3Encoder } from "wasm-media-encoders";
import { join } from "./id3";
import { VOICE_RATE } from "./sound";

/** Packs lines of speech into an MP3, away from the page so typing stays smooth. */
export const BITRATE = 64;
export type Mp3Request = { type: "add"; samples: Float32Array; pause: number } | { type: "finish" };

const encoder = createMp3Encoder().then((made) => {
  made.configure({ sampleRate: VOICE_RATE, channels: 1, bitrate: BITRATE, outputSampleRate: VOICE_RATE });
  return made;
});
let parts: Uint8Array[] = [];
let queue: Promise<void> = Promise.resolve();

self.onmessage = ({ data: request }: MessageEvent<Mp3Request>) => {
  queue = queue.then(async () => {
    const mp3 = await encoder;
    if (request.type === "finish") {
      parts.push(mp3.finalize().slice());
      const bytes = join(parts);
      // Counted from the file itself, encoder's padding included, so chapter marks stay exact.
      self.postMessage({ bytes, seconds: bytes.length / (BITRATE * 125) }, { transfer: [bytes.buffer] });
      parts = [];
      mp3.configure({ sampleRate: VOICE_RATE, channels: 1, bitrate: BITRATE, outputSampleRate: VOICE_RATE });
      return;
    }
    const sound = new Float32Array(request.samples.length + Math.round(request.pause * VOICE_RATE));
    sound.set(request.samples);
    // The encoder hands back its own memory each time, so it has to be copied.
    parts.push(mp3.encode([sound]).slice());
  });
  queue.catch((reason) => self.postMessage({ error: String(reason) }));
};
