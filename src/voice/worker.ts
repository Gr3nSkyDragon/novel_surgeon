import type * as Ort from "onnxruntime-web";
// The whole runtime, graphics card included. The bare name leads to the smaller one dictation uses (see vite.config.ts).
// @ts-expect-error A path into the package has no types of its own.
import * as runtime from "../../node_modules/onnxruntime-web/dist/ort.webgpu.min.mjs";
import { loadGuesser } from "./guess";
import { modelBytes } from "./modelFile";
import { Pronouncer, type Respelling } from "./pronounce";
import { trimSilence } from "./sound";
import { voiceAccent } from "./voices";

/**
 * Text to speech with Kokoro (Apache 2.0), run on this computer. Only the
 * model and its voices are ever downloaded (once, then kept); the manuscript
 * goes nowhere.
 */
const ort = runtime as typeof Ort;
const SOURCE = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231";
const MODEL = { address: `${SOURCE}/onnx/model.onnx`, name: "kokoro-v1.0.onnx", size: 325_532_232, sum: "8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb" };
const VOICES = "novel-surgeon-voices-1";
/** A voice file holds one style for each length of text, up to this many sounds. */
const MOST_SOUNDS = 509;
const STYLE = 256;

/** gpu: the graphics card. cpu: the processor. */
export type Engine = "gpu" | "cpu";
export type VoiceRequest =
  | { type: "load"; pages: string; engine: Engine | null }
  | { type: "say"; id: number; text: string; voice: string; speed: number; own: Respelling[] }
  | { type: "unsure"; pages: string; id: number; text: string; voice: string };
export type VoiceReply =
  | { type: "progress"; done: number }
  | { type: "ready"; engine: Engine }
  | { type: "failed"; message: string }
  | { type: "said"; id: number; samples: Float32Array }
  | { type: "unsure"; id: number; words: string[] }
  | { type: "lost"; id: number; message: string };

ort.env.wasm.wasmPaths = {
  mjs: new URL("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs", import.meta.url).href,
  wasm: new URL("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm", import.meta.url).href,
};
// Leave a couple of cores for the desk itself.
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, navigator.hardwareConcurrency - 2)) : 1;
ort.env.logLevel = "error";

const reply = (message: VoiceReply, transfer: Transferable[] = []) => self.postMessage(message, { transfer });
const reason = (problem: unknown) => (problem instanceof Error ? problem.message : String(problem));

/** Kokoro's alphabet: each sound's number. */
let alphabet = new Map<string, number>();
let pages = "/";
let session: Ort.InferenceSession | null = null;
let engine: Engine = "cpu";
let model: (() => Promise<ArrayBuffer>) | null = null;
const styles = new Map<string, Promise<Float32Array>>();
const readers = new Map<string, Promise<Pronouncer>>();

async function start(wanted: Engine | null): Promise<void> {
  alphabet = new Map(Object.entries((await (await fetch(`${pages}voice/alphabet.json`)).json()) as Record<string, number>));
  let progress = true;
  model = () => modelBytes(MODEL, (done) => progress && reply({ type: "progress", done }));
  const bytes = await model();
  progress = false;
  const open = (on: Engine) => ort.InferenceSession.create(bytes, { executionProviders: [on === "gpu" ? "webgpu" : "wasm"] });
  if (wanted) {
    try {
      session = await open(wanted);
      engine = wanted;
      await run(TRIAL, "af_heart", 1);
      return;
    } catch {
      // The graphics card may have changed since last time: choose again.
      await close();
    }
  }
  // Time a line on each, and keep the quicker. The first on a graphics card is always slow, so it does not count.
  const speeds: { on: Engine; pace: number }[] = [];
  for (const on of ["gpu", "cpu"] as const) {
    if (on === "gpu" && !("gpu" in navigator && (await (navigator.gpu as { requestAdapter(): Promise<unknown> }).requestAdapter().catch(() => null)))) continue;
    try {
      session = await open(on);
      await run(TRIAL, "af_heart", 1);
      const from = performance.now();
      const sound = await run(TRIAL, "af_heart", 1);
      const pace = (sound.length / 24) / (performance.now() - from);
      // Some graphics drivers give back noise or nothing.
      if (!sounds(sound)) throw new Error("Nothing was heard.");
      speeds.push({ on, pace });
      engine = on;
      if (on === "gpu" && pace > 4) return;
    } catch (problem) {
      await close();
      if (on === "cpu" && speeds.length === 0) throw problem;
    }
    if (on === "gpu") await close();
  }
  const best = speeds.reduce((left, right) => (right.pace > left.pace ? right : left));
  if (session && engine === best.on) return;
  await close();
  session = await open(best.on);
  engine = best.on;
}

const TRIAL = "ðə ɹˈɪvəɹ wʌz kˈOld, ænd ðə ɹˈɪvəɹ kˈɛpt ðə kˈOld lˈɔŋ ˈæftəɹ ðə sˈʌn hæd ɡˈɔn.";

async function close(): Promise<void> {
  const old = session;
  session = null;
  await old?.release().catch(() => {});
}

function sounds(samples: Float32Array): boolean {
  let peak = 0;
  for (const sample of samples) {
    if (!Number.isFinite(sample)) return false;
    peak = Math.max(peak, Math.abs(sample));
  }
  return peak > 0.02 && peak < 4;
}

function style(voice: string): Promise<Float32Array> {
  let found = styles.get(voice);
  if (!found) {
    found = (async () => {
      const address = `${SOURCE}/voices/${voice}.bin`;
      const kept = await caches.open(VOICES).catch(() => null);
      let file = await kept?.match(address);
      if (!file) {
        file = await fetch(address);
        if (!file.ok) throw new Error("This voice could not be downloaded.");
        await kept?.put(address, file.clone()).catch(() => {});
      }
      return new Float32Array(await file.arrayBuffer());
    })();
    styles.set(voice, found);
    found.catch(() => styles.delete(voice));
  }
  return found;
}

function reader(voice: string): Promise<Pronouncer> {
  const accent = voiceAccent(voice);
  let found = readers.get(accent);
  if (!found) {
    found = (async () => {
      const [words, guesses] = await Promise.all([fetch(`${pages}voice/${accent}.txt`), fetch(`${pages}voice/${accent}.bin`)]);
      return new Pronouncer(accent, await words.text(), loadGuesser(await guesses.arrayBuffer()));
    })();
    readers.set(accent, found);
    found.catch(() => readers.delete(accent));
  }
  return found;
}

async function run(said: string, voice: string, speed: number): Promise<Float32Array> {
  if (!session) throw new Error("The voice is not ready.");
  const numbers = [...said].flatMap((sound) => alphabet.get(sound) ?? []).slice(0, MOST_SOUNDS);
  if (numbers.length === 0) return new Float32Array(0);
  const ids = [0, ...numbers, 0];
  const looks = await style(voice);
  const at = Math.min(numbers.length, looks.length / STYLE - 1) * STYLE;
  const result = await session.run({
    input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    style: new ort.Tensor("float32", looks.slice(at, at + STYLE), [1, STYLE]),
    speed: new ort.Tensor("float32", [speed], [1]),
  });
  const wave = Object.values(result)[0];
  const samples = (await wave.getData()) as Float32Array;
  return samples;
}

async function say(text: string, voice: string, speed: number, own: Respelling[]): Promise<Float32Array> {
  const words = await reader(voice);
  words.setOwn(own);
  const said = words.sounds(text);
  let samples: Float32Array;
  try {
    samples = await run(said, voice, speed);
    if (engine === "gpu" && said && !sounds(samples)) throw new Error("Nothing was heard.");
  } catch (problem) {
    if (engine !== "gpu" || !model) throw problem;
    // The graphics card was lost (sleep, a driver update): carry on with the processor.
    await close();
    session = await ort.InferenceSession.create(await model(), { executionProviders: ["wasm"] });
    engine = "cpu";
    samples = await run(said, voice, speed);
  }
  return trimSilence(samples);
}

let loading: Promise<void> | null = null;
let queue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<VoiceRequest>) => {
  const request = event.data;
  if (request.type === "load") {
    pages = request.pages;
    loading ??= start(request.engine);
    loading.then(
      () => reply({ type: "ready", engine }),
      (problem) => {
        loading = null;
        reply({ type: "failed", message: reason(problem) });
      },
    );
    return;
  }
  queue = queue.then(async () => {
    try {
      if (request.type === "unsure") {
        pages = request.pages;
        const words = await reader(request.voice);
        words.setOwn([]);
        reply({ type: "unsure", id: request.id, words: words.unsure(request.text) });
        return;
      }
      await loading;
      const samples = await say(request.text, request.voice, request.speed, request.own);
      reply({ type: "said", id: request.id, samples }, [samples.buffer]);
    } catch (problem) {
      reply({ type: "lost", id: request.id, message: reason(problem) });
    }
  });
};
