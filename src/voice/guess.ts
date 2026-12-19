/**
 * Guesses how to say a word that is not in the dictionary, such as an invented
 * name. This runs the tiny model that comes with Kokoro's own pronunciation
 * library (see public/voice/README.md): one layer to read the letters, one to
 * write the sounds, small enough to work out in plain numbers.
 */
type Part = { data: Float32Array; shape: number[] };
/** Rows of numbers: `count` rows, each as wide as the model. */
type Rows = { data: Float32Array; count: number };

const START = 1;
const END = 2;
const UNKNOWN = 3;
/** Positions 0 and 1 are unused in this kind of model. */
const SKIP = 2;
const LONGEST = 60;

export function loadGuesser(file: ArrayBuffer): (word: string) => string {
  const bytes = new Uint8Array(file);
  const split = bytes.indexOf(10);
  const about = JSON.parse(new TextDecoder().decode(bytes.subarray(0, split))) as { letters: string; phonemes: string; width: number; parts: Record<string, [number, number[]]> };
  const numbers = new Uint16Array(file.slice(split + 1));
  const width = about.width;
  const part = (name: string): Part => {
    const [offset, shape] = about.parts[name];
    const data = new Float32Array(shape.reduce((product, side) => product * side, 1));
    for (let at = 0; at < data.length; at += 1) data[at] = half(numbers[offset + at]);
    return { data, shape };
  };
  const linear = (name: string) => ({ weight: part(`${name}.weight`), bias: part(`${name}.bias`) });
  const attention = (name: string) => ({ q: linear(`${name}.q_proj`), k: linear(`${name}.k_proj`), v: linear(`${name}.v_proj`), out: linear(`${name}.out_proj`) });
  const side = (name: string) => ({
    places: part(`${name}.embed_positions.weight`),
    entry: linear(`${name}.layernorm_embedding`),
    self: attention(`${name}.layers.0.self_attn`),
    selfNorm: linear(`${name}.layers.0.self_attn_layer_norm`),
    grow: linear(`${name}.layers.0.fc1`),
    shrink: linear(`${name}.layers.0.fc2`),
    last: linear(`${name}.layers.0.final_layer_norm`),
  });
  const table = part("shared.weight");
  const bias = part("final_logits_bias");
  const reader = side("encoder");
  const writer = { ...side("decoder"), cross: attention("decoder.layers.0.encoder_attn"), crossNorm: linear("decoder.layers.0.encoder_attn_layer_norm") };

  const embed = (ids: number[], places: Part, entry: Linear): Rows => {
    const data = new Float32Array(ids.length * width);
    ids.forEach((id, row) => {
      for (let at = 0; at < width; at += 1) data[row * width + at] = table.data[id * width + at] + places.data[(row + SKIP) * width + at];
    });
    return normalize({ data, count: ids.length }, entry);
  };
  const think = (rows: Rows, grow: Linear, shrink: Linear, norm: Linear) => {
    const wide = apply(rows, grow);
    for (let at = 0; at < wide.data.length; at += 1) wide.data[at] = gelu(wide.data[at]);
    return normalize(add(rows, apply(wide, shrink)), norm);
  };

  const read = (word: string): Rows => {
    const ids = [START, ...[...word].slice(0, LONGEST).map((letter) => {
      const at = about.letters.indexOf(letter, UNKNOWN + 1);
      return at < 0 ? UNKNOWN : at;
    }), END];
    const rows = embed(ids, reader.places, reader.entry);
    return think(normalize(add(rows, attend(rows, rows, reader.self)), reader.selfNorm), reader.grow, reader.shrink, reader.last);
  };

  const known = new Map<string, string>();
  return (word) => {
    const before = known.get(word);
    if (before !== undefined) return before;
    const letters = read(word);
    // It was taught to write the start mark itself before the first sound.
    const ids = [START, START];
    while (ids.length < LONGEST) {
      // With a single layer, only the newest row has to be worked out each time.
      const soFar = embed(ids, writer.places, writer.entry);
      let rows: Rows = { data: soFar.data.slice(-width), count: 1 };
      rows = normalize(add(rows, attend(rows, soFar, writer.self)), writer.selfNorm);
      rows = normalize(add(rows, attend(rows, letters, writer.cross)), writer.crossNorm);
      const last = think(rows, writer.grow, writer.shrink, writer.last).data;
      let best = END;
      let score = -Infinity;
      for (let id = END; id < table.shape[0]; id += 1) {
        let sum = bias.data[id];
        for (let at = 0; at < width; at += 1) sum += last[at] * table.data[id * width + at];
        if (sum > score) [best, score] = [id, sum];
      }
      if (best === END) break;
      ids.push(best);
    }
    const said = ids.slice(2).map((id) => (id > UNKNOWN ? about.phonemes[id] : "")).join("");
    known.set(word, said);
    return said;
  };

  type Linear = { weight: Part; bias: Part };

  function apply(rows: Rows, { weight, bias: shift }: Linear): Rows {
    const [out, into] = weight.shape;
    const data = new Float32Array(rows.count * out);
    for (let row = 0; row < rows.count; row += 1) {
      for (let to = 0; to < out; to += 1) {
        let sum = shift.data[to];
        for (let from = 0; from < into; from += 1) sum += rows.data[row * into + from] * weight.data[to * into + from];
        data[row * out + to] = sum;
      }
    }
    return { data, count: rows.count };
  }

  function attend(rows: Rows, source: Rows, { q, k, v, out }: ReturnType<typeof attention>): Rows {
    const [asks, keys, values] = [apply(rows, q), apply(source, k), apply(source, v)];
    const data = new Float32Array(rows.count * width);
    for (let row = 0; row < rows.count; row += 1) {
      const scores = new Float64Array(source.count);
      for (let to = 0; to < source.count; to += 1) {
        for (let at = 0; at < width; at += 1) scores[to] += asks.data[row * width + at] * keys.data[to * width + at];
        scores[to] /= Math.sqrt(width);
      }
      const most = Math.max(...scores);
      let total = 0;
      for (let to = 0; to < source.count; to += 1) total += scores[to] = Math.exp(scores[to] - most);
      for (let to = 0; to < source.count; to += 1) for (let at = 0; at < width; at += 1) data[row * width + at] += (scores[to] / total) * values.data[to * width + at];
    }
    return apply({ data, count: rows.count }, out);
  }

  function normalize(rows: Rows, { weight, bias: shift }: Linear): Rows {
    const data = new Float32Array(rows.data.length);
    for (let start = 0; start < data.length; start += width) {
      let mean = 0;
      for (let at = 0; at < width; at += 1) mean += rows.data[start + at] / width;
      let spread = 0;
      for (let at = 0; at < width; at += 1) spread += (rows.data[start + at] - mean) ** 2 / width;
      const scale = 1 / Math.sqrt(spread + 1e-5);
      for (let at = 0; at < width; at += 1) data[start + at] = (rows.data[start + at] - mean) * scale * weight.data[at] + shift.data[at];
    }
    return { data, count: rows.count };
  }
}

function add(left: Rows, right: Rows): Rows {
  return { data: left.data.map((value, at) => value + right.data[at]), count: left.count };
}

/** The smooth step x·Φ(x), with the error function to seven places. */
function gelu(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return (x * (1 + Math.sign(x) * erf)) / 2;
}

/** A 16-bit float as an ordinary number. */
function half(bits: number): number {
  const sign = bits & 0x8000 ? -1 : 1;
  const exponent = (bits >> 10) & 31;
  const fraction = bits & 1023;
  return exponent === 0 ? sign * fraction * 2 ** -24 : sign * (1 + fraction / 1024) * 2 ** (exponent - 15);
}
