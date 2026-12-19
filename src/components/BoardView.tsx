import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  type Node,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo, useState } from "react";
import { addBoard, addImageNode, addMajor, addSub, boardEdges, moodFromBrainstorm, removeNode, setNodeTags, updateNode } from "../model/board";
import type { Board, BoardNode } from "../model/types";
import { useStudio } from "../state/studio";

type BubbleData = {
  label: string;
  text: string;
  imageUrl?: string;
  kind: BoardNode["kind"];
};

export function BoardView({ kind }: { kind: "brainstorm" | "mood" }) {
  const studio = useStudio();
  const project = studio.project;
  const boards = project?.boards.filter((board) => board.kind === kind) ?? [];
  const [boardId, setBoardId] = useState(boards[0]?.id ?? "");
  const [selected, setSelected] = useState<string | null>(null);
  const board = boards.find((item) => item.id === boardId) ?? boards[0];
  if (!project) return null;
  return (
    <div className="board-screen">
      <div className="outline-tools">
        <select aria-label="Board" value={board?.id ?? ""} onChange={(event) => setBoardId(event.target.value)}>
          {boards.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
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
          <button type="button" onClick={() => studio.changeProject((current) => addMajor(current, board.id, "New idea"))}>
            Add major bubble
          </button>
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
    </div>
  );
}

function BoardCanvas({
  board,
  selected,
  assetUrls,
  onSelect,
  onMove,
  onPaste,
}: {
  board: Board;
  selected: string | null;
  assetUrls: Record<string, string>;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onPaste: (file: File) => void;
}) {
  const nodes: Node<BubbleData>[] = board.nodes.map((node) => ({
    id: node.id,
    type: node.kind,
    position: { x: node.x, y: node.y },
    selected: node.id === selected,
    data: {
      label: node.label,
      text: node.text,
      kind: node.kind,
      imageUrl: node.image ? assetUrls[node.image] : undefined,
    },
  }));
  const edges = boardEdges(board.nodes).map((edge) => ({
    ...edge,
    style: { stroke: "var(--accent)", strokeWidth: 1.5 },
  }));
  const nodeTypes = useMemo<NodeTypes>(() => ({ major: MajorNode, sub: SubNode, image: ImageNode }), []);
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
        fitView
        onNodeClick={(_, node) => onSelect(node.id)}
        onPaneClick={() => onSelect(null)}
        onNodeDragStop={(_, node) => onMove(node.id, node.position.x, node.position.y)}
      >
        <Background />
        <Controls />
      </ReactFlow>
    </div>
  );
}

function MajorNode({ data }: NodeProps<Node<BubbleData>>) {
  return (
    <div className="bubble major">
      <Handle type="source" position={Position.Right} />
      {data.label || "Major"}
    </div>
  );
}

function SubNode({ data }: NodeProps<Node<BubbleData>>) {
  return (
    <div className="bubble sub">
      <Handle type="target" position={Position.Left} />
      <strong>{data.label || "Note"}</strong>
      <p>{data.text || "Add a note"}</p>
    </div>
  );
}

function ImageNode({ data }: NodeProps<Node<BubbleData>>) {
  return (
    <div className="bubble image">
      <Handle type="target" position={Position.Left} />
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
      {node.kind !== "major" && (
        <fieldset>
          <legend>Tags</legend>
          {majors.map((major) => (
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
      )}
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

