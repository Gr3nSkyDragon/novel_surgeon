import { t } from "../../../src/i18n";
import { FRAME, SAMPLE_RATE } from "../../../src/dictation/segmenter";

/** Gathers the audio thread's tiny blocks into frames, as the desktop does. */
const FRAME_READER = `registerProcessor("frames", class extends AudioWorkletProcessor {
  constructor() { super(); this.frame = new Float32Array(${FRAME}); this.at = 0; }
  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (let i = 0; i < input.length; i += 1) {
      this.frame[this.at++] = input[i];
      if (this.at === ${FRAME}) {
        this.port.postMessage(this.frame, [this.frame.buffer]);
        this.frame = new Float32Array(${FRAME});
        this.at = 0;
      }
    }
    return true;
  }
});`;

/** Opens the microphone and hands over its sound a frame at a time, until the returned function is called. */
export async function listen(onFrame: (frame: Float32Array) => void, onLost: () => void): Promise<() => void> {
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
  } catch (reason) {
    const name = reason instanceof DOMException ? reason.name : "";
    if (name === "NotAllowedError") throw new Error(t("Allow the microphone for Apprentice in the phone's settings."));
    throw new Error(t("Couldn't open the microphone. Another app may be using it."));
  }
  const quit = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const context = new AudioContext({ sampleRate: SAMPLE_RATE });
    const url = URL.createObjectURL(new Blob([FRAME_READER], { type: "text/javascript" }));
    await context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const reader = new AudioWorkletNode(context, "frames", { numberOfOutputs: 0 });
    reader.port.onmessage = (event: MessageEvent<Float32Array>) => onFrame(event.data);
    context.createMediaStreamSource(stream).connect(reader);
    await context.resume();
    stream.getAudioTracks()[0]?.addEventListener("ended", onLost);
    let open = true;
    return () => {
      if (!open) return;
      open = false;
      reader.port.onmessage = null;
      quit();
      void context.close();
    };
  } catch {
    quit();
    throw new Error(t("Couldn't read the microphone."));
  }
}
