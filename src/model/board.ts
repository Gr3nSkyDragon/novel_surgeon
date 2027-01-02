import { t } from "../i18n";
import { createId } from "./ids";
import { spreadOut } from "./spread";
import type { Board, BoardGroup, BoardLink, BoardNode, Project } from "./types";

const BUBBLE_COLORS = ["#c4842d", "#3d7ea6", "#4f8f6a", "#b85c6e", "#7c3aed", "#0f766e", "#ca8a04", "#475569"];

export type BoardEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  bend?: { x: number; y: number };
};

/** Boards were once of two kinds, brainstorm and mood, each with a page of its own. Older books still say so: a mood board is read as a board like any other. */
export function parseBoards(value: unknown): Board[] {
  if (!Array.isArray(value)) return [];
  return (value as Board[]).map((board) => ({
    ...board,
    ...((board.kind as string) === "mood" ? { kind: "brainstorm" as const } : {}),
    links: Array.isArray(board.links) ? board.links : [],
    bends: board.bends && typeof board.bends === "object" ? board.bends : {},
    nodes: (board.nodes ?? []).map((node) => ({ ...node, tagIds: node.tagIds ?? [] })),
    ...(board.groups ? { groups: Array.isArray(board.groups) ? board.groups.filter((group) => group && Array.isArray(group.nodeIds)) : [] } : {}),
  }));
}

/** Roughly how big a bubble is drawn, before the page has measured it. */
export function nodeSize(node: BoardNode): [number, number] {
  const scale = node.scale ?? 1;
  if (node.kind === "image") return [node.w ?? 200, node.h ?? 170];
  const picture = node.image ? 150 : 0;
  if (node.kind === "major") return [scale * (picture ? 220 : Math.max(140, Math.min(280, 40 + node.label.length * 10))), scale * (52 + picture)];
  return [scale * 220, scale * (90 + picture)];
}

export function boardEdges(
  nodes: BoardNode[],
  links: BoardLink[] = [],
  bends: Record<string, { x: number; y: number }> = {},
): BoardEdge[] {
  const majors = new Set(nodes.filter((node) => node.kind === "major").map((node) => node.id));
  const ids = new Set(nodes.map((node) => node.id));
  const edges: BoardEdge[] = [];
  const linked = new Set<string>();
  for (const node of nodes) {
    for (const tagId of node.tagIds) {
      if (!majors.has(tagId) || tagId === node.id) continue;
      if (node.kind === "major") {
        const key = [tagId, node.id].sort().join("__");
        if (linked.has(key)) continue;
        linked.add(key);
        edges.push({ id: key, source: tagId, target: node.id, sourceHandle: "right", targetHandle: "left", bend: bends[key] });
        continue;
      }
      const id = `${tagId}__${node.id}`;
      edges.push({ id, source: tagId, target: node.id, sourceHandle: "right", targetHandle: "left", bend: bends[id] });
    }
  }
  for (const link of links) {
    if (!ids.has(link.source) || !ids.has(link.target) || link.source === link.target) continue;
    edges.push({
      id: link.id,
      source: link.source,
      target: link.target,
      sourceHandle: link.sourceHandle,
      targetHandle: link.targetHandle,
      bend: link.bend ?? bends[link.id],
    });
  }
  return edges;
}

/** Older books had a board to start on for each of the two kinds. */
export function parseDefaultBoards(value: unknown): NonNullable<Project["defaultBoardIds"]> {
  const raw = (value ?? {}) as { brainstorm?: unknown; mood?: unknown };
  const id = [raw.brainstorm, raw.mood].find((item): item is string => typeof item === "string" && !!item);
  return id ? { brainstorm: id } : {};
}

/** The one the writer starts on. */
export const defaultBoardId = (project: Pick<Project, "defaultBoardIds">): string | undefined => project.defaultBoardIds?.brainstorm;

/** The board last looked at, or the one the writer starts on, or one with something on it. */
export function boardToOpen(boards: Board[], lastId: string | undefined, defaultId: string | undefined): Board | undefined {
  return (
    boards.find((board) => board.id === lastId) ??
    boards.find((board) => board.id === defaultId) ??
    boards.find((board) => board.nodes.length > 0) ??
    boards[0]
  );
}

export function renameBoard(project: Project, boardId: string, name: string): Project {
  return {
    ...project,
    boards: project.boards.map((board) => (board.id === boardId ? { ...board, name } : board)),
  };
}

export function removeBoard(project: Project, boardId: string): Project {
  const boards = project.boards.filter((board) => board.id !== boardId);
  const defaults = { ...project.defaultBoardIds };
  if (defaults.brainstorm === boardId) delete defaults.brainstorm;
  return { ...project, boards, defaultBoardIds: defaults };
}

export function setDefaultBoard(project: Project, boardId: string): Project {
  const board = project.boards.find((item) => item.id === boardId);
  if (!board) return project;
  return {
    ...project,
    defaultBoardIds: { brainstorm: boardId },
  };
}

export function addBoard(project: Project, name: string): { project: Project; id: string } {
  const board: Board = { id: createId("board"), name: name.trim() || t("Ideas"), kind: "brainstorm", nodes: [], links: [] };
  return { project: { ...project, boards: [...project.boards, board] }, id: board.id };
}

export function positionNear(nodes: BoardNode[], majorId: string | undefined): { x: number; y: number } {
  const major = nodes.find((node) => node.id === majorId);
  const siblings = majorId ? nodes.filter((node) => node.tagIds.includes(majorId)).length : nodes.length;
  return { x: (major?.x ?? 40) + 240, y: (major?.y ?? 40) + siblings * 96 };
}

export function addMajor(project: Project, boardId: string, label: string): Project {
  return updateBoard(project, boardId, (board) => {
    const count = board.nodes.filter((node) => node.kind === "major").length;
    const node: BoardNode = {
      id: createId("node"),
      kind: "major",
      label: label.trim() || t("New idea"),
      text: "",
      tagIds: [],
      x: 80 + (count % 3) * 280,
      y: 80 + Math.floor(count / 3) * 220,
      color: BUBBLE_COLORS[count % BUBBLE_COLORS.length],
    };
    return { ...board, nodes: [...board.nodes, node] };
  });
}

export function addLoose(project: Project, boardId: string): Project {
  return updateBoard(project, boardId, (board) => {
    const count = board.nodes.length;
    const node: BoardNode = {
      id: createId("node"),
      kind: "sub",
      label: "",
      text: "",
      tagIds: [],
      x: 180 + (count % 4) * 36,
      y: 280 + Math.floor(count / 4) * 36,
    };
    return { ...board, nodes: [...board.nodes, node] };
  });
}

export function addSub(project: Project, boardId: string, majorId: string): Project {
  return updateBoard(project, boardId, (board) => {
    const spot = positionNear(board.nodes, majorId);
    const node: BoardNode = {
      id: createId("node"),
      kind: "sub",
      label: "",
      text: "",
      tagIds: [majorId],
      x: spot.x,
      y: spot.y,
    };
    return { ...board, nodes: [...board.nodes, node] };
  });
}

/** Puts a picture in an idea, in place of any it had. One with no words of its own becomes the picture. */
export function putPicture(project: Project, boardId: string, nodeId: string, image: string): Project {
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes.map((node) => {
      if (node.id !== nodeId) return node;
      return { ...node, image, kind: node.kind === "sub" && !node.label.trim() && !node.text.trim() ? "image" : node.kind };
    }),
  }));
}

/** Takes the picture out of an idea. The idea stays, with its words. */
export function takePicture(project: Project, boardId: string, nodeId: string): Project {
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes.map((node) => {
      if (node.id !== nodeId) return node;
      const { image: _, w: _w, h: _h, ...plain } = node;
      return { ...plain, kind: node.kind === "major" ? "major" : "sub" };
    }),
  }));
}

export type NodePatch = Partial<Pick<BoardNode, "label" | "text" | "x" | "y" | "image" | "color" | "kind" | "w" | "h" | "scale">>;

export function updateNode(project: Project, boardId: string, nodeId: string, patch: NodePatch): Project {
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes.map((node) => (node.id === nodeId ? { ...node, ...patch } : node)),
  }));
}

export function setNodeTags(project: Project, boardId: string, nodeId: string, tagIds: string[]): Project {
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes.map((node) => (node.id === nodeId ? { ...node, tagIds } : node)),
  }));
}

export function removeNode(project: Project, boardId: string, nodeId: string): Project {
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes
      .filter((node) => node.id !== nodeId)
      .map((node) => ({ ...node, tagIds: node.tagIds.filter((tagId) => tagId !== nodeId) })),
    links: (board.links ?? []).filter((link) => link.source !== nodeId && link.target !== nodeId),
    ...withoutNodes(board, new Set([nodeId])),
  }));
}

export function connectNodes(
  project: Project,
  boardId: string,
  source: string,
  target: string,
  sourceHandle?: string | null,
  targetHandle?: string | null,
): Project {
  if (!source || !target || source === target) return project;
  return updateBoard(project, boardId, (board) => {
    const ids = new Set(board.nodes.map((node) => node.id));
    if (!ids.has(source) || !ids.has(target)) return board;
    const links = board.links ?? [];
    const from = sourceHandle || undefined;
    const to = targetHandle || undefined;
    const exists = links.some(
      (link) => link.source === source && link.target === target && link.sourceHandle === from && link.targetHandle === to,
    );
    if (exists) return board;
    return { ...board, links: [...links, { id: createId("link"), source, target, sourceHandle: from, targetHandle: to }] };
  });
}

export function bendLink(project: Project, boardId: string, linkId: string, bend: { x: number; y: number }): Project {
  return updateBoard(project, boardId, (board) => {
    const links = board.links ?? [];
    if (links.some((link) => link.id === linkId)) {
      return {
        ...board,
        links: links.map((link) => (link.id === linkId ? { ...link, bend } : link)),
      };
    }
    return { ...board, bends: { ...board.bends, [linkId]: bend } };
  });
}

export function removeLink(project: Project, boardId: string, linkId: string): Project {
  return updateBoard(project, boardId, (board) => {
    const bends = { ...board.bends };
    delete bends[linkId];
    const links = board.links ?? [];
    if (links.some((link) => link.id === linkId)) {
      return { ...board, links: links.filter((link) => link.id !== linkId), bends };
    }
    const [left, right] = linkId.split("__");
    if (!left || !right) return { ...board, bends };
    return {
      ...board,
      bends,
      nodes: board.nodes.map((node) => {
        if (node.id === right) return { ...node, tagIds: node.tagIds.filter((tagId) => tagId !== left) };
        if (node.id === left) return { ...node, tagIds: node.tagIds.filter((tagId) => tagId !== right) };
        return node;
      }),
    };
  });
}

/** A second board just like this one, right after it. */
export function duplicateBoard(project: Project, boardId: string): { project: Project; id: string } {
  const at = project.boards.findIndex((board) => board.id === boardId);
  const source = project.boards[at];
  if (!source) return { project, id: "" };
  const idMap = new Map(source.nodes.map((node) => [node.id, createId("node")]));
  const renamed = (id: string) => idMap.get(id) ?? id;
  const copy: Board = {
    ...source,
    id: createId("board"),
    name: t("{name} copy", { name: source.name }),
    nodes: source.nodes.map((node) => ({ ...node, id: renamed(node.id), tagIds: node.tagIds.map(renamed) })),
    links: (source.links ?? []).map((link) => {
      const bend = link.bend ?? source.bends?.[link.id];
      return { ...link, id: createId("link"), source: renamed(link.source), target: renamed(link.target), ...(bend ? { bend } : {}) };
    }),
    bends: remapBends(source.bends, idMap),
    ...(source.groups ? { groups: source.groups.map((group) => ({ ...group, id: createId("group"), nodeIds: group.nodeIds.map(renamed) })) } : {}),
  };
  return { project: { ...project, boards: [...project.boards.slice(0, at + 1), copy, ...project.boards.slice(at + 1)] }, id: copy.id };
}

function remapBends(
  bends: Record<string, { x: number; y: number }> | undefined,
  idMap: Map<string, string>,
): Record<string, { x: number; y: number }> | undefined {
  if (!bends) return undefined;
  const next: Record<string, { x: number; y: number }> = {};
  for (const [edgeId, bend] of Object.entries(bends)) {
    const [left, right] = edgeId.split("__");
    if (!left || !right) continue;
    const mappedLeft = idMap.get(left) ?? left;
    const mappedRight = idMap.get(right) ?? right;
    const key = edgeId === [left, right].sort().join("__") ? [mappedLeft, mappedRight].sort().join("__") : `${mappedLeft}__${mappedRight}`;
    next[key] = bend;
  }
  return next;
}

export const BUBBLE_PALETTE = BUBBLE_COLORS;

export function addNodeAt(
  project: Project,
  boardId: string,
  spec: { kind: BoardNode["kind"]; x: number; y: number; label?: string; text?: string; image?: string; color?: string },
): { project: Project; id: string } {
  const id = createId("node");
  const next = updateBoard(project, boardId, (board) => {
    const topics = board.nodes.filter((node) => node.kind === "major").length;
    const node: BoardNode = {
      id,
      kind: spec.kind,
      label: spec.label ?? "",
      text: spec.text ?? "",
      tagIds: [],
      x: Math.round(spec.x),
      y: Math.round(spec.y),
      ...(spec.image ? { image: spec.image } : {}),
      ...(spec.color ? { color: spec.color } : spec.kind === "major" ? { color: BUBBLE_COLORS[topics % BUBBLE_COLORS.length] } : {}),
    };
    return { ...board, nodes: [...board.nodes, node] };
  });
  return { project: next, id };
}

/** Adds a node linked from `fromId`. Without a position it lands to the right of its parent, below any siblings. */
export function addConnectedNode(
  project: Project,
  boardId: string,
  fromId: string,
  options: { x?: number; y?: number; sourceHandle?: string; targetHandle?: string; kind?: BoardNode["kind"] } = {},
): { project: Project; id: string } {
  const board = project.boards.find((item) => item.id === boardId);
  const parent = board?.nodes.find((node) => node.id === fromId);
  if (!board || !parent) return { project, id: "" };
  const childIds = new Set(
    boardEdges(board.nodes, board.links, board.bends)
      .filter((edge) => edge.source === fromId)
      .map((edge) => edge.target),
  );
  const kind = options.kind ?? "sub";
  const x = options.x ?? parent.x + 280;
  const y = options.y ?? parent.y + childIds.size * 110;
  const added = addNodeAt(project, boardId, { kind, x, y });
  const linked = updateBoard(added.project, boardId, (current) => ({
    ...current,
    links: [
      ...(current.links ?? []),
      {
        id: createId("link"),
        source: fromId,
        target: added.id,
        sourceHandle: options.sourceHandle,
        targetHandle: options.targetHandle,
      },
    ],
  }));
  return { project: linked, id: added.id };
}

export function removeNodes(project: Project, boardId: string, nodeIds: string[]): Project {
  const doomed = new Set(nodeIds);
  if (doomed.size === 0) return project;
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes
      .filter((node) => !doomed.has(node.id))
      .map((node) => (node.tagIds.some((tagId) => doomed.has(tagId)) ? { ...node, tagIds: node.tagIds.filter((tagId) => !doomed.has(tagId)) } : node)),
    links: (board.links ?? []).filter((link) => !doomed.has(link.source) && !doomed.has(link.target)),
    ...withoutNodes(board, doomed),
  }));
}

/** The board's groups once some bubbles are gone. A group with none left goes too. */
function withoutNodes(board: Board, gone: Set<string>): Pick<Board, "groups"> {
  if (!board.groups) return {};
  return { groups: board.groups.map((group) => ({ ...group, nodeIds: group.nodeIds.filter((id) => !gone.has(id)) })).filter((group) => group.nodeIds.length > 0) };
}

export function renameGroup(project: Project, boardId: string, groupId: string, name: string): Project {
  return updateBoard(project, boardId, (board) => ({ ...board, groups: board.groups?.map((group) => (group.id === groupId ? { ...group, name } : group)) }));
}

export function colorGroup(project: Project, boardId: string, groupId: string, color: string): Project {
  return updateBoard(project, boardId, (board) => ({ ...board, groups: board.groups?.map((group) => (group.id === groupId ? { ...group, color } : group)) }));
}

/** Holds bubbles together under a name. Each is in one group at a time: a new group takes it from its old one. */
export function groupNodes(project: Project, boardId: string, nodeIds: string[]): { project: Project; id: string } {
  const id = createId("group");
  const taken = new Set(nodeIds);
  const next = updateBoard(project, boardId, (board) => {
    const color = board.nodes.find((node) => taken.has(node.id) && node.color)?.color ?? BUBBLE_COLORS[(board.groups?.length ?? 0) % BUBBLE_COLORS.length];
    return { ...board, groups: [...(withoutNodes(board, taken).groups ?? []), { id, name: "", color, nodeIds }] };
  });
  return { project: next, id };
}

/** The group holding exactly these bubbles, if there is one. */
export const groupOf = (board: Board, nodeIds: string[]): BoardGroup | undefined =>
  board.groups?.find((group) => group.nodeIds.length === nodeIds.length && group.nodeIds.every((id) => nodeIds.includes(id)));

/** A bubble and everything joined to it, however many lines away. */
export function connectedTo(board: Board, nodeId: string): string[] {
  const edges = boardEdges(board.nodes, board.links, board.bends);
  const found = new Set([nodeId]);
  for (const at of found) {
    for (const edge of edges) {
      if (edge.source === at) found.add(edge.target);
      if (edge.target === at) found.add(edge.source);
    }
  }
  return [...found];
}

export const linesBetween = (board: Board, a: string, b: string): BoardEdge[] =>
  boardEdges(board.nodes, board.links, board.bends).filter((edge) => (edge.source === a && edge.target === b) || (edge.source === b && edge.target === a));

/** Join two bubbles, or part them if they are joined already. */
export function toggleLine(project: Project, boardId: string, a: string, b: string): Project {
  const board = project.boards.find((item) => item.id === boardId);
  if (!board) return project;
  const lines = linesBetween(board, a, b);
  if (!lines.length) return connectNodes(project, boardId, a, b);
  return lines.reduce((current, line) => removeLink(current, boardId, line.id), project);
}

export function paintNodes(project: Project, boardId: string, nodeIds: string[], color: string | undefined): Project {
  const wanted = new Set(nodeIds);
  return updateBoard(project, boardId, (board) => ({ ...board, nodes: board.nodes.map((node) => (wanted.has(node.id) ? { ...node, color } : node)) }));
}

/** Nudges bubbles apart until none overlap. `size` is how big each is drawn. */
export function tidyNodes(project: Project, boardId: string, nodeIds: string[], size: (node: BoardNode) => [number, number] = nodeSize): Project {
  const chosen = project.boards.find((board) => board.id === boardId)?.nodes.filter((node) => nodeIds.includes(node.id)) ?? [];
  const sizes = new Map(chosen.map((node) => [node.id, size(node)]));
  const middles = chosen.map((node) => ({ id: node.id, x: node.x + sizes.get(node.id)![0] / 2, y: node.y + sizes.get(node.id)![1] / 2 }));
  const spots = spreadOut(middles, (id) => ({ w: sizes.get(id)![0], h: sizes.get(id)![1] }), 20);
  return moveNodes(project, boardId, chosen.map(({ id }) => ({ id, x: spots.get(id)!.x - sizes.get(id)![0] / 2, y: spots.get(id)!.y - sizes.get(id)![1] / 2 })));
}

/** Takes the outline away. The bubbles stay. */
export function ungroup(project: Project, boardId: string, groupId: string): Project {
  return updateBoard(project, boardId, (board) => ({ ...board, groups: board.groups?.filter((group) => group.id !== groupId) }));
}

export function moveNodes(project: Project, boardId: string, moves: { id: string; x: number; y: number }[]): Project {
  if (moves.length === 0) return project;
  const byId = new Map(moves.map((move) => [move.id, move]));
  return updateBoard(project, boardId, (board) => ({
    ...board,
    nodes: board.nodes.map((node) => {
      const move = byId.get(node.id);
      return move ? { ...node, x: Math.round(move.x), y: Math.round(move.y) } : node;
    }),
  }));
}

function updateBoard(project: Project, boardId: string, change: (board: Board) => Board): Project {
  return {
    ...project,
    boards: project.boards.map((board) => (board.id === boardId ? change(board) : board)),
  };
}
