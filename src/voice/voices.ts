/** The voices on offer, best first by the grades Kokoro's makers give them (those graded D or lower are left out). */
export type Voice = { id: string; name: string; about: string };
export type VoiceGroup = { label: string; voices: Voice[] };

export const VOICE_GROUPS: VoiceGroup[] = [
  {
    label: "American",
    voices: [
      { id: "af_heart", name: "Heart", about: "woman, the best quality" },
      { id: "af_bella", name: "Bella", about: "woman, very good" },
      { id: "af_nicole", name: "Nicole", about: "woman, good, hushed" },
      { id: "af_sarah", name: "Sarah", about: "woman" },
      { id: "af_aoede", name: "Aoede", about: "woman" },
      { id: "af_kore", name: "Kore", about: "woman" },
      { id: "am_michael", name: "Michael", about: "man" },
      { id: "am_fenrir", name: "Fenrir", about: "man" },
      { id: "am_puck", name: "Puck", about: "man" },
    ],
  },
  {
    label: "British",
    voices: [
      { id: "bf_emma", name: "Emma", about: "woman, good" },
      { id: "bf_isabella", name: "Isabella", about: "woman" },
      { id: "bm_george", name: "George", about: "man" },
      { id: "bm_fable", name: "Fable", about: "man" },
    ],
  },
];

export const FIRST_VOICE = "af_heart";
const ALL = VOICE_GROUPS.flatMap((group) => group.voices);

export function voiceById(id: string): Voice | undefined {
  return ALL.find((voice) => voice.id === id);
}

export const voiceAccent = (id: string): "us" | "gb" => (id.startsWith("b") ? "gb" : "us");
