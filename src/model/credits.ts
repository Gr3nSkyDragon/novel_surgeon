/** Whose work Novel Surgeon is built on. Shown in Settings > Credits; the README lists the same. */
export type Credit = { name: string; by: string; href: string; what: string; terms?: string };

export const CREDITS: { title: string; hint?: string; items: Credit[] }[] = [
  {
    title: "Line notes",
    items: [
      { name: "Blue Pencil", by: "David Condrey, WritersLogic", href: "https://github.com/writerslogic/bluepencil", what: "Finds the repetition, filter words and rhythm that Insights and the line notes show.", terms: "Apache 2.0" },
      { name: "Harper", by: "Elijah Potter and Automattic", href: "https://github.com/Automattic/harper", what: "Checks the grammar.", terms: "Apache 2.0" },
    ],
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
    title: "Scribe",
    hint: "All of it runs on this computer.",
    items: [
      { name: "llama.cpp", by: "Georgi Gerganov and the ggml authors", href: "https://github.com/ggml-org/llama.cpp", what: "The engine that runs the readers.", terms: "MIT" },
      { name: "Xiaomi-OCR-0", by: "Xiaomi", href: "https://huggingface.co/prithivMLmods/Xiaomi-OCR-0-GGUF", what: "The Light reader, as converted by prithivMLmods.", terms: "Apache 2.0" },
      { name: "GLM-OCR", by: "Z.ai", href: "https://huggingface.co/zai-org/GLM-OCR", what: "The Quick reader, as converted by ggml-org.", terms: "MIT" },
      { name: "Qwen3.5 9B", by: "the Qwen team at Alibaba", href: "https://huggingface.co/Qwen/Qwen3.5-9B", what: "The Careful reader, as converted by Unsloth.", terms: "Apache 2.0" },
    ],
  },
  {
    title: "Map maker",
    items: [
      { name: "Fantasy map brushes", by: "K. M. Alexander", href: "https://kmalexander.com/free-stuff/fantasy-map-brushes/", what: "The stamps, cut from engraved maps of the 1500s to 1800s.", terms: "CC0" },
      { name: "Decorative assets", by: "K. M. Alexander", href: "https://kmalexander.com/free-stuff/decorative-assets/", what: "Frames, ships, sea monsters, winds, and compass roses.", terms: "CC0" },
      { name: "Kauffer Hand and Myer Scratch", by: "K. M. Alexander", href: "https://kmalexander.com/free-stuff/typefaces/", what: "The Mapmaker and Scratched lettering, and a drop cap.", terms: "CC0" },
      { name: "Openclipart", by: "its artists", href: "https://openclipart.org", what: "Heraldic beasts, griffins, crosses, scrolls, and seals.", terms: "CC0" },
      { name: "A parchment texture", by: "Sunshineq", href: "https://imgur.com/NP99ykd", what: "The Hide paper.", terms: "CC0" },
      { name: "Cartography Pack", by: "Kenney", href: "https://opengameart.org/content/cartography-pack", what: "The Worn, Creased, Cream, and Folded papers.", terms: "CC0" },
      { name: "Old Paper Pack", by: "Nia Mi", href: "https://opengameart.org/content/old-paper-pack", what: "The Aged, Clouded, Golden, Spotted, Olive, Yellow, Leathery, and Ashen papers.", terms: "CC0" },
      { name: "Old paper sheet texture", by: "810", href: "https://opengameart.org/content/old-paper-sheet-texture", what: "The Pale paper.", terms: "CC0" },
      { name: "Sheet of old paper", by: "Q_x", href: "https://opengameart.org/content/sheet-of-old-paper", what: "The Tan paper.", terms: "CC0" },
      { name: "Large parchment texture", by: "Luke.RUSTLTD", href: "https://opengameart.org/content/large-parchment-texture", what: "The Woven paper.", terms: "CC0" },
      { name: "Parchment textures", by: "VWolfdog", href: "https://opengameart.org/content/parchement-textures", what: "The Brown and Warm papers.", terms: "CC0" },
      { name: "Old parchment paper", by: "cron", href: "https://opengameart.org/content/old-parchment-paper", what: "The Old map paper.", terms: "CC0" },
      { name: "Old paper", by: "Flixberry Entertainment", href: "https://opengameart.org/content/old-paper", what: "The Straw paper.", terms: "CC0" },
      { name: "Google Fonts", by: "Igino Marini, Ana Sanfelippo, Astigmatic, Fontstage, Sorkin Type, and others", href: "https://fonts.google.com", what: "The lettering.", terms: "SIL Open Font License 1.1" },
    ],
  },
  {
    title: "Chart maker",
    items: [
      { name: "The Trouvelot Astronomical Drawings", by: "Étienne Léopold Trouvelot", href: "https://commons.wikimedia.org/wiki/Category:The_Trouvelot_Astronomical_Drawings", what: "The cluster, comet, eclipse, moon, Jupiter, Saturn, and Mars.", terms: "Public domain" },
      { name: "Urania’s Mirror", by: "Sidney Hall", href: "https://www.loc.gov/item/2002695513/", what: "The constellation figures, from the Library of Congress.", terms: "Public domain" },
      { name: "Openclipart", by: "Karolus_BR, j4p4n, hwpplayer1, Firkin, qubodup, Magirly, Falco276, and GDJ", href: "https://openclipart.org", what: "The suns and the engraved planets.", terms: "CC0" },
      { name: "Planets", by: "Kenney", href: "https://opengameart.org/content/planets-8", what: "Ten of the painted planets.", terms: "CC0" },
      { name: "20 CC0 Planet Sprites", by: "Wisedawn", href: "https://opengameart.org/content/20-cc0-planet-sprites", what: "Eight of the painted planets.", terms: "CC0" },
      { name: "Particle Pack", by: "Kenney", href: "https://kenney.nl/assets/particle-pack", what: "The glowing stars.", terms: "CC0" },
      { name: "Astrolabe plan", by: "François Nau", href: "https://commons.wikimedia.org/wiki/File:Astrolabe_plan_fig3.jpg", what: "The astrolabe, from 1899.", terms: "Public domain" },
      { name: "Chaucer Astrolabe (Rete)", by: "Inductiveload", href: "https://commons.wikimedia.org/wiki/File:Chaucer_Astrolabe_(Rete).svg", what: "The astrolabe grid.", terms: "Public domain" },
      { name: "Noto Sans Symbols 2", by: "the Noto Project Authors", href: "https://fonts.google.com/noto/specimen/Noto+Sans+Symbols+2", what: "The plain stars, and the three dots and three diamonds between scenes.", terms: "SIL Open Font License 1.1" },
      { name: "Rapier gallery", by: "Rapier", href: "https://rapier.website/gallery#elements", what: "Four of the stars.", terms: "CC0" },
      { name: "d3-celestial", by: "Olaf Frohn", href: "https://github.com/ofrohn/d3-celestial", what: "The shapes of the real constellations.", terms: "BSD 3-Clause" },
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
    title: "Message designs",
    items: [
      { name: "Fantasy UI Borders", by: "Kenney", href: "https://kenney.nl/assets/fantasy-ui-borders", what: "Bracketed corners, Double border, and Plain border.", terms: "CC0" },
      { name: "Pixel Speech Bubbles", by: "TokyoGeisha", href: "https://opengameart.org/content/pixel-speech-bubbles", what: "Pixels.", terms: "CC0" },
      { name: "Comic speech balloons", by: "Rawdanitsu", href: "https://opengameart.org/content/comic-speech-balloons", what: "Comic balloon.", terms: "CC0" },
      { name: "augmented-ui", by: "James0x57, PropJockey", href: "https://github.com/propjockey/augmented-ui", what: "The shape of Two cut corners.", terms: "BSD 2-Clause" },
    ],
  },
  {
    title: "Backgrounds",
    items: [
      { name: "Scholar’s Table", by: "Evert Collier", href: "https://commons.wikimedia.org/wiki/File:Vanitas_Still_Life_MET_DP146494.jpg", what: "A vanitas still life, from the Metropolitan Museum of Art.", terms: "CC0" },
      { name: "Drug Jars", by: "an unknown Italian painter", href: "https://commons.wikimedia.org/wiki/File:Alchemist_Filling_Wet_Drug_Jars_FA_2000.001.282.jpg", what: "An alchemist filling drug jars.", terms: "Public domain" },
      { name: "Moonlit Thames", by: "John Atkinson Grimshaw", href: "https://commons.wikimedia.org/wiki/File:Reflections_on_the_Thames,_Westminster_-_Grimshaw,_John_Atkinson.jpg", what: "Reflections on the Thames, Westminster.", terms: "Public domain" },
      { name: "Reading Room", by: "an unknown engraver", href: "https://commons.wikimedia.org/wiki/File:New_library_of_St._Genevi%C3%A8ve_-_Library_of_Congress.jpg", what: "The library of Sainte-Geneviève in Paris, from the Library of Congress.", terms: "Public domain" },
      { name: "Abbey Ruins", by: "A. V. S. Anthony", href: "https://www.oldbookillustrations.com/illustrations/melrose-aright/", what: "Melrose Abbey, engraved for The Lay of the Last Minstrel, 1887. From Old Book Illustrations.", terms: "Public domain" },
      { name: "World Map", by: "Willem Blaeu", href: "https://commons.wikimedia.org/wiki/File:Nova-totius-terrarum-orbis-geographica-ac-hydrographica-tabula.jpg", what: "Nova Totius Terrarum Orbis, a map of the world.", terms: "Public domain" },
      { name: "Star Chart", by: "Andreas Cellarius", href: "https://commons.wikimedia.org/wiki/File:Cellarius_Harmonia_Macrocosmica_-_Planisphaerium_Ptolemaicum.jpg", what: "A plate from the star atlas Harmonia Macrocosmica.", terms: "Public domain" },
    ],
  },
  {
    title: "Inspiration",
    hint: "Apps that shaped this one. None of their code is in it.",
    items: [
      { name: "NEO", by: "Hugh Howey", href: "https://github.com/hughhowey/neo", what: "A word processor made for novels. Poetry here works the way it does there, and the screenplay pages follow its lead." },
      { name: "BYOK Studio", by: "BYOK", href: "https://byok.io/studio", what: "A writing studio for drafting and planning." },
      { name: "StoryLine", by: "Jan Sandström", href: "https://github.com/PixeroJan/obsidian-storyline", what: "A planning plugin for Obsidian, behind the ideas of the Plot Grid, Plotlines, the Timeline, and the Story Bible." },
      { name: "LocalSend", by: "Tien Do Nam", href: "https://github.com/localsend/localsend", what: "Sends files between nearby devices, behind the way Apprentice and the desktop trade projects over Wi-Fi." },
    ],
  },
];
