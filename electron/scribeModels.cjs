/* The models that read handwritten pages. `memory` is what the computer should have for it to be comfortable. */
const from = (repo, commit, name, size, sum) => ({ name, url: `https://huggingface.co/${repo}/resolve/${commit}/${name}`, size, sum });
const glm = (name, size, sum) => from("ggml-org/GLM-OCR-GGUF", "65a42de1148dbed2297e922b5dbc7d9b70c36578", name, size, sum);
const qwen = (name, size, sum) => from("unsloth/Qwen3.5-9B-GGUF", "3885219b6810b007914f3a7950a8d1b469d598a5", name, size, sum);
const xiaomi = (name, size, sum) => from("prithivMLmods/Xiaomi-OCR-0-GGUF", "56526c91071fc46988e9083bd6aa4c673e5b473d", name, size, sum);
const PLAIN = "Transcribe this handwritten notebook page exactly as written. Keep the line breaks. Keep names, unusual words and marks such as & and - as they are written. Output only the transcription.";

module.exports = {
  /** Xiaomi-OCR-0 (Apache 2.0). Reads a page in a third of the time GLM-OCR takes, nearly as well, but seldom keeps the lines apart. */
  light: {
    ask: PLAIN,
    context: 8192,
    memory: 4e9,
    files: [
      xiaomi("Xiaomi-OCR-0.Q4_K_M.gguf", 547314592, "16bcfbc24ae5e4d7d095da8b0dabe384a43c1f60a4904510f7a23ee9264e0534"),
      xiaomi("Xiaomi-OCR-0.mmproj-q8_0.gguf", 115923904, "f856902427a756a9779f8fbd6cc195af6f8836ba1ad3f197c5dc8de31b9abdd0"),
    ],
  },
  /** GLM-OCR (MIT), the one the phone uses. */
  quick: {
    ask: "Text Recognition:",
    context: 8192,
    memory: 6e9,
    files: [
      glm("GLM-OCR-Q8_0.gguf", 950433408, "45bc244a6446aff850521dc41f18bc8d7105ad5f0c2c8c28af04e7cc4f4d50b1"),
      glm("mmproj-GLM-OCR-Q8_0.gguf", 484403648, "9c4b58e33e316ed142eb5dcb41abec3844d3e6e5dc361ffb782c3fa9d175141f"),
    ],
  },
  /** Qwen3.5 9B (Apache 2.0). It understands what it reads, so it guesses a hard word from the ones around it. */
  careful: {
    ask: PLAIN,
    context: 8192,
    memory: 15e9,
    files: [
      qwen("Qwen3.5-9B-Q4_K_M.gguf", 5680522464, "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8"),
      qwen("mmproj-F16.gguf", 918166080, "f70dc3509053962b0d0d3ee8a7eacebf5d60aa560cad78254ae8698516ae029f"),
    ],
  },
};
