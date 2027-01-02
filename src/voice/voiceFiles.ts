import { t } from "../i18n";
/** Each voice is a small file of its own beside the model, downloaded once and kept. */
export const SOURCE = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231";
export const KEPT = "novel-surgeon-voices-1";
const SIZE = 522_240;
const TRIES = 3;
export const addressOf = (voice: string) => `${SOURCE}/voices/${voice}.bin`;
export const megabytes = (count: number) => Math.max(1, Math.round((count * SIZE) / 1e6));

/** A voice's file: the kept one, or else downloaded, with another try or two if the connection drops. */
export async function voiceFile(voice: string): Promise<ArrayBuffer> {
  const address = addressOf(voice);
  const kept = await caches.open(KEPT).catch(() => null);
  const have = await (await kept?.match(address))?.arrayBuffer();
  if (have?.byteLength === SIZE) return have;
  for (let attempt = 1; ; attempt += 1) {
    try {
      const reply = await fetch(address);
      if (!reply.ok) throw new Error(String(reply.status));
      const bytes = await reply.arrayBuffer();
      if (bytes.byteLength !== SIZE) throw new Error(t("cut short"));
      await kept?.put(address, new Response(bytes)).catch(() => {});
      return bytes;
    } catch {
      if (attempt >= TRIES) throw new Error(t("Couldn't download the voices. Check your connection."));
      await new Promise((done) => setTimeout(done, attempt * 700));
    }
  }
}
