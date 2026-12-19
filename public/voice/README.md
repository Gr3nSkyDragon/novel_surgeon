# Reading aloud

What Read aloud and the MP3 export are built on. `us.*` is for the American
voices and `gb.*` for the British ones.

| What | Source | Terms |
|---|---|---|
| The voice itself (downloaded when first used, not kept here) | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) by hexgrad, as converted by [onnx-community](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) | [Apache 2.0](licenses/apache-2.0.txt) |
| `*.txt`: how words are said | [misaki](https://github.com/hexgrad/misaki) by hexgrad; the rules in `src/voice/pronounce.ts` are adapted from it too | [Apache 2.0](licenses/apache-2.0.txt) |
| `*.txt`: names misaki does not have, rewritten in its notation | [The CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict), Carnegie Mellon University | [BSD style](licenses/cmudict.txt) |
| `*.bin`: a small model that guesses how unknown words are said, stored at half the precision | [graphemes_to_phonemes_en_us](https://huggingface.co/PeterReid/graphemes_to_phonemes_en_us) and [en_gb](https://huggingface.co/PeterReid/graphemes_to_phonemes_en_gb) by Peter Reid | [Apache 2.0](licenses/apache-2.0.txt) |
| MP3 encoder | [LAME](https://lame.sourceforge.io), compiled by [wasm-media-encoders](https://github.com/arseneyr/wasm-media-encoders), which has the source and how to build it | [LGPL 2.0](licenses/lgpl-2.0.txt), [MIT](licenses/wasm-media-encoders.txt) |

`scripts/build_pronunciations.py` makes the `.txt` and `.bin` files.
`alphabet.json` numbers the sounds the way Kokoro expects them.
