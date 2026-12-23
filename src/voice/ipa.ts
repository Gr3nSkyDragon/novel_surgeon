/**
 * Reads the International Phonetic Alphabet, so a name's saying can be pasted
 * from a dictionary or an encyclopedia: /ˈkiːrən/ as well as KEER-an. Kokoro
 * has an alphabet of its own, much like IPA but with one letter for each
 * diphthong and the stress mark right before the vowel.
 */

/** Signs that no plain spelling would use. */
const TELLING = /[ˈˌːˑəɐɑɒɔɛɜɝɚɪʊʌɨʉɯɤɵʃʒθŋɹɾɻʁɡɣɲʎʔɫɬχʋβɸʂʐɕʑɟʝʤʧ\u0361\u035c]/;

/** Whether a saying is in IPA: between slashes or square brackets, or with letters only IPA has. */
export const isIpa = (saying: string): boolean => /^\s*[/[].*[/\]]\s*$/s.test(saying) || TELLING.test(saying);

/** A saying's parts, one for each word of the name. IPA for the whole name keeps its slashes on every part. */
export function sayingParts(saying: string): string[] {
  const parts = saying.trim().split(/\s+/).filter(Boolean);
  if (!/^[/[].*[/\]]$/s.test(saying.trim())) return parts;
  return parts.map((part) => `/${part.replace(/[/[\]]/g, "")}/`).filter((part) => part !== "//");
}

const VOWEL = "AIOQWYaeiouyæøœɐɑɒɔəɛɜɤɨɪɯʊʌ";
const STRESS = /[ˈˌ]/;

const SAME: [RegExp, string][] = [
  [/[/[\]().‿\-|‖ʼˠˤʕ]/g, ""],
  [/['’´]/g, "ˈ"],
  [/[,]/g, "ˌ"],
  [/[:ˑ]/g, "ː"],
  [/g/g, "ɡ"],
  [/ǝ/g, "ə"],
  // Syllabic consonants (n̩) have a faint vowel; the other small marks above and below are finer than the voice can say.
  [/(\p{L})[\u0329\u030d]/gu, "ᵊ$1"],
  [/c\u0327/g, "ç"],
  [/[\u0300-\u0302\u0304-\u036f]/g, ""],
  [/ʰ/g, ""],
  [/ʷ/g, "w"],
  [/dʒ/g, "ʤ"],
  [/tʃ/g, "ʧ"],
  [/[rɺɻ]/g, "ɹ"],
  [/ʀ/g, "ʁ"],
  [/[ɫɬʟɭ]/g, "l"],
  [/ʍ/g, "hw"],
  [/[ɦħ]/g, "h"],
  [/ɱ/g, "m"],
  [/ɓ/g, "b"],
  [/ɗ/g, "d"],
  [/[ɠʛ]/g, "ɡ"],
  [/[ʐʑ]/g, "ʒ"],
  [/ʉ/g, "u"],
  [/ɵ/g, "ʊ"],
  [/ʏ/g, "ɪ"],
  [/ɘ/g, "ə"],
  [/ɞ/g, "ɜ"],
  [/ɝː?/g, "ɜɹ"],
  [/ɚ/g, "əɹ"],
  [/a[iɪj]/g, "I"],
  [/[aɑ][uʊw]/g, "W"],
  [/[eɛ][iɪj]/g, "A"],
  [/[ɔo][iɪj]/g, "Y"],
  [/[oəɔ][uʊw]/g, "O"],
  // A long or final e is the one in José; otherwise the one in bed.
  [/eː|e(?=$|\s)/g, "A"],
  [/e/g, "ɛ"],
  [/o(?!ː?ɹ)ː?/g, "O"],
  [/o/g, "ɔ"],
];

const US: [RegExp, string][] = [
  [/([ɪʊɛ])ə(?=ɹ)/g, "$1"],
  [/ː/g, ""],
  [/[aɒ]/g, "ɑ"],
];

const GB: [RegExp, string][] = [
  [/O/g, "Q"],
  [/ɛə/g, "ɛː"],
  [/aː/g, "ɑː"],
  [/æ/g, "a"],
  [/([ɑɔɜ])(?!ː)/g, "$1ː"],
  // An r is only heard before a vowel.
  [new RegExp(`ɹ(?![ˈˌ]?[${VOWEL}ᵊ])`, "gu"), ""],
];

/** One word of IPA in the voice's own alphabet. */
export function fromIpa(ipa: string, accent: "us" | "gb"): string {
  let said = ipa.normalize("NFD").trim();
  for (const [from, to] of [...SAME, ...(accent === "us" ? US : GB)]) said = said.replace(from, to);
  // IPA marks the start of the stressed syllable; the voice wants the mark on its vowel.
  said = said.replace(new RegExp(`([ˈˌ])([^${VOWEL}ˈˌ]*)(?=[${VOWEL}])`, "gu"), "$2$1");
  if (!STRESS.test(said)) said = said.replace(new RegExp(`[${VOWEL}]`, "u"), "ˈ$&");
  return said;
}
