import { bookBeats } from "./corkboard";
import { createId } from "./ids";
import type { Beat, Project } from "./types";

/**
 * Setups and payoffs: something planted in one scene (the gun on the wall) and
 * the later scene that answers it. Both ends are scenes, by their beat's id, so
 * a link holds wherever either scene is moved.
 */
export type Setup = { id: string; text: string; /** The scene that plants it. */ from: string; /** The scene that pays it off. */ to?: string; /** The book on the same shelf that scene is in, by its folder in the library, when it isn't this one. */ toBook?: string };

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

export function updateSetup(project: Project, id: string, patch: { text?: string; to?: string | null; toBook?: string }): Project {
  return change(
    project,
    (project.setups ?? []).map((setup) => {
      if (setup.id !== id) return setup;
      // A payoff brings its book, or none: the old one's never stays behind.
      const { to, toBook, ...rest } = { ...setup, ...patch, ...("to" in patch ? { toBook: patch.toBook } : {}) };
      return to ? { ...rest, to, ...(toBook ? { toBook } : {}) } : rest;
    }),
  );
}

export function removeSetup(project: Project, id: string): Project {
  return change(project, (project.setups ?? []).filter((setup) => setup.id !== id));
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
      const to = setup.to && !setup.toBook ? at.get(setup.to) : undefined;
      const state = !setup.to ? "open" : setup.toBook ? "elsewhere" : to === undefined ? "gone" : to < from ? "early" : "paid";
      return [{ setup, state, from: scenes[from], ...(to === undefined ? {} : { to: scenes[to] }), order: from }];
    })
    .sort((a, b) => a.order - b.order)
    .map(({ order: _, ...rest }) => rest);
}

export function parseSetups(value: unknown, beatIds: Set<string>): Setup[] | undefined {
  const setups = (Array.isArray(value) ? value : []).flatMap((item): Setup[] => {
    const raw = item as Record<string, unknown> | null;
    if (!raw || typeof raw.id !== "string" || typeof raw.from !== "string" || !beatIds.has(raw.from)) return [];
    return [{ id: raw.id, text: typeof raw.text === "string" ? raw.text.slice(0, 500) : "", from: raw.from, ...(typeof raw.to === "string" && raw.to ? { to: raw.to, ...(typeof raw.toBook === "string" && raw.toBook ? { toBook: raw.toBook } : {}) } : {}) }];
  });
  return setups.length ? setups : undefined;
}
