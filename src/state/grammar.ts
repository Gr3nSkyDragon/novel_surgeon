import { t } from "../i18n";
import { useSyncExternalStore } from "react";
import type { Ask, GrammarRule, GrammarTaste } from "../analysis/grammar";
import { keepSettings } from "./keptSettings";

/** Settings for LanguageTool and whether it is running. Off until the writer turns it on, and nothing is asked of it before that. */
export type GrammarSettings = GrammarTaste & { on: boolean; /** Where LanguageTool is, for the app to start it. Empty when the writer starts it. */ folder: string };
export type GrammarState = GrammarSettings & { status: "off" | "looking" | "starting" | "up" | "down"; trouble: string; languages: { name: string; code: string }[] };

const KEY = "novel-surgeon.grammar";
const ROUTE = "/api/library/grammar/";
const DEFAULTS: GrammarSettings = { on: false, folder: "", port: 8081, language: "en-US", motherTongue: "", picky: false, ignored: [] };

function read(): GrammarSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<GrammarSettings>;
    const text = (value: unknown, otherwise: string) => (typeof value === "string" ? value : otherwise);
    return {
      on: saved.on === true,
      folder: text(saved.folder, ""),
      port: Number.isInteger(saved.port) ? saved.port! : DEFAULTS.port,
      language: text(saved.language, DEFAULTS.language),
      motherTongue: text(saved.motherTongue, ""),
      picky: saved.picky === true,
      ignored: (Array.isArray(saved.ignored) ? saved.ignored : []).filter((rule): rule is GrammarRule => typeof rule?.id === "string" && typeof rule?.label === "string"),
    };
  } catch {
    return DEFAULTS;
  }
}

let state: GrammarState | null = null;
const now = (): GrammarState => (state ??= { ...read(), status: "off", trouble: "", languages: [] });
const watchers = new Set<() => void>();
const set = (patch: Partial<GrammarState>) => {
  state = { ...now(), ...patch };
  watchers.forEach((watch) => watch());
};

export const useGrammar = (): GrammarState => useSyncExternalStore((watch) => (watchers.add(watch), () => void watchers.delete(watch)), now);
export const grammarNow = now;

export function setGrammar(patch: Partial<GrammarSettings>): void {
  const before = now();
  set(patch);
  const { status: _, trouble: __, languages: ___, ...settings } = now();
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage refused: it still holds until the app closes.
  }
  keepSettings();
  if (patch.on === false) {
    set({ status: "off", trouble: "" });
    void post("stop", {}).catch(() => {});
  } else if ((patch.on && !before.on) || (now().on && patch.port !== undefined && patch.port !== before.port)) void openGrammar();
}

export const ignoreRule = (rule: GrammarRule) => setGrammar({ ignored: [...now().ignored.filter((item) => item.id !== rule.id), rule] });

async function post(act: string, body: object): Promise<unknown> {
  const reply = await fetch(`${ROUTE}${act}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const answer = (await reply.json()) as { error?: string };
  if (!reply.ok) throw new Error(answer.error ?? t("LanguageTool isn’t running."));
  return answer;
}

type Status = { up: boolean; ours: boolean; trouble: string; languages: GrammarState["languages"] };
async function look(): Promise<Status> {
  const reply = await fetch(`${ROUTE}status?port=${now().port}`, { cache: "no-store" });
  if (!reply.ok) throw new Error(((await reply.json()) as { error?: string }).error);
  return (await reply.json()) as Status;
}

let turn = 0;
/** Connects to LanguageTool, starting it first when the app knows where it is. */
export async function openGrammar(): Promise<void> {
  if (!now().on) return;
  const mine = (turn += 1);
  const current = () => mine === turn && now().on;
  set({ status: "looking", trouble: "" });
  try {
    let found = await look();
    if (!current()) return;
    if (!found.up && now().folder) {
      set({ status: "starting" });
      await post("start", { folder: now().folder, port: now().port });
      // It reads its rules before it answers, which takes an old computer a while.
      for (let tries = 0; tries < 60 && current() && !found.up; tries += 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        found = await look();
        if (!found.up && !found.ours) break;
      }
    }
    if (!current()) return;
    set(found.up ? { status: "up", trouble: "", languages: found.languages } : { status: "down", trouble: found.trouble || (now().folder ? t("LanguageTool didn’t start.") : "") });
  } catch (reason) {
    if (current()) set({ status: "down", trouble: reason instanceof Error ? reason.message : "" });
  }
}

/** Sends one request. When nothing answers, it says so once and stops asking. */
export const askGrammar: Ask = async (body) => {
  try {
    return (await post("check", { ...body, port: now().port })) as Awaited<ReturnType<Ask>>;
  } catch (reason) {
    if (now().on) set({ status: "down", trouble: reason instanceof Error ? reason.message : "" });
    throw reason;
  }
};
