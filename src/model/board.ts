import { createId } from "./ids";
import type { Board, BoardLink, BoardNode, Project } from "./types";

const BUBBLE_COLORS = ["#c4842d", "#3d7ea6", "#4f8f6a", "#b85c6e", "#7c3aed", "#0f766e", "#ca8a04", "#475569"];

export type BoardEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  bend?: { x: number; y: number };
};

export function parseBoards(value: unknown): Board[] {
  if (!Array.isArray(value)) return [];
  return (value as Board[]).map((board) => ({
    ...board,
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
  if (node.kind === "major") return [scale * Math.max(140, Math.min(280, 40 + node.label.length * 10)), scale * 52];
  return [scale * 220, scale * 90];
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

export function boardToOpen(
  boards: Board[],
  kind: Board["kind"],
  defaultId: string | undefined,
  lastId: string | undefined,
): Board | undefined {
  const list = boards.filter((board) => board.kind === kind);
  return (
    list.find((board) => board.id === defaultId) ??
    list.find((board) => board.id === lastId) ??
    list.find((board) => board.nodes.length > 0) ??
    list[0]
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
  if (defaults.mood === boardId) delete defaults.mood;
  return { ...project, boards, defaultBoardIds: defaults };
}

export function setDefaultBoard(project: Project, boardId: string): Project {
  const board = project.boards.find((item) => item.id === boardId);
  if (!board) return project;
  return {
    ...project,
    defaultBoardIds: { ...project.defaultBoardIds, [board.kind]: boardId },
  };
}

export function addBoard(project: Project, kind: Board["kind"], name: string): { project: Project; id: string } {
  const board: Board = { id: createId("board"), name: name.trim() || (kind === "mood" ? "Mood Board" : "Brainstorm"), kind, nodes: [], links: [] };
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
      label: label.trim() || "New idea",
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
      kind: board.kind === "mood" ? "image" : "sub",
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
      kind: board.kind === "mood" ? "image" : "sub",
      label: "",
      text: "",
      tagIds: [majorId],
      x: spot.x,
      y: spot.y,
    };
    return { ...board, nodes: [...board.nodes, node] };
  });
}

export function addImageNode(project: Project, boardId: string, image: string, ontoId?: string): Project {
  return updateBoard(project, boardId, (board) => {
    if (ontoId) {
      return {
        ...board,
        nodes: board.nodes.map((node) => (node.id === ontoId ? { ...node, image, kind: node.kind === "major" ? "major" : "image" } : node)),
      };
    }
    const spot = { x: 120 + board.nodes.length * 24, y: 120 + board.nodes.length * 24 };
    const node: BoardNode = {
      id: createId("node"),
      kind: "image",
      label: "",
      text: "",
      tagIds: [],
      x: spot.x,
      y: spot.y,
      image,
    };
    return { ...board, nodes: [...board.nodes, node] };
  });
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

export function moodFromBrainstorm(project: Project, boardId: string): { project: Project; id: string } {
  const source = project.boards.find((board) => board.id === boardId && board.kind === "brainstorm");
  if (!source) return { project, id: "" };
  const idMap = new Map(source.nodes.map((node) => [node.id, createId("node")]));
  const mood: Board = {
    id: createId("board"),
    name: `${source.name} pictures`,
    kind: "mood",
    templateFrom: source.id,
    nodes: source.nodes.map((node) => ({
      ...node,
      id: idMap.get(node.id) ?? createId("node"),
      kind: node.kind === "major" ? "major" : "image",
      tagIds: node.tagIds.map((tagId) => idMap.get(tagId) ?? tagId),
    })),
    links: (source.links ?? []).map((link) => ({
      id: createId("link"),
      source: idMap.get(link.source) ?? link.source,
      target: idMap.get(link.target) ?? link.target,
      sourceHandle: link.sourceHandle,
      targetHandle: link.targetHandle,
      bend: link.bend,
    })),
    bends: remapBends(source.bends, idMap),
    ...(source.groups ? { groups: source.groups.map((group) => ({ ...group, id: createId("group"), nodeIds: group.nodeIds.map((id) => idMap.get(id) ?? id) })) } : {}),
  };
  return { project: { ...project, boards: [...project.boards, mood] }, id: mood.id };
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
  const kind = options.kind ?? (board.kind === "mood" ? "image" : "sub");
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
