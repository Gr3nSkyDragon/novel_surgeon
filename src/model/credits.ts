/** Whose work Novel Surgeon is built on. Shown in Settings > Credits; the README lists the same. */
export type Credit = { name: string; by: string; href: string; what: string; terms?: string };

export const CREDITS: { title: string; hint?: string; items: Credit[] }[] = [
  {
    title: "Line notes",
    items: [{ name: "Blue Pencil", by: "David Condrey, WritersLogic", href: "https://github.com/writerslogic/bluepencil", what: "Finds the repetition, filter words and rhythm that Insights and the line notes show.", terms: "Apache 2.0" }],
  },
  {
    title: "Voices",
    hint: "All of it runs on this computer.",
    items: [
      { name: "Kokoro-82M", by: "hexgrad", href: "https://huggingface.co/hexgrad/Kokoro-82M", what: "The voices that read aloud and make audiobooks, as converted by onnx-community.", terms: "Apache 2.0" },
      { name: "misaki", by: "hexgrad", href: "https://github.com/hexgrad/misaki", what: "How words are pronounced.", terms: "Apache 2.0" },
      { name: "CMU Pronouncing Dictionary", by: "Carnegie Mellon University", href: "https://github.com/cmusphinx/cmudict", what: "How names are pronounced.", terms: "BSD style" },
      { name: "graphemes_to_phonemes", by: "Peter Reid", href: "https://huggingface.co/PeterReid/graphemes_to_phonemes_en_us", what: "Guesses how unfamiliar words are said.", terms: "Apache 2.0" },
      { name: "LAME", by: "the LAME project, compiled by wasm-media-encoders", href: "https://github.com/arseneyr/wasm-media-encoders", what: "Makes the MP3s.", terms: "LGPL 2.0, MIT" },
      { name: "Whisper", by: "OpenAI", href: "https://github.com/openai/whisper", what: "Turns dictation into words.", terms: "MIT" },
    ],
  },
  {
    title: "Thesaurus",
    items: [{ name: "WordNet 3.1", by: "Princeton University", href: "https://wordnet.princeton.edu", what: "The other words and their meanings.", terms: "WordNet License" }],
  },
  {
    title: "Screenplays",
    items: [
      { name: "Courier Prime", by: "Alan Dague-Greene for Quote-Unquote Apps", href: "https://quoteunquoteapps.com/courierprime/", what: "The typeface scripts are written and printed in.", terms: "SIL Open Font License 1.1" },
      { name: "pdf.js", by: "Mozilla", href: "https://github.com/mozilla/pdf.js", what: "Reads the words out of a script that comes as a PDF.", terms: "Apache 2.0" },
      { name: "Fountain", by: "John August, Nima Yousefi, Stu Maschwitz and others", href: "https://fountain.io", what: "The plain text format scripts are saved in." },
    ],
  },
  {
    title: "Inspiration",
    hint: "Writing apps that shaped this one. None of their code is in it.",
    items: [
      { name: "NEO", by: "Hugh Howey", href: "https://github.com/hughhowey/neo", what: "A word processor made for novels. Poetry here works the way it does there, and the screenplay pages follow its lead." },
      { name: "BYOK Studio", by: "BYOK", href: "https://byok.io/studio", what: "A writing studio for drafting and planning." },
      { name: "StoryLine", by: "Jan Sandström", href: "https://github.com/PixeroJan/obsidian-storyline", what: "A planning plugin for Obsidian, behind the ideas of the Plot Grid, Plotlines, the Timeline and the Story Bible." },
    ],
  },
];
