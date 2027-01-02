import { t } from "../i18n";
import { Controls, Handle, Position, ReactFlow, ReactFlowProvider, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo, type CSSProperties } from "react";
import { boardEdges, nodeSize } from "../model/board";
import { inkForPaper, type Board, type BoardNode } from "../model/types";

type Bubble = Node<{ node: BoardNode; url?: string }>;

function BubbleShown({ data: { node, url } }: NodeProps<Bubble>) {
  const kind = node.kind === "major" ? "topic" : node.kind === "sub" ? "note" : "picture";
  const style = { ...(node.color ? (kind === "picture" ? { borderColor: node.color } : { background: node.color, color: inkForPaper(node.color), borderColor: node.color }) : {}), zoom: node.scale } as CSSProperties;
  return (
    <div className={`bubble ${kind}${node.image && kind === "topic" ? " pictured" : ""}`} style={style}>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
      <Handle type="target" position={Position.Top} isConnectable={false} />
      {url && (kind === "picture" ? <div className="picture-frame"><img src={url} alt={node.text || node.label || t("Picture")} draggable={false} /></div> : <img className="inner-picture" src={url} alt="" draggable={false} />)}
      {node.label && (kind === "topic" ? <span className="topic-label">{node.label}</span> : <strong className={kind === "picture" ? "caption" : undefined}>{node.label}</strong>)}
      {node.text && kind !== "topic" && <p className={kind === "picture" ? "caption" : undefined}>{node.text}</p>}
    </div>
  );
}

const NODE_TYPES = { bubble: BubbleShown };

/** A board to look at and move around in, but not to change. */
export function ReferenceBoard({ board, assetUrls }: { board: Board; assetUrls: Record<string, string> }) {
  const nodes = useMemo<Bubble[]>(
    () =>
      board.nodes.map((node) => {
        const [width, height] = nodeSize(node);
        return { id: node.id, type: "bubble", position: { x: node.x, y: node.y }, ...(node.kind === "image" ? { width, height } : { initialWidth: width, initialHeight: height }), data: { node, url: node.image && assetUrls[node.image] } };
      }),
    [board.nodes, assetUrls],
  );
  const edges = useMemo<Edge[]>(() => boardEdges(board.nodes, board.links, board.bends).map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, type: "straight" })), [board]);
  if (!board.nodes.length) return <p className="muted">{t("This board is empty.")}</p>;
  return (
    <ReactFlowProvider>
      <div className="reference-board">
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={NODE_TYPES} fitView fitViewOptions={{ padding: 0.1, maxZoom: 1 }} minZoom={0.1} maxZoom={2.5} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false} deleteKeyCode={null} proOptions={{ hideAttribution: true }}>
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </ReactFlowProvider>
  );
}
