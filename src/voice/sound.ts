/** Kokoro speaks 24,000 samples a second. */
export const VOICE_RATE = 24000;

/** Cuts the quiet off both ends (the pauses between lines are chosen on purpose), leaving a breath so no sound is clipped. */
export function trimSilence(samples: Float32Array, floor = 0.008): Float32Array {
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < floor) start += 1;
  while (end > start && Math.abs(samples[end - 1]) < floor) end -= 1;
  if (end <= start) return new Float32Array(0);
  const from = Math.max(0, start - VOICE_RATE * 0.03);
  const to = Math.min(samples.length, end + VOICE_RATE * 0.06);
  const cut = samples.slice(from, to);
  // Ease in and out, so the cut does not click.
  const ease = Math.min(120, cut.length >> 1);
  for (let at = 0; at < ease; at += 1) {
    cut[at] *= at / ease;
    cut[cut.length - 1 - at] *= at / ease;
  }
  return cut;
}
