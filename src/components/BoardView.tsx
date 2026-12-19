import {
  BaseEdge,
  Background,
  ConnectionMode,
  Controls,
  Handle,
  Position,
  ReactFlow,
  getBezierPath,
  useReactFlow,
  type Connection,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useEffect, useMemo, useState } from "react";
import { addBoard, addImageNode, addLoose, addMajor, addSub, bendLink, boardEdges, boardToOpen, connectNodes, moodFromBrainstorm, removeBoard, removeLink, removeNode, renameBoard, setDefaultBoard, setNodeTags, updateNode } from "../model/board";
import { inkForPaper, type Board, type BoardNode } from "../model/types";
import { useStudio } from "../state/studio";
import { ContextMenu, type MenuItem } from "./ContextMenu";

type BubbleData = {
  label: string;
  text: string;
  imageUrl?: string;
  kind: BoardNode["kind"];
  color?: string;
};

export function BoardView({ kind }: { kind: "brainstorm" | "mood" }) {
  const studio = useStudio();
  const project = studio.project;
  const boards = project?.boards.filter((board) => board.kind === kind) ?? [];
  const [boardId, setBoardId] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null);
  const board =
    boards.find((item) => item.id === boardId) ??
    boardToOpen(project?.boards ?? [], kind, project?.defaultBoardIds?.[kind], boardId);
  if (!project) return null;
  return (
    <div className="board-screen">
      <div className="outline-tools">
        <select
          aria-label="Board"
          value={board?.id ?? ""}
          onChange={(event) => setBoardId(event.target.value)}
          onContextMenu={(event) => {
            if (!board) return;
            event.preventDefault();
            setMenu({
              x: event.clientX,
              y: event.clientY,
              items: boardMenu(board, project.defaultBoardIds?.[kind] === board.id),
            });
          }}
        >
          {boards.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
              {project.defaultBoardIds?.[kind] === item.id ? " (default)" : ""}
            </option>
          ))}
        </select>
        {board && (
          <input
            aria-label="Board name"
            value={board.name}
            onChange={(event) => studio.changeProject((current) => renameBoard(current, board.id, event.target.value))}
          />
        )}
        <button
          type="button"
          onClick={() => {
            const name = kind === "mood" ? "Mood board" : "Brainstorm";
            studio.changeProject((current) => {
              const added = addBoard(current, kind, name);
              setBoardId(added.id);
              return added.project;
            });
          }}
        >
          New board
        </button>
        {board && (
          <>
            <button type="button" onClick={() => studio.changeProject((current) => addMajor(current, board.id, "New idea"))}>
              Add major bubble
            </button>
            <button type="button" onClick={() => studio.changeProject((current) => addLoose(current, board.id))}>
              Add bubble
            </button>
            <button
              type="button"
              onClick={() => studio.changeProject((current) => setDefaultBoard(current, board.id))}
            >
              {project.defaultBoardIds?.[kind] === board.id ? "Default board" : "Set as default"}
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm(`Delete ${board.name}?`)) return;
                studio.changeProject((current) => removeBoard(current, board.id));
                setBoardId("");
                setSelected(null);
              }}
            >
              Delete board
            </button>
          </>
        )}
        {kind === "mood" && (
          <select
            aria-label="Use a brainstorm as the layout"
            defaultValue=""
            onChange={(event) => {
              const source = event.target.value;
              if (!source) return;
              studio.changeProject((current) => {
                const created = moodFromBrainstorm(current, source);
                if (created.id) setBoardId(created.id);
                return created.project;
              });
              event.target.value = "";
            }}
          >
            <option value="">Use a brainstorm as the layout</option>
            {project.boards
              .filter((item) => item.kind === "brainstorm")
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
          </select>
        )}
      </div>
      {board ? (
        <BoardCanvas
          board={board}
          selected={selected}
          assetUrls={studio.assetUrls}
          onSelect={setSelected}
          onMove={(nodeId, x, y) =>
            studio.changeProject((current) => updateNode(current, board.id, nodeId, { x, y }))
          }
          onPaste={(file) => void attachImage(studio, board.id, selected, file)}
          onConnect={(source, target, sourceHandle, targetHandle) =>
            studio.changeProject((current) => connectNodes(current, board.id, source, target, sourceHandle, targetHandle))
          }
          onBend={(linkId, bend) => studio.changeProject((current) => bendLink(current, board.id, linkId, bend))}
          onRemoveLink={(linkId) => studio.changeProject((current) => removeLink(current, board.id, linkId))}
          onEdgeMenu={(linkId, x, y) => {
            setMenu({
              x,
              y,
              items: [
                {
                  label: "Delete line",
                  onSelect: () => {
                    studio.changeProject((current) => removeLink(current, board.id, linkId));
                    setSelected(null);
                  },
                },
              ],
            });
          }}
          onNodeMenu={(nodeId, x, y) => {
            setSelected(nodeId);
            setMenu({
              x,
              y,
              items: [
                { label: "Edit", onSelect: () => setSelected(nodeId) },
                {
                  label: "Delete",
                  onSelect: () => {
                    studio.changeProject((current) => removeNode(current, board.id, nodeId));
                    setSelected(null);
                  },
                },
              ],
            });
          }}
        />
      ) : (
        <p className="empty-prose">Create a board to start mapping ideas.</p>
      )}
      {board && selected && (
        <NodeInspector
          board={board}
          nodeId={selected}
          onChange={(recipe) => studio.changeProject(recipe)}
          onClose={() => setSelected(null)}
        />
      )}
      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </div>
  );

  function boardMenu(target: Board, isDefault: boolean): MenuItem[] {
    return [
      {
        label: "Rename",
        onSelect: () => {
          const input = document.querySelector('input[aria-label="Board name"]');
          if (input instanceof HTMLInputElement) {
            input.focus();
            input.select();
          }
        },
      },
      {
        label: isDefault ? "Default board" : "Set as default",
        onSelect: () => studio.changeProject((current) => setDefaultBoard(current, target.id)),
      },
      {
        label: "Delete",
        onSelect: () => {
          if (!window.confirm(`Delete ${target.name}?`)) return;
          studio.changeProject((current) => removeBoard(current, target.id));
          setBoardId("");
          setSelected(null);
        },
      },
    ];
  }
}

function BoardCanvas({
  board,
  selected,
  assetUrls,
  onSelect,
  onMove,
  onPaste,
  onConnect,
  onBend,
  onRemoveLink,
  onNodeMenu,
  onEdgeMenu,
}: {
  board: Board;
  selected: string | null;
  assetUrls: Record<string, string>;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onPaste: (file: File) => void;
  onConnect: (source: string, target: string, sourceHandle?: string | null, targetHandle?: string | null) => void;
  onBend: (linkId: string, bend: { x: number; y: number }) => void;
  onRemoveLink: (linkId: string) => void;
  onNodeMenu: (nodeId: string, x: number, y: number) => void;
  onEdgeMenu: (linkId: string, x: number, y: number) => void;
}) {
  const [lineId, setLineId] = useState<string | null>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!lineId) return;
      if (event.key !== "Delete" && event.key !== "Backspace") return;
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      event.preventDefault();
      onRemoveLink(lineId);
      setLineId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lineId, onRemoveLink]);
  const nodes: Node<BubbleData>[] = board.nodes.map((node) => ({
    id: node.id,
    type: node.kind,
    position: { x: node.x, y: node.y },
    selected: node.id === selected,
    deletable: false,
    data: {
      label: node.label,
      text: node.text,
      kind: node.kind,
      color: node.color,
      imageUrl: node.image ? assetUrls[node.image] : undefined,
    },
  }));
  const edges: Edge<BendData>[] = boardEdges(board.nodes, board.links, board.bends).map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle,
    targetHandle: edge.targetHandle,
    type: "bend",
    selectable: true,
    deletable: true,
    selected: edge.id === lineId,
    style: { stroke: "var(--accent)", strokeWidth: edge.id === lineId ? 2.5 : 1.5 },
    data: { bend: edge.bend, onBend, onSelect: setLineId, onMenu: onEdgeMenu },
  }));
  const nodeTypes = useMemo<NodeTypes>(() => ({ major: MajorNode, sub: SubNode, image: ImageNode }), []);
  const edgeTypes = useMemo(() => ({ bend: BendableEdge }), []);
  return (
    <div
      className="board-canvas"
      onPaste={(event) => {
        const file = [...event.clipboardData.files].find((item) => item.type.startsWith("image/"));
        if (!file) return;
        event.preventDefault();
        onPaste(file);
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        fitView
        nodesConnectable
        connectionMode={ConnectionMode.Loose}
        connectionRadius={24}
        deleteKeyCode={["Delete", "Backspace"]}
        onConnect={(connection: Connection) => {
          if (connection.source && connection.target) {
            onConnect(connection.source, connection.target, connection.sourceHandle, connection.targetHandle);
          }
        }}
        onEdgesDelete={(deleted) => {
          for (const edge of deleted) onRemoveLink(edge.id);
          setLineId(null);
        }}
        onEdgeClick={(event, edge) => {
          onSelect(null);
          setLineId(edge.id);
          if (event.ctrlKey || event.metaKey) onEdgeMenu(edge.id, event.clientX, event.clientY);
        }}
        onEdgeContextMenu={(event, edge) => {
          event.preventDefault();
          setLineId(edge.id);
          onEdgeMenu(edge.id, event.clientX, event.clientY);
        }}
        onNodeClick={(_, node) => onSelect(node.id)}
        onNodeContextMenu={(event, node) => {
          event.preventDefault();
          onNodeMenu(node.id, event.clientX, event.clientY);
        }}
        onPaneClick={() => {
          onSelect(null);
          setLineId(null);
        }}
        onNodeDragStop={(_, node) => onMove(node.id, node.position.x, node.position.y)}
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}

type BendData = {
  bend?: { x: number; y: number };
  onBend: (linkId: string, bend: { x: number; y: number }) => void;
  onSelect: (linkId: string) => void;
  onMenu: (linkId: string, x: number, y: number) => void;
};

function controlOffset(distance: number, curvature = 0.25): number {
  return distance >= 0 ? 0.5 * distance : curvature * 25 * Math.sqrt(-distance);
}

function controlPoint(position: Position, x1: number, y1: number, x2: number, y2: number): [number, number] {
  switch (position) {
    case Position.Left:
      return [x1 - controlOffset(x1 - x2), y1];
    case Position.Right:
      return [x1 + controlOffset(x2 - x1), y1];
    case Position.Top:
      return [x1, y1 - controlOffset(y1 - y2)];
    case Position.Bottom:
      return [x1, y1 + controlOffset(y2 - y1)];
  }
}

function curvedPath(
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
  sourcePosition: Position,
  targetPosition: Position,
  bend: { x: number; y: number },
): string {
  if (!bend.x && !bend.y) {
    const [path] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
    return path;
  }
  const [sourceControlX, sourceControlY] = controlPoint(sourcePosition, sourceX, sourceY, targetX, targetY);
  const [targetControlX, targetControlY] = controlPoint(targetPosition, targetX, targetY, sourceX, sourceY);
  return `M${sourceX},${sourceY} C${sourceControlX + bend.x},${sourceControlY + bend.y} ${targetControlX + bend.x},${targetControlY + bend.y} ${targetX},${targetY}`;
}

const SIDES = [
  ["top", Position.Top],
  ["right", Position.Right],
  ["bottom", Position.Bottom],
  ["left", Position.Left],
] as const;

function Dots() {
  return (
    <>
      {SIDES.map(([id, position]) => (
        <Handle key={id} id={id} type="source" position={position} aria-label={`${id} dot`} />
      ))}
    </>
  );
}

function bubbleStyle(color: string | undefined): { background?: string; color?: string } {
  if (!color) return {};
  return { background: color, color: inkForPaper(color) };
}

function BendableEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style,
  data,
  selected,
}: EdgeProps<Edge<BendData>>) {
  const { screenToFlowPosition } = useReactFlow();
  const bend = data?.bend ?? { x: 0, y: 0 };
  const path = curvedPath(sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, bend);
  return (
    <>
      <BaseEdge id={id} path={path} interactionWidth={24} style={{ ...style, strokeWidth: selected ? 2.5 : 1.5 }} />
      <path
        d={path}
        fill="none"
        stroke="#000"
        strokeOpacity={0}
        strokeWidth={24}
        pointerEvents="stroke"
        className="edge-drag"
        role="button"
        aria-label="Board line"
        onPointerDown={(event) => {
          if (!data) return;
          if (event.button === 2 || event.ctrlKey || event.metaKey) {
            event.preventDefault();
            event.stopPropagation();
            data.onSelect(id);
            data.onMenu(id, event.clientX, event.clientY);
            return;
          }
          if (event.button !== 0) return;
          event.preventDefault();
          event.stopPropagation();
          data.onSelect(id);
          const start = screenToFlowPosition({ x: event.clientX, y: event.clientY });
          const origin = { ...bend };
          let moved = false;
          const move = (pointer: PointerEvent) => {
            const point = screenToFlowPosition({ x: pointer.clientX, y: pointer.clientY });
            const next = { x: origin.x + point.x - start.x, y: origin.y + point.y - start.y };
            if (Math.hypot(next.x - origin.x, next.y - origin.y) > 3) moved = true;
            if (moved) data.onBend(id, next);
          };
          const stop = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", stop);
        }}
        onContextMenu={(event) => {
          if (!data) return;
          event.preventDefault();
          event.stopPropagation();
          data.onSelect(id);
          data.onMenu(id, event.clientX, event.clientY);
        }}
      />
    </>
  );
}

function MajorNode({ data }: NodeProps<Node<BubbleData>>) {
  return (
    <div className="bubble major" style={bubbleStyle(data.color)}>
      <Dots />
      {data.label || "Major"}
    </div>
  );
}

function SubNode({ data }: NodeProps<Node<BubbleData>>) {
  return (
    <div className="bubble sub" style={bubbleStyle(data.color)}>
      <Dots />
      <strong>{data.label || "Note"}</strong>
      <p>{data.text || "Add a note"}</p>
    </div>
  );
}

function ImageNode({ data }: NodeProps<Node<BubbleData>>) {
  return (
    <div className="bubble image" style={bubbleStyle(data.color)}>
      <Dots />
      {data.imageUrl ? <img src={data.imageUrl} alt={data.text || data.label || "Mood"} /> : <span>Paste an image</span>}
      <p>{data.text || data.label}</p>
    </div>
  );
}

function NodeInspector({
  board,
  nodeId,
  onChange,
  onClose,
}: {
  board: Board;
  nodeId: string;
  onChange: (recipe: (project: import("../model/types").Project) => import("../model/types").Project) => void;
  onClose: () => void;
}) {
  const node = board.nodes.find((item) => item.id === nodeId);
  if (!node) return null;
  const majors = board.nodes.filter((item) => item.kind === "major");
  return (
    <aside className="inspector">
      <div className="outline-tools">
        <strong>{node.kind === "major" ? "Major bubble" : "Connected bubble"}</strong>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <label>
        Name
        <input
          value={node.label}
          onChange={(event) => onChange((project) => updateNode(project, board.id, node.id, { label: event.target.value }))}
        />
      </label>
      {node.kind !== "major" && (
        <label>
          Note
          <textarea
            value={node.text}
            onChange={(event) => onChange((project) => updateNode(project, board.id, node.id, { text: event.target.value }))}
          />
        </label>
      )}
      <label>
        Color
        <input
          aria-label="Bubble color"
          type="color"
          value={node.color && /^#[0-9a-fA-F]{6}$/.test(node.color) ? node.color : "#c4842d"}
          onChange={(event) => onChange((project) => updateNode(project, board.id, node.id, { color: event.target.value }))}
        />
      </label>
      <fieldset>
          <legend>{node.kind === "major" ? "Connect to" : "Tags"}</legend>
          {majors
            .filter((major) => major.id !== node.id)
            .map((major) => (
            <label key={major.id}>
              <input
                type="checkbox"
                checked={node.tagIds.includes(major.id)}
                onChange={(event) => {
                  const tagIds = event.target.checked
                    ? [...node.tagIds, major.id]
                    : node.tagIds.filter((id) => id !== major.id);
                  onChange((project) => setNodeTags(project, board.id, node.id, tagIds));
                }}
              />
              {major.label || "Major"}
            </label>
          ))}
        </fieldset>
      {node.kind === "major" && (
        <button type="button" onClick={() => onChange((project) => addSub(project, board.id, node.id))}>
          Add a connected bubble
        </button>
      )}
      <button type="button" onClick={() => onChange((project) => removeNode(project, board.id, node.id))}>
        Delete
      </button>
    </aside>
  );
}

async function attachImage(
  studio: ReturnType<typeof useStudio>,
  boardId: string,
  selected: string | null,
  file: File,
): Promise<void> {
  const path = await studio.storeImage(new Uint8Array(await file.arrayBuffer()), file.type || "image/png");
  if (!path) return;
  studio.changeProject((project) => addImageNode(project, boardId, path, selected ?? undefined));
}

