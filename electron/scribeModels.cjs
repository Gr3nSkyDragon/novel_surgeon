/* The models that read handwritten pages. `memory` is what the computer should have for it to be comfortable. */
const from = (repo, commit, name, size, sum) => ({ name, url: `https://huggingface.co/${repo}/resolve/${commit}/${name}`, size, sum });
const glm = (name, size, sum) => from("ggml-org/GLM-OCR-GGUF", "65a42de1148dbed2297e922b5dbc7d9b70c36578", name, size, sum);
const qwen = (name, size, sum) => from("unsloth/Qwen3.5-9B-GGUF", "3885219b6810b007914f3a7950a8d1b469d598a5", name, size, sum);

module.exports = {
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
    ask: "Transcribe this handwritten notebook page exactly as written. Keep the line breaks. Keep names, unusual words and marks such as & and - as they are written. Output only the transcription.",
    context: 8192,
    memory: 15e9,
    files: [
      qwen("Qwen3.5-9B-Q4_K_M.gguf", 5680522464, "03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8"),
      qwen("mmproj-F16.gguf", 918166080, "f70dc3509053962b0d0d3ee8a7eacebf5d60aa560cad78254ae8698516ae029f"),
    ],
  },
};
