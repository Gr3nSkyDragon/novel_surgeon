import { setWords, type Words } from "./i18n";
import { isRtl } from "./model/bookLanguage";

/** Every file in lang/ is a language the interface can be in. Only the one in use is read. */
const FILES = import.meta.glob<Words>("../lang/*.json", { import: "default" });
const KEY = "novel-surgeon.language";
/** Made from the English while the app is being built, to find words that were missed and boxes that are too small for longer ones. */
const TRIALS: Record<string, string> = import.meta.env.DEV ? { "en-XA": "Trial: longer words", "ar-XB": "Trial: right to left" } : {};

const idOf = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".json".length);
export const INTERFACE_LANGUAGES: { id: string; name: string }[] = [
  // Each by its own name, so that it can be found by someone who can't read the one showing.
  ...Object.keys(FILES).map(idOf).sort((a, b) => Number(b === "en") - Number(a === "en") || a.localeCompare(b)).map((id) => ({ id, name: new Intl.DisplayNames(id, { type: "language" }).of(id) ?? id })),
  ...Object.entries(TRIALS).map(([id, name]) => ({ id, name })),
];

const known = (id: string) => INTERFACE_LANGUAGES.some((item) => item.id === id);
/** The one the writer chose, or the computer's own where there is a file for it. */
export function interfaceLanguage(): string {
  try {
    const chosen = localStorage.getItem(KEY);
    if (chosen && known(chosen)) return chosen;
  } catch {
    // Storage refused: the computer's own.
  }
  return navigator.languages.flatMap((id) => [id, id.split("-")[0]]).find((id) => known(id)) ?? "en";
}
/** Names are read as the app loads, so the window has to open again. */
export function chooseInterfaceLanguage(id: string): void {
  localStorage.setItem(KEY, id);
}

const LONGER: Record<string, string> = { a: "á", e: "é", i: "í", o: "ö", u: "ü", A: "Å", E: "É", O: "Ø", U: "Ü", n: "ñ", c: "ç" };
function trial(words: Words): Words {
  const change = (text: string) => `[${text.replace(/\{\{|\{\w+\}|[a-zA-Z]/g, (part) => LONGER[part] ?? part)}${"·".repeat(Math.ceil(text.length / 4))}]`;
  return Object.fromEntries(Object.entries(words).map(([key, entry]) => [key, typeof entry === "string" ? change(entry) : Object.fromEntries(Object.entries(entry).map(([form, text]) => [form, change(text)]))]));
}

/** Before anything else loads: the words, and which way the window reads. */
export async function loadLanguage(): Promise<void> {
  const id = interfaceLanguage();
  document.documentElement.lang = id;
  document.documentElement.dir = isRtl(id) ? "rtl" : "ltr";
  if (id === "en") return;
  const file = Object.keys(FILES).find((path) => idOf(path) === (id in TRIALS ? "en" : id));
  const words = await FILES[file!]().catch(() => ({}));
  setWords(id, id in TRIALS ? trial(words) : words);
}
