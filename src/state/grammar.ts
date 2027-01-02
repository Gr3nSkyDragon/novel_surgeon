import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import type { Ask, GrammarMatch, GrammarRule } from "../analysis/grammar";
import { keepSettings } from "./keptSettings";

/** The grammar check. Off until the writer turns it on, and Harper isn't loaded before that. */
export type GrammarSettings = { on: boolean; ignored: GrammarRule[] };
export type GrammarState = GrammarSettings & { trouble: string };

const KEY = "novel-surgeon.grammar";

function read(): GrammarSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<GrammarSettings>;
    return { on: saved.on === true, ignored: (Array.isArray(saved.ignored) ? saved.ignored : []).filter((rule): rule is GrammarRule => typeof rule?.id === "string" && typeof rule?.label === "string") };
  } catch {
    return { on: false, ignored: [] };
  }
}

let state: GrammarState | null = null;
const now = (): GrammarState => (state ??= { ...read(), trouble: "" });
const watchers = new Set<() => void>();
const set = (patch: Partial<GrammarState>) => {
  state = { ...now(), ...patch };
  watchers.forEach((watch) => watch());
};

export const useGrammar = (): GrammarState => useSyncExternalStore((watch) => (watchers.add(watch), () => void watchers.delete(watch)), now);
export const grammarNow = now;

export function setGrammar(patch: Partial<GrammarSettings>): void {
  set({ ...patch, ...(patch.on === undefined ? {} : { trouble: "" }) });
  const { on, ignored } = now();
  try {
    localStorage.setItem(KEY, JSON.stringify({ on, ignored }));
  } catch {
    // Storage refused: it still holds until the app closes.
  }
  keepSettings();
  if (!on) closeGrammar();
}

export const ignoreRule = (rule: GrammarRule) => setGrammar({ ignored: [...now().ignored.filter((item) => item.id !== rule.id), rule] });

type Waiting = { resolve: (found: GrammarMatch[][]) => void; reject: (reason: Error) => void };
let worker: Worker | null = null;
let sequence = 0;
const waiting = new Map<number, Waiting>();

/** Lets Harper go, and the memory it holds. It loads again when it is next asked. */
export function closeGrammar(): void {
  worker?.terminate();
  worker = null;
  for (const { reject } of waiting.values()) reject(new Error("Closed"));
  waiting.clear();
}

function open(): Worker {
  const created = new Worker(new URL("../analysis/grammarWorker.ts", import.meta.url), { type: "module" });
  const fail = () => {
    if (worker !== created) return;
    closeGrammar();
    set({ trouble: t("The grammar check stopped. Turn it off and on to try again.") });
  };
  created.onmessage = ({ data }: MessageEvent<{ id: number; found?: GrammarMatch[][]; error?: string }>) => {
    if (!data.found) return fail();
    waiting.get(data.id)?.resolve(data.found);
    waiting.delete(data.id);
  };
  created.onerror = fail;
  return created;
}

export const askGrammar: Ask = (texts, british) =>
  new Promise((resolve, reject) => {
    worker ??= open();
    sequence += 1;
    waiting.set(sequence, { resolve, reject });
    worker.postMessage({ id: sequence, texts, british });
  });
