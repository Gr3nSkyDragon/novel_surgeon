import { createId } from "./ids";
import type { Board, BoardNode, Project } from "./types";

export type BoardEdge = {
  id: string;
  source: string;
  target: string;
};

export function boardEdges(nodes: BoardNode[]): BoardEdge[] {
  const majors = new Set(nodes.filter((node) => node.kind === "major").map((node) => node.id));
  const edges: BoardEdge[] = [];
  for (const node of nodes) {
    if (node.kind === "major") continue;
    for (const tagId of node.tagIds) {
      if (!majors.has(tagId)) continue;
      edges.push({ id: `${tagId}__${node.id}`, source: tagId, target: node.id });
    }
  }
  return edges;
}

export function addBoard(project: Project, kind: Board["kind"], name: string): { project: Project; id: string } {
  const board: Board = { id: createId("board"), name: name.trim() || (kind === "mood" ? "Mood board" : "Brainstorm"), kind, nodes: [] };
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

export function updateNode(project: Project, boardId: string, nodeId: string, patch: Partial<Pick<BoardNode, "label" | "text" | "x" | "y" | "image">>): Project {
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
  }));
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
  };
  return { project: { ...project, boards: [...project.boards, mood] }, id: mood.id };
}

function updateBoard(project: Project, boardId: string, change: (board: Board) => Board): Project {
  return {
    ...project,
    boards: project.boards.map((board) => (board.id === boardId ? change(board) : board)),
  };
}
