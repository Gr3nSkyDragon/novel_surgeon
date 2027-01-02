import { t } from "../i18n";
/** The voices on offer, best first by the grades Kokoro's makers give them (the two graded lowest are left out). */
export type Voice = { id: string; name: string; about: string; /** Graded D: fine for a line here and there, tiring for a whole book. */ rough?: boolean };
export type VoiceGroup = { label: string; voices: Voice[] };

export const VOICE_GROUPS: VoiceGroup[] = [
  {
    label: t("American"),
    voices: [
      { id: "af_heart", name: "Heart", about: t("woman, the best quality") },
      { id: "af_bella", name: "Bella", about: t("woman, very good") },
      { id: "af_nicole", name: "Nicole", about: t("woman, good, hushed") },
      { id: "af_sarah", name: "Sarah", about: "woman" },
      { id: "af_aoede", name: "Aoede", about: "woman" },
      { id: "af_kore", name: "Kore", about: "woman" },
      { id: "af_alloy", name: "Alloy", about: "woman" },
      { id: "af_nova", name: "Nova", about: "woman" },
      { id: "af_sky", name: "Sky", about: "woman" },
      { id: "am_michael", name: "Michael", about: "man" },
      { id: "am_fenrir", name: "Fenrir", about: "man" },
      { id: "am_puck", name: "Puck", about: "man" },
      { id: "af_jessica", name: "Jessica", about: t("woman, rougher"), rough: true },
      { id: "af_river", name: "River", about: t("woman, rougher"), rough: true },
      { id: "am_echo", name: "Echo", about: t("man, rougher"), rough: true },
      { id: "am_eric", name: "Eric", about: t("man, rougher"), rough: true },
      { id: "am_liam", name: "Liam", about: t("man, rougher"), rough: true },
      { id: "am_onyx", name: "Onyx", about: t("man, rougher"), rough: true },
    ],
  },
  {
    label: t("British"),
    voices: [
      { id: "bf_emma", name: "Emma", about: t("woman, good") },
      { id: "bf_isabella", name: "Isabella", about: "woman" },
      { id: "bm_george", name: "George", about: "man" },
      { id: "bm_fable", name: "Fable", about: "man" },
      { id: "bf_alice", name: "Alice", about: t("woman, rougher"), rough: true },
      { id: "bf_lily", name: "Lily", about: t("woman, rougher"), rough: true },
      { id: "bm_daniel", name: "Daniel", about: t("man, rougher"), rough: true },
      { id: "bm_lewis", name: "Lewis", about: t("man, rougher"), rough: true },
    ],
  },
];

export const FIRST_VOICE = "af_heart";
const ALL = VOICE_GROUPS.flatMap((group) => group.voices);

export function voiceById(id: string): Voice | undefined {
  return ALL.find((voice) => voice.id === id);
}

export const voiceAccent = (id: string): "us" | "gb" => (id.startsWith("b") ? "gb" : "us");
