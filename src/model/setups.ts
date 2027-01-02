import { t } from "../i18n";
import { bookBeats } from "./corkboard";
import { createId } from "./ids";
import type { Beat, Project } from "./types";

/**
 * Setups and payoffs: something planted in one scene (the gun on the wall) and
 * the later scene that answers it. Both ends are scenes, by their beat's id, so
 * a link holds wherever either scene is moved.
 */
export type Setup = {
  id: string;
  text: string;
  /** What sort it is. An ordinary setup when unset. */
  kind?: SetupKind;
  /** The scene that plants it. */
  from: string;
  /** The scene that pays it off. For a twist, the scene it is revealed in, when that isn't `from`. */
  to?: string;
  /** The book on the same shelf that scene is in, by its folder in the library, when it isn't this one. */
  toBook?: string;
  /** A clue's twist, by id, which is then where it pays off. */
  twist?: string;
  /** What changes because of the payoff. */
  changes?: string;
};

export type SetupKind = "question" | "clue" | "twist" | "herring";
type KindWords = { id: SetupKind | "setup"; label: string; /** Said while it has no payoff. */ waiting: string; /** Before the name of the scene that answers it. */ paid: string; example: string };

export const SETUP_KINDS: KindWords[] = [
  { id: "setup", label: t("Setup"), waiting: t("Not paid off yet"), paid: t("Pays off"), example: t("The gun on the wall") },
  { id: "question", label: t("Open question"), waiting: t("Not answered yet"), paid: t("Answers"), example: t("Who sent the letter?") },
  { id: "clue", label: t("Clue"), waiting: t("Not paid off yet"), paid: t("Pays off"), example: t("Mud on his good shoes") },
  { id: "twist", label: t("Twist"), waiting: t("Revealed here"), paid: t("Reveals"), example: t("The narrator did it") },
  { id: "herring", label: t("Red herring"), waiting: t("Not ruled out yet"), paid: t("Rules out"), example: t("The gardener’s alibi") },
];
export const setupKind = (setup: Setup): KindWords => SETUP_KINDS.find((item) => item.id === setup.kind) ?? SETUP_KINDS[0];
/** What it is called in a list, or what sort of thing it is when nobody has said. */
export const setupName = (setup: Setup): string => setup.text.trim() || t("Untitled {label}", { label: setupKind(setup).label.toLowerCase() });

/** A list's choice of a payoff can be a twist instead of a scene. */
export const TWIST = "twist:";
/** The twists a clue can belong to. */
export const twistsFor = (project: Project, setup: Setup): Setup[] => (setup.kind === "clue" ? (project.setups ?? []).filter((item) => item.kind === "twist") : []);

/** Where it is answered, as saved: a clue's is wherever its twist comes out. */
export function payoffOf(setup: Setup, all: Setup[]): { to?: string; toBook?: string } {
  const twist = setup.kind === "clue" && setup.twist ? all.find((item) => item.id === setup.twist && item.kind === "twist") : undefined;
  if (twist) return { to: twist.to ?? twist.from, toBook: twist.toBook };
  if (setup.kind === "twist" && !setup.to) return { to: setup.from };
  return { to: setup.to, toBook: setup.toBook };
}

/** "elsewhere" is paid off in another book of the series, which only the series can check. "gone" is paid off in a scene that has been cut or deleted; "early" is paid off before it is planted. */
export type SetupState = "open" | "paid" | "elsewhere" | "early" | "gone";

export type PlacedScene = { chapterId: string; index: number; beat: Beat };
export type PlacedSetup = { setup: Setup; state: SetupState; from: PlacedScene; to?: PlacedScene };

const change = (project: Project, next: Setup[]): Project => {
  const { setups: _, ...rest } = project;
  return next.length ? { ...rest, setups: next } : rest;
};

export function addSetup(project: Project, from: string, text = ""): { project: Project; id: string } {
  const id = createId("setup");
  return { project: change(project, [...(project.setups ?? []), { id, text, from }]), id };
}

export type SetupPatch = { text?: string; kind?: SetupKind | "setup"; to?: string | null; toBook?: string; twist?: string; changes?: string };

export function updateSetup(project: Project, id: string, patch: SetupPatch): Project {
  return change(
    project,
    loosen(
      (project.setups ?? []).map((setup) => {
        if (setup.id !== id) return setup;
        // A payoff brings its book or its twist, or none: the old one's never stays behind.
        const { to, toBook, twist, kind, changes, ...rest } = { ...setup, ...patch, ...("to" in patch || "twist" in patch ? { to: patch.to, toBook: patch.toBook, twist: patch.twist } : {}) };
        return { ...rest, ...(kind && kind !== "setup" ? { kind } : {}), ...(to ? { to, ...(toBook ? { toBook } : {}) } : {}), ...(twist && kind === "clue" ? { twist } : {}), ...(changes ? { changes } : {}) };
      }),
    ),
  );
}

/** Lets go of twists that are no longer there, or no longer twists. */
const loosen = (setups: Setup[]): Setup[] =>
  setups.map((setup) => {
    if (!setup.twist || setups.some((item) => item.id === setup.twist && item.kind === "twist")) return setup;
    const { twist: _, ...rest } = setup;
    return rest;
  });

export function removeSetup(project: Project, id: string): Project {
  return change(project, loosen((project.setups ?? []).filter((setup) => setup.id !== id)));
}

/** Every setup whose planting scene is in the manuscript, in reading order. */
export function placedSetups(project: Project): PlacedSetup[] {
  if (!project.setups?.length) return [];
  const scenes = bookBeats(project);
  const at = new Map(scenes.map((scene, index) => [scene.beat.id, index]));
  return project.setups
    .flatMap((setup): (PlacedSetup & { order: number })[] => {
      const from = at.get(setup.from);
      if (from === undefined) return [];
      const payoff = payoffOf(setup, project.setups!);
      const to = payoff.to && !payoff.toBook ? at.get(payoff.to) : undefined;
      const state = !payoff.to ? "open" : payoff.toBook ? "elsewhere" : to === undefined ? "gone" : to < from ? "early" : "paid";
      return [{ setup, state, from: scenes[from], ...(to === undefined ? {} : { to: scenes[to] }), order: from }];
    })
    .sort((a, b) => a.order - b.order)
    .map(({ order: _, ...rest }) => rest);
}

/** The clues given for a twist before the scene it comes out in. */
export function earlierClues(placed: PlacedSetup[], twist: PlacedSetup, order: Map<string, number>): PlacedSetup[] {
  const at = (scene: PlacedScene) => order.get(scene.beat.id) ?? 0;
  return placed.filter((item) => item.setup.kind === "clue" && item.setup.twist === twist.setup.id && at(item.from) < at(twist.to ?? twist.from));
}

export function parseSetups(value: unknown, beatIds: Set<string>): Setup[] | undefined {
  const text = (item: unknown, max: number) => (typeof item === "string" ? item.slice(0, max) : "");
  const setups = (Array.isArray(value) ? value : []).flatMap((item): Setup[] => {
    const raw = item as Record<string, unknown> | null;
    if (!raw || typeof raw.id !== "string" || typeof raw.from !== "string" || !beatIds.has(raw.from)) return [];
    const kind = SETUP_KINDS.find((known) => known.id !== "setup" && known.id === raw.kind)?.id as SetupKind | undefined;
    const [to, toBook, twist, changes] = [text(raw.to, 200), text(raw.toBook, 500), kind === "clue" ? text(raw.twist, 200) : "", text(raw.changes, 2000)];
    return [{ id: raw.id, text: text(raw.text, 500), from: raw.from, ...(kind ? { kind } : {}), ...(to ? { to, ...(toBook ? { toBook } : {}) } : {}), ...(twist ? { twist } : {}), ...(changes ? { changes } : {}) }];
  });
  return setups.length ? loosen(setups) : undefined;
}
