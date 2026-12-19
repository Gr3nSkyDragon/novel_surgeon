import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from "@huggingface/transformers";

/**
 * Speech to text with OpenAI's Whisper, run on this computer. Only the model
 * itself is ever downloaded (once, then kept); audio and words go nowhere.
 */
const MODEL = "onnx-community/whisper-base.en";
/** Roughly what the model's files add up to, so progress is honest before every file has been asked for. */
const DOWNLOAD_SIZE = 79_000_000;
const REVISION = "51eefc0af78b103839eda9e7e4f4186acc6517fe";

export type DictationRequest = { type: "load" } | { type: "phrase"; id: number; samples: Float32Array };
export type DictationReply =
  | { type: "progress"; done: number }
  | { type: "ready" }
  | { type: "failed"; message: string }
  | { type: "text"; id: number; text: string; error?: string };

// The runtime ships with the app instead of coming from a CDN.
env.useWasmCache = false;
env.backends.onnx.wasm!.wasmPaths = {
  mjs: new URL("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs", import.meta.url).href,
  wasm: new URL("../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm", import.meta.url).href,
};
// Threads need a cross-origin isolated page; leave a couple of cores for the desk itself.
env.backends.onnx.wasm!.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, navigator.hardwareConcurrency - 2)) : 1;

const reply = (message: DictationReply) => self.postMessage(message);

let loading: Promise<AutomaticSpeechRecognitionPipeline> | null = null;

function load(): Promise<AutomaticSpeechRecognitionPipeline> {
  if (loading) return loading;
  const files = new Map<string, number>();
  const started = pipeline("automatic-speech-recognition", MODEL, {
    revision: REVISION,
    device: "wasm",
    dtype: "q8",
    progress_callback: (event) => {
      if (event.status !== "progress") return;
      files.set(event.file, event.loaded);
      let loaded = 0;
      for (const size of files.values()) loaded += size;
      reply({ type: "progress", done: Math.min(1, loaded / DOWNLOAD_SIZE) });
    },
  });
  loading = started;
  // A failed download can be tried again.
  started.catch(() => {
    loading = null;
  });
  return started;
}

// One phrase at a time, so the words come back in the order they were said.
let queue: Promise<void> = Promise.resolve();

self.onmessage = (event: MessageEvent<DictationRequest>) => {
  const request = event.data;
  if (request.type === "load") {
    load().then(
      () => reply({ type: "ready" }),
      (reason: unknown) => reply({ type: "failed", message: reason instanceof Error ? reason.message : String(reason) }),
    );
    return;
  }
  queue = queue.then(async () => {
    try {
      const listen = await load();
      const result = await listen(request.samples);
      reply({ type: "text", id: request.id, text: (Array.isArray(result) ? result.map((part) => part.text).join(" ") : result.text) ?? "" });
    } catch (reason) {
      reply({ type: "text", id: request.id, text: "", error: reason instanceof Error ? reason.message : String(reason) });
    }
  });
};
