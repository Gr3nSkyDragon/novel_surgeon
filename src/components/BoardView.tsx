import {
  BaseEdge,
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MiniMap,
  NodeResizer,
  NodeToolbar,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  ViewportPortal,
  getBezierPath,
  useConnectionStore,
  useInternalNode,
  useReactFlow,
  useReactFlowStoreApi,
  useViewport,
  type Edge,
  type EdgeProps,
  type FinalConnectionState,
  type Node,
  type OnNodesChange,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  BUBBLE_PALETTE,
  addBoard,
  addConnectedNode,
  addNodeAt,
  bendLink,
  boardEdges,
  connectNodes,
  moodFromBrainstorm,
  moveNodes,
  nodeSize,
  removeBoard,
  removeLink,
  removeNodes,
  renameBoard,
  renameGroup,
  setDefaultBoard,
  ungroup,
  updateNode,
  type NodePatch,
} from "../model/board";
import { inkForPaper, type Board, type BoardGroup, type BoardNode, type Project } from "../model/types";
import { useStudio, useStudioActions } from "../state/studio";
import { BulbIcon, CloseIcon, FitIcon, ImageIcon, LinkIcon, MoreIcon, NoteIcon, PlusIcon, StarIcon, TopicIcon, TrashIcon } from "./Icons";

type Kind = Board["kind"];

/** Remembers the last board opened per kind for the whole session. */
const lastBoard: Partial<Record<Kind, string>> = {};

/* ------------------------------------------------------------------ */
/* Screen: board tabs + canvas                                         */
/* ------------------------------------------------------------------ */

export function BoardView({ kind }: { kind: Kind }) {
  const studio = useStudio();
  const project = studio.project;
  const boards = useMemo(() => project?.boards.filter((board) => board.kind === kind) ?? [], [project, kind]);
  const [boardId, setBoardIdState] = useState(() => lastBoard[kind] ?? "");
  const setBoardId = (id: string) => {
    lastBoard[kind] = id;
    setBoardIdState(id);
  };
  if (!project) return null;
  const defaultId = project.defaultBoardIds?.[kind];
  const board =
    boards.find((item) => item.id === boardId) ??
    boards.find((item) => item.id === defaultId) ??
    boards.find((item) => item.nodes.length > 0) ??
    boards[0];

  const createBoard = () => {
    let created = "";
    studio.changeProject(
      (current) => {
        const count = current.boards.filter((item) => item.kind === kind).length;
        const name = kind === "mood" ? (count ? `Mood Board ${count + 1}` : "Mood Board") : count ? `Ideas ${count + 1}` : "Ideas";
        const added = addBoard(current, kind, name);
        created = added.id;
        return added.project;
      },
      { label: "new board" },
    );
    if (created) setBoardId(created);
  };

  if (!board) {
    return (
      <div className="board-screen">
        <div className="board-welcome">
          {kind === "mood" ? <ImageIcon size={40} /> : <BulbIcon size={40} />}
          <h2>{kind === "mood" ? "Mood Board" : "Brainstorm"}</h2>
          <button type="button" className="primary" onClick={createBoard}>
            <PlusIcon size={16} /> {kind === "mood" ? "Start a mood board" : "Start a brainstorm"}
          </button>
          {kind === "mood" && project.boards.some((item) => item.kind === "brainstorm" && item.nodes.length > 0) && (
            <FromBrainstorm project={project} onCreated={setBoardId} />
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="board-screen">
      <BoardTabs
        kind={kind}
        boards={boards}
        active={board}
        defaultId={defaultId}
        project={project}
        onSelect={setBoardId}
        onCreate={createBoard}
      />
      <ReactFlowProvider>
        <BoardCanvas key={board.id} board={board} assetUrls={studio.assetUrls} brainstorms={project.boards.filter((item) => item.kind === "brainstorm" && item.nodes.length > 0)} onBoardCreated={setBoardId} />
      </ReactFlowProvider>
    </div>
  );
}

function FromBrainstorm({ project, onCreated }: { project: Project; onCreated: (id: string) => void }) {
  const actions = useStudioActions();
  const sources = project.boards.filter((item) => item.kind === "brainstorm" && item.nodes.length > 0);
  return (
    <div className="from-brainstorm">
      <span className="muted">Copy a brainstorm:</span>
      {sources.map((source) => (
        <button
          key={source.id}
          type="button"
          className="chip"
          onClick={() => {
            let created = "";
            actions.changeProject(
              (current) => {
                const result = moodFromBrainstorm(current, source.id);
                created = result.id;
                return result.project;
              },
              { label: "new mood board" },
            );
            if (created) onCreated(created);
          }}
        >
          {source.name}
        </button>
      ))}
    </div>
  );
}

function BoardTabs({
  kind,
  boards,
  active,
  defaultId,
  project,
  onSelect,
  onCreate,
}: {
  kind: Kind;
  boards: Board[];
  active: Board;
  defaultId?: string;
  project: Project;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  const actions = useStudioActions();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [newMenu, setNewMenu] = useState(false);
  const brainstorms = project.boards.filter((item) => item.kind === "brainstorm" && item.nodes.length > 0);
  return (
    <div className="board-tabs" role="tablist" aria-label={kind === "mood" ? "Mood Boards" : "Brainstorms"}>
      {boards.map((item) => (
        <div key={item.id} className={item.id === active.id ? "board-tab active" : "board-tab"}>
          {renaming === item.id ? (
            <input
              aria-label="Board name"
              defaultValue={item.name}
              autoFocus
              onFocus={(event) => event.target.select()}
              onBlur={(event) => {
                const value = event.target.value.trim();
                if (value && value !== item.name) {
                  actions.changeProject((current) => renameBoard(current, item.id, value), { label: "board rename" });
                }
                setRenaming(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") setRenaming(null);
              }}
            />
          ) : (
            <button
              type="button"
              role="tab"
              aria-selected={item.id === active.id}
              onClick={() => onSelect(item.id)}
              onDoubleClick={() => setRenaming(item.id)}
              title="Double-click to rename"
            >
              {defaultId === item.id && <StarIcon size={13} className="star" />}
              {item.name}
              <span className="count">{item.nodes.length}</span>
            </button>
          )}
          <span className="popover-wrap">
            <button
              type="button"
              className="icon-button tab-more"
              aria-label={`More for ${item.name}`}
              onClick={() => setMenuFor(menuFor === item.id ? null : item.id)}
              onBlur={() => window.setTimeout(() => setMenuFor((current) => (current === item.id ? null : current)), 150)}
            >
              <MoreIcon size={15} />
            </button>
            {menuFor === item.id && (
              <div className="popover-menu" role="menu">
                <button type="button" role="menuitem" onClick={() => setRenaming(item.id)}>
                  Rename
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => actions.changeProject((current) => setDefaultBoard(current, item.id), { label: "default board" })}
                >
                  {defaultId === item.id ? "Opens first ✓" : "Open this board first"}
                </button>
                {kind === "brainstorm" && (
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      let created = "";
                      actions.changeProject(
                        (current) => {
                          const result = moodFromBrainstorm(current, item.id);
                          created = result.id;
                          return result.project;
                        },
                        { label: "new mood board" },
                      );
                      if (created) {
                        lastBoard.mood = created;
                        actions.setView("mood");
                        actions.notify(`Made a mood board from ${item.name}. Paste pictures onto the bubbles.`);
                      }
                    }}
                  >
                    Make a mood board from this
                  </button>
                )}
                <button
                  type="button"
                  role="menuitem"
                  className="danger-text"
                  onClick={() => {
                    actions.changeProject((current) => removeBoard(current, item.id), { label: `deleting ${item.name}` });
                    actions.notify(`Deleted ${item.name}`, { action: { label: "Undo", run: actions.undo } });
                  }}
                >
                  Delete board
                </button>
              </div>
            )}
          </span>
        </div>
      ))}
      <span className="popover-wrap">
        <button
          type="button"
          className="board-tab-add"
          aria-label="New board"
          title="New board"
          onClick={() => (kind === "mood" && brainstorms.length > 0 ? setNewMenu((open) => !open) : onCreate())}
          onBlur={() => window.setTimeout(() => setNewMenu(false), 150)}
        >
          <PlusIcon size={16} /> New board
        </button>
        {newMenu && (
          <div className="popover-menu" role="menu">
            <button type="button" role="menuitem" onClick={onCreate}>
              Empty mood board
            </button>
            {brainstorms.map((source) => (
              <button
                key={source.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  let created = "";
                  actions.changeProject(
                    (current) => {
                      const result = moodFromBrainstorm(current, source.id);
                      created = result.id;
                      return result.project;
                    },
                    { label: "new mood board" },
                  );
                  if (created) onSelect(created);
                }}
              >
                Copy layout of “{source.name}”
              </button>
            ))}
          </div>
        )}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Canvas                                                              */
/* ------------------------------------------------------------------ */

type BubbleData = {
  node: BoardNode;
  imageUrl?: string;
  editing: boolean;
  boardKind: Kind;
};

type BubbleNode = Node<BubbleData>;

type BoardApi = {
  commit: (id: string, patch: NodePatch, label?: string) => void;
  startEdit: (id: string) => void;
  stopEdit: () => void;
  /** Escape on a brand-new bubble with nothing in it removes it again. */
  discardIfEmpty: (id: string) => void;
  addConnected: (id: string) => void;
  remove: (ids: string[]) => void;
  pickImage: (target: { nodeId?: string; x?: number; y?: number }) => void;
  previewBend: (linkId: string, bend: { x: number; y: number } | null) => void;
  commitBend: (linkId: string, bend: { x: number; y: number }) => void;
  renameGroup: (id: string, name: string) => void;
  ungroup: (id: string) => void;
  selectLine: (linkId: string | null) => void;
  removeLine: (linkId: string) => void;
  soleSelection: string | null;
  selectedLine: string | null;
};

const BoardContext = createContext<BoardApi | null>(null);
const useBoard = () => {
  const api = useContext(BoardContext);
  if (!api) throw new Error("Board is not ready.");
  return api;
};

const NODE_TYPES = { major: memo(TopicNode), sub: memo(NoteNode), image: memo(PictureNode), group: memo(GroupOutline) } as unknown as NodeTypes;
const EDGE_TYPES = { bend: BendableEdge };

function BoardCanvas({
  board,
  assetUrls,
  brainstorms,
  onBoardCreated,
}: {
  board: Board;
  assetUrls: Record<string, string>;
  brainstorms: Board[];
  onBoardCreated: (id: string) => void;
}) {
  const actions = useStudioActions();
  const flow = useReactFlow();
  const { optionsStore, connectionStore } = useReactFlowStoreApi();
  /** A dot was clicked and its line is still looking for the other end. */
  const placingLine = useConnectionStore((state) => !!state.connectionClickStartHandle);
  const dropLine = useCallback(() => optionsStore.getState().updateConnectionClickStart(null), [optionsStore]);
  const wrapper = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pickTarget = useRef<{ nodeId?: string; x?: number; y?: number }>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [lineId, setLineId] = useState<string | null>(null);
  const [bendPreview, setBendPreview] = useState<{ id: string; bend: { x: number; y: number } } | null>(null);
  const [nodes, setNodes] = useState<BubbleNode[]>([]);
  const boardRef = useRef(board);
  boardRef.current = board;
  /** A node created this turn that should become the only selection once it exists. */
  const pendingSelect = useRef<string | null>(null);

  // Rebuild React Flow nodes from the board, reusing every node object whose
  // source did not change so React Flow only re-renders what actually moved.
  // The updater stays pure (React may run it twice), so it compares against the
  // previous node's own data rather than a side cache.
  useEffect(() => {
    const want = pendingSelect.current;
    if (want && board.nodes.some((node) => node.id === want)) pendingSelect.current = null;
    setNodes((previous) => {
      const prevById = new Map(previous.map((node) => [node.id, node]));
      return board.nodes.map((source) => {
        const url = source.image ? assetUrls[source.image] : undefined;
        const editing = source.id === editingId;
        const prior = prevById.get(source.id);
        const selected = want ? source.id === want : (prior?.selected ?? false);
        if (
          prior &&
          prior.data.node === source &&
          prior.data.imageUrl === url &&
          prior.data.editing === editing &&
          prior.data.boardKind === board.kind &&
          prior.selected === selected
        ) {
          return prior;
        }
        return {
          id: source.id,
          type: source.kind,
          position: { x: source.x, y: source.y },
          selected,
          measured: prior?.measured,
          ...(source.kind === "image"
            ? { width: source.w ?? 200, height: source.h ?? 170 }
            : // A first guess at the size so a new bubble shows at once; React Flow measures the real one.
              { initialWidth: nodeSize(source)[0], initialHeight: nodeSize(source)[1] }),
          data: { node: source, imageUrl: url, editing, boardKind: board.kind },
        };
      });
    });
  }, [board.nodes, board.kind, assetUrls, editingId]);

  const edges = useMemo<Edge<BendData>[]>(() => {
    const byId = new Map(board.nodes.map((node) => [node.id, node]));
    const linkById = new Map((board.links ?? []).map((link) => [link.id, link]));
    return boardEdges(board.nodes, board.links, board.bends).map((edge) => {
      const link = linkById.get(edge.id);
      // Lines the writer did not pin to a particular dot leave from the facing sides.
      const auto = !link || (!link.sourceHandle && !link.targetHandle);
      const [sourceHandle, targetHandle] = auto ? facingSides(byId.get(edge.source), byId.get(edge.target)) : [edge.sourceHandle, edge.targetHandle];
      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        sourceHandle,
        targetHandle,
        type: "bend",
        selected: edge.id === lineId,
        data: { bend: bendPreview?.id === edge.id ? bendPreview.bend : edge.bend },
      };
    });
  }, [board.nodes, board.links, board.bends, lineId, bendPreview]);

  /** Each group's outline, drawn behind its bubbles and following them as they move. */
  const outlined = useMemo<BubbleNode[]>(() => {
    if (!board.groups?.length) return nodes;
    const outlines = board.groups.flatMap((group) => {
      const boxes = nodes
        .filter((node) => group.nodeIds.includes(node.id))
        .map(({ data, position, measured }) => {
          const [w, h] = nodeSize(data.node);
          return { x: position.x, y: position.y, right: position.x + (measured?.width ?? w), bottom: position.y + (measured?.height ?? h) };
        });
      if (!boxes.length) return [];
      const x = Math.min(...boxes.map((box) => box.x)) - 22;
      const y = Math.min(...boxes.map((box) => box.y)) - 46;
      const width = Math.max(...boxes.map((box) => box.right)) + 22 - x;
      const height = Math.max(...boxes.map((box) => box.bottom)) + 22 - y;
      const id = `outline-${group.id}`;
      return [{ id, type: "group", position: { x, y }, width, height, measured: { width, height }, zIndex: -1, draggable: false, selectable: false, focusable: false, connectable: false, data: { group } } as unknown as BubbleNode];
    });
    return [...outlines, ...nodes];
  }, [board.groups, nodes]);

  const selectedIds = useMemo(() => nodes.filter((node) => node.selected).map((node) => node.id), [nodes]);

  const change = useCallback(
    (recipe: (project: Project) => Project, label: string, coalesce?: string) => actions.changeProject(recipe, { label, coalesce }),
    [actions],
  );

  const viewportCenter = useCallback(() => {
    const rect = wrapper.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const jitter = (boardRef.current.nodes.length % 5) * 18;
    return flow.screenToFlowPosition({ x: rect.left + rect.width / 2 + jitter, y: rect.top + rect.height / 2 + jitter });
  }, [flow]);

  /** Pan (never zoom) just enough to bring a bubble, with room for its tools, into view. */
  const reveal = useCallback(
    (node: BoardNode | undefined) => {
      const rect = wrapper.current?.getBoundingClientRect();
      if (!node || !rect) return;
      const [w, h] = nodeSize(node);
      const margin = 70;
      const topLeft = flow.flowToScreenPosition({ x: node.x, y: node.y });
      const bottomRight = flow.flowToScreenPosition({ x: node.x + w, y: node.y + h });
      const inside =
        topLeft.x >= rect.left + margin &&
        topLeft.y >= rect.top + margin &&
        bottomRight.x <= rect.right - margin &&
        bottomRight.y <= rect.bottom - margin;
      if (inside) return;
      const { zoom } = flow.getViewport();
      void flow.setCenter(node.x + w / 2, node.y + h / 2, { zoom, duration: 220 });
    },
    [flow],
  );

  const selectOnly = useCallback((id: string | null) => {
    setNodes((current) => {
      if (id && !current.some((node) => node.id === id)) {
        // Not built yet (just created): select it as soon as it appears.
        pendingSelect.current = id;
        return current.map((node) => (node.selected ? { ...node, selected: false } : node));
      }
      return current.map((node) => (node.selected === (node.id === id) ? node : { ...node, selected: node.id === id }));
    });
  }, []);

  const addAt = useCallback(
    (kind: BoardNode["kind"], position: { x: number; y: number }, extra: { image?: string; text?: string } = {}) => {
      let created = "";
      change((project) => {
        const result = addNodeAt(project, boardRef.current.id, { kind, x: position.x, y: position.y, ...extra });
        created = result.id;
        return result.project;
      }, kind === "major" ? "new topic" : kind === "image" ? "new picture" : "new note");
      if (created) {
        selectOnly(created);
        if (!extra.image) setEditingId(created);
      }
      return created;
    },
    [change, selectOnly],
  );

  const addImages = useCallback(
    async (files: File[], at?: { x: number; y: number }, ontoId?: string) => {
      const images = files.filter((file) => file.type.startsWith("image/"));
      if (images.length === 0) return;
      const origin = at ?? viewportCenter();
      for (const [index, file] of images.entries()) {
        const path = await actions.storeImage(new Uint8Array(await file.arrayBuffer()), file.type || "image/png");
        if (!path) continue;
        if (ontoId && index === 0) {
          change((project) => updateNode(project, boardRef.current.id, ontoId, { image: path }), "picture");
        } else {
          addAt("image", { x: origin.x + index * 36, y: origin.y + index * 36 }, { image: path });
        }
      }
    },
    [actions, addAt, change, viewportCenter],
  );

  const api = useMemo<BoardApi>(
    () => ({
      commit: (id, patch, label = "edit") => change((project) => updateNode(project, boardRef.current.id, id, patch), label, `node:${id}`),
      startEdit: (id) => {
        setEditingId(id);
        selectOnly(id);
      },
      stopEdit: () => setEditingId(null),
      addConnected: (id) => {
        let created: BoardNode | undefined;
        change((project) => {
          const result = addConnectedNode(project, boardRef.current.id, id);
          created = result.project.boards?.find((item) => item.id === boardRef.current.id)?.nodes.find((node) => node.id === result.id);
          return result.project;
        }, "new bubble");
        if (created) {
          selectOnly(created.id);
          setEditingId(created.id);
          reveal(created);
        }
      },
      discardIfEmpty: (id) => {
        const node = boardRef.current.nodes.find((item) => item.id === id);
        if (node && node.kind !== "image" && !node.image && !node.label.trim() && !node.text.trim()) {
          change((project) => removeNodes(project, boardRef.current.id, [id]), "empty bubble");
        }
      },
      remove: (ids) => {
        if (ids.length === 0) return;
        change((project) => removeNodes(project, boardRef.current.id, ids), ids.length === 1 ? "deleting a bubble" : `deleting ${ids.length} bubbles`);
        setEditingId(null);
        actions.notify(ids.length === 1 ? "Bubble deleted" : `${ids.length} bubbles deleted`, { action: { label: "Undo", run: actions.undo } });
      },
      pickImage: (target) => {
        pickTarget.current = target;
        fileInput.current?.click();
      },
      previewBend: (id, bend) => setBendPreview(bend ? { id, bend } : null),
      commitBend: (id, bend) => {
        setBendPreview(null);
        change((project) => bendLink(project, boardRef.current.id, id, bend), "line bend");
      },
      selectLine: (id) => {
        setLineId(id);
        if (id) selectOnly(null);
      },
      renameGroup: (id, name) => change((project) => renameGroup(project, boardRef.current.id, id, name), "group name"),
      ungroup: (id) => change((project) => ungroup(project, boardRef.current.id, id), "ungrouping"),
      removeLine: (id) => {
        change((project) => removeLink(project, boardRef.current.id, id), "deleting a line");
        setLineId(null);
      },
      soleSelection: selectedIds.length === 1 && !editingId ? selectedIds[0] : null,
      selectedLine: lineId,
    }),
    [actions, change, selectOnly, selectedIds, editingId, lineId, reveal],
  );

  // Keyboard: Delete, Tab, Enter/F2, Escape, and arrow-free mind-map flow.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (document.querySelector(".modal-back")) return;
      if ((event.key === "Delete" || event.key === "Backspace") && (selectedIds.length || lineId)) {
        event.preventDefault();
        if (selectedIds.length) api.remove(selectedIds);
        else if (lineId) api.removeLine(lineId);
        return;
      }
      if (event.key === "Tab" && selectedIds.length === 1) {
        event.preventDefault();
        api.addConnected(selectedIds[0]);
        return;
      }
      if ((event.key === "Enter" || event.key === "F2") && selectedIds.length === 1) {
        event.preventDefault();
        api.startEdit(selectedIds[0]);
        return;
      }
      if (event.key === "Escape") {
        if (connectionStore.getState().connectionClickStartHandle) {
          dropLine();
          return;
        }
        selectOnly(null);
        setLineId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [api, selectedIds, lineId, selectOnly, connectionStore, dropLine]);

  const onNodesChange = useCallback<OnNodesChange<BubbleNode>>((changes) => {
    setNodes((current) => changes.applyTo(current));
  }, []);

  const onConnectEnd = useCallback(
    (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
      if (state.isValid || !state.fromNode || state.toNode) return;
      dropLine();
      const point = "changedTouches" in event ? event.changedTouches[0] : event;
      const position = flow.screenToFlowPosition({ x: point.clientX, y: point.clientY });
      const fromHandle = state.fromHandle?.id ?? "right";
      let created = "";
      change((project) => {
        const result = addConnectedNode(project, boardRef.current.id, state.fromNode!.id, {
          x: position.x - 70,
          y: position.y - 24,
          sourceHandle: fromHandle,
          targetHandle: OPPOSITE[fromHandle] ?? "left",
        });
        created = result.id;
        return result.project;
      }, "new bubble");
      if (created) {
        selectOnly(created);
        setEditingId(created);
      }
    },
    [change, dropLine, flow, selectOnly],
  );

  const isMood = board.kind === "mood";
  const empty = board.nodes.length === 0;
  const hint = editingId
    ? "Enter to finish · Shift+Enter for a new line · Esc to stop editing"
    : placingLine
      ? "Click another bubble to connect it · Esc to cancel"
      : selectedIds.length === 1
        ? "Tab adds a connected bubble · Enter edits · Delete removes"
        : lineId
          ? "Drag the line to bend it · Delete removes it"
          : "";

  return (
    <BoardContext.Provider value={api}>
      <div
        ref={wrapper}
        className={isMood ? "board-canvas mood" : "board-canvas"}
        data-board={board.name}
        onDoubleClick={(event) => {
          if (!(event.target instanceof Element) || !event.target.closest(".react-flow__pane")) return;
          const position = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
          if (isMood) api.pickImage({ x: position.x - 100, y: position.y - 85 });
          else addAt("sub", { x: position.x - 80, y: position.y - 30 });
        }}
        onPaste={(event) => {
          const target = event.target as HTMLElement;
          if (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
          const files = [...event.clipboardData.files];
          if (files.some((file) => file.type.startsWith("image/"))) {
            event.preventDefault();
            const sole = selectedIds.length === 1 ? board.nodes.find((node) => node.id === selectedIds[0]) : undefined;
            void addImages(files, undefined, sole && (sole.kind === "image" || isMood) ? sole.id : undefined);
            return;
          }
          const text = event.clipboardData.getData("text/plain").trim();
          if (text) {
            event.preventDefault();
            addAt("sub", viewportCenter(), { text: text.slice(0, 2000) });
          }
        }}
        onDragOver={(event) => {
          if ([...event.dataTransfer.items].some((item) => item.kind === "file")) {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
          }
        }}
        onDrop={(event) => {
          const files = [...event.dataTransfer.files];
          if (files.length === 0) return;
          event.preventDefault();
          const position = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
          const onto = (event.target as Element).closest?.(".react-flow__node")?.getAttribute("data-id") ?? undefined;
          void addImages(files, { x: position.x - 100, y: position.y - 85 }, onto ?? undefined);
        }}
      >
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            const target = pickTarget.current;
            const at = target.x !== undefined && target.y !== undefined ? { x: target.x, y: target.y } : undefined;
            void addImages(files, at, target.nodeId);
          }}
        />
        <ReactFlow<BubbleNode, Edge<BendData>>
          nodes={outlined}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          onNodesChange={onNodesChange}
          fitView
          fitViewOptions={{ padding: 0.25, maxZoom: 1.1 }}
          minZoom={0.15}
          maxZoom={2.5}
          zoomOnDoubleClick={false}
          deleteKeyCode={null}
          snapToGrid
          snapGrid={[8, 8]}
          nodesConnectable
          connectionMode={ConnectionMode.Loose}
          connectionRadius={36}
          // A slightly unsteady click on a dot is still a click, not a tiny drag.
          connectionDragThreshold={4}
          proOptions={{ hideAttribution: true }}
          onConnect={(connection) => {
            if (!connection.source || !connection.target) return;
            dropLine();
            change(
              (project) =>
                connectNodes(project, boardRef.current.id, connection.source, connection.target, connection.sourceHandle, connection.targetHandle),
              "new line",
            );
          }}
          onConnectEnd={onConnectEnd}
          onNodeDragStop={(_, __, dragged) =>
            change(
              (project) => moveNodes(project, boardRef.current.id, dragged.map((node) => ({ id: node.id, x: node.position.x, y: node.position.y }))),
              dragged.length > 1 ? "moving bubbles" : "moving a bubble",
            )
          }
          onNodeDoubleClick={(_, node) => node.type !== "group" && api.startEdit(node.id)}
          onNodeClick={(_, node) => {
            if (node.type === "group") return;
            setLineId(null);
            // With a line in hand, the whole bubble is a target, not just its dots.
            const from = connectionStore.getState().connectionClickStartHandle;
            if (!from || from.nodeId === node.id) return;
            const nodesById = new Map(boardRef.current.nodes.map((item) => [item.id, item]));
            const [, side] = facingSides(nodesById.get(from.nodeId), nodesById.get(node.id));
            change((project) => connectNodes(project, boardRef.current.id, from.nodeId, node.id, from.id ?? undefined, side), "new line");
            dropLine();
          }}
          onEdgeClick={(_, edge) => api.selectLine(edge.id)}
          onPaneClick={() => {
            setLineId(null);
            setEditingId(null);
          }}
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1.4} />
          <LineInHand />
          <Controls showInteractive={false} position="bottom-left" />
          {board.nodes.length > 8 && <MiniMap pannable zoomable position="bottom-right" nodeStrokeWidth={2} ariaLabel="Board overview" />}
          <Panel position="top-left" className="board-toolbar">
            {!isMood && (
              <button type="button" onClick={() => addAt("major", viewportCenter())} title="A big bubble for a character, plot or theme">
                <TopicIcon size={16} /> Topic
              </button>
            )}
            <button type="button" onClick={() => addAt("sub", viewportCenter())} title="A card with a title and a note">
              <NoteIcon size={16} /> Note
            </button>
            {isMood && (
              <button type="button" onClick={() => api.pickImage({})} title="Add one or more pictures">
                <ImageIcon size={16} /> Pictures
              </button>
            )}
            {isMood && (
              <button type="button" onClick={() => addAt("major", viewportCenter())} title="A big label to group pictures">
                <TopicIcon size={16} /> Label
              </button>
            )}
            <span className="divider" />
            <button type="button" onClick={() => void flow.fitView({ padding: 0.25, duration: 300, maxZoom: 1.1 })} title="Show the whole board">
              <FitIcon size={16} /> Fit
            </button>
          </Panel>
          {hint ? (
            <Panel position="bottom-center" className="board-hint">
              {hint}
            </Panel>
          ) : null}
        </ReactFlow>
        {empty && (
          <div className="board-empty">
            <div className="board-empty-card">
              {isMood ? (
                <>
                  <ImageIcon size={32} />
                  <h3>Add pictures</h3>
                  <div className="row">
                    <button type="button" className="primary" onClick={() => api.pickImage({})}>
                      Choose pictures
                    </button>
                    <button type="button" className="ghost" onClick={() => addAt("major", viewportCenter())}>
                      Add a label
                    </button>
                  </div>
                  {brainstorms.length > 0 && (
                    <FromBrainstormInline brainstorms={brainstorms} onCreated={onBoardCreated} />
                  )}
                </>
              ) : (
                <>
                  <BulbIcon size={32} />
                  <h3>Add a topic</h3>
                  <div className="row">
                    <button type="button" className="primary" onClick={() => addAt("major", viewportCenter())}>
                      Add a central topic
                    </button>
                    <button type="button" className="ghost" onClick={() => addAt("sub", viewportCenter())}>
                      Add a note
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </BoardContext.Provider>
  );
}

/**
 * The line between a clicked dot and the pointer. React Flow draws one while a
 * dot is dragged, but shows nothing when the writer clicks a dot and then
 * clicks where the line should go.
 */
function LineInHand() {
  const from = useConnectionStore((state) => state.connectionClickStartHandle);
  const dragging = useConnectionStore((state) => state.connection.inProgress);
  const node = useInternalNode(from?.nodeId ?? "");
  const { optionsStore } = useReactFlowStoreApi();
  const { screenToFlowPosition } = useReactFlow();
  useViewport(); // Keep the loose end under the pointer while the board pans or zooms.
  const [pointer, setPointer] = useState<{ x: number; y: number; side?: Position } | null>(null);

  useEffect(() => {
    if (!from) return;
    const move = (event: PointerEvent) => {
      const dot = event.target instanceof Element ? event.target.closest<HTMLElement>(".react-flow__handle") : null;
      if (dot && !(dot.dataset.nodeid === from.nodeId && dot.dataset.handleid === from.id)) {
        // Over another dot: land on its middle, as the finished line will.
        const rect = dot.getBoundingClientRect();
        setPointer({ x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, side: dot.dataset.handlepos as Position });
      } else {
        setPointer({ x: event.clientX, y: event.clientY });
      }
    };
    window.addEventListener("pointermove", move);
    return () => {
      window.removeEventListener("pointermove", move);
      setPointer(null);
    };
  }, [from]);

  // The bubble it started from was deleted (or undone) meanwhile.
  const orphaned = !!from && !node;
  useEffect(() => {
    if (orphaned) optionsStore.getState().updateConnectionClickStart(null);
  }, [orphaned, optionsStore]);

  const dot = node?.internals.handleBounds?.source?.find((handle) => handle.id === from?.id);
  if (!from || !node || !dot || !pointer || dragging) return null;
  const { x, y } = node.internals.positionAbsolute;
  const sourceX = x + dot.x + (dot.position === Position.Left ? 0 : dot.position === Position.Right ? dot.width : dot.width / 2);
  const sourceY = y + dot.y + (dot.position === Position.Top ? 0 : dot.position === Position.Bottom ? dot.height : dot.height / 2);
  const target = screenToFlowPosition({ x: pointer.x, y: pointer.y }, { snapToGrid: false });
  const [path] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition: dot.position,
    targetX: target.x,
    targetY: target.y,
    targetPosition: pointer.side ?? (OPPOSITE[dot.position] as Position),
  });
  return (
    <ViewportPortal>
      <svg className="line-in-hand" aria-hidden="true">
        <path d={path} />
      </svg>
    </ViewportPortal>
  );
}

function FromBrainstormInline({ brainstorms, onCreated }: { brainstorms: Board[]; onCreated: (id: string) => void }) {
  const actions = useStudioActions();
  return (
    <div className="from-brainstorm">
      <span className="muted small">Or copy the layout of:</span>
      {brainstorms.map((source) => (
        <button
          key={source.id}
          type="button"
          className="chip"
          onClick={() => {
            let created = "";
            actions.changeProject(
              (current) => {
                const result = moodFromBrainstorm(current, source.id);
                created = result.id;
                return result.project;
              },
              { label: "new mood board" },
            );
            if (created) onCreated(created);
          }}
        >
          {source.name}
        </button>
      ))}
    </div>
  );
}

const OPPOSITE: Record<string, string> = { left: "right", right: "left", top: "bottom", bottom: "top" };

function facingSides(source?: BoardNode, target?: BoardNode): [string, string] {
  if (!source || !target) return ["right", "left"];
  const [sw, sh] = nodeSize(source);
  const [tw, th] = nodeSize(target);
  const dx = target.x + tw / 2 - (source.x + sw / 2);
  const dy = target.y + th / 2 - (source.y + sh / 2);
  if (Math.abs(dx) * 0.7 >= Math.abs(dy)) return dx >= 0 ? ["right", "left"] : ["left", "right"];
  return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
}

/* ------------------------------------------------------------------ */
/* Nodes                                                               */
/* ------------------------------------------------------------------ */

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
        <Handle key={id} id={id} type="source" position={position} className="dot" aria-label={`Connect from ${id}`} />
      ))}
    </>
  );
}

function bubbleStyle(color: string | undefined): { background?: string; color?: string; borderColor?: string } {
  if (!color) return {};
  return { background: color, color: inkForPaper(color), borderColor: color };
}

function resized(node: BoardNode, by: number): number | undefined {
  const scale = Math.min(3, Math.max(0.6, Math.round(((node.scale ?? 1) + by) * 10) / 10));
  return scale === 1 ? undefined : scale;
}

function BubbleTools({ node, boardKind }: { node: BoardNode; boardKind: Kind }) {
  const board = useBoard();
  const visible = board.soleSelection === node.id;
  return (
    <NodeToolbar isVisible={visible} position={Position.Top} offset={12} className="bubble-tools">
      <div className="tool-swatches" role="group" aria-label="Color">
        <button
          type="button"
          className={!node.color ? "swatch none on" : "swatch none"}
          aria-label="No color"
          onClick={() => board.commit(node.id, { color: undefined }, "color")}
        />
        {BUBBLE_PALETTE.slice(0, 7).map((color) => (
          <button
            key={color}
            type="button"
            className={node.color === color ? "swatch on" : "swatch"}
            style={{ background: color }}
            aria-label={`Color ${color}`}
            onClick={() => board.commit(node.id, { color }, "color")}
          />
        ))}
        <label className="swatch custom" title="Any color">
          <input
            type="color"
            aria-label="Custom color"
            value={node.color && /^#[0-9a-fA-F]{6}$/.test(node.color) ? node.color : "#c4842d"}
            onChange={(event) => board.commit(node.id, { color: event.target.value }, "color")}
          />
        </label>
      </div>
      <span className="divider" />
      <button type="button" onClick={() => board.startEdit(node.id)} title="Edit (Enter)">
        Edit
      </button>
      <button type="button" onClick={() => board.addConnected(node.id)} title="Add a connected bubble (Tab)">
        <LinkIcon size={15} /> Branch
      </button>
      {node.kind !== "image" && (
        <button
          type="button"
          onClick={() => board.commit(node.id, { kind: node.kind === "major" ? "sub" : "major" }, "bubble style")}
          title={node.kind === "major" ? "Turn into a note card" : "Turn into a big topic bubble"}
        >
          {node.kind === "major" ? <NoteIcon size={15} /> : <TopicIcon size={15} />}
          {node.kind === "major" ? "Make note" : "Make topic"}
        </button>
      )}
      {node.kind !== "image" && (
        <>
          <button type="button" aria-label="Smaller" title="Smaller" disabled={(node.scale ?? 1) <= 0.6} onClick={() => board.commit(node.id, { scale: resized(node, -0.2) }, "bubble size")}>
            A−
          </button>
          <button type="button" aria-label="Larger" title="Larger" disabled={(node.scale ?? 1) >= 3} onClick={() => board.commit(node.id, { scale: resized(node, 0.2) }, "bubble size")}>
            A+
          </button>
        </>
      )}
      {(node.kind === "image" || boardKind === "mood") && (
        <button type="button" onClick={() => board.pickImage({ nodeId: node.id })}>
          <ImageIcon size={15} /> {node.image ? "Replace" : "Picture"}
        </button>
      )}
      <button type="button" className="danger-text" onClick={() => board.remove([node.id])} title="Delete (Del)">
        <TrashIcon size={15} />
      </button>
    </NodeToolbar>
  );
}

/** Inline editor shared by every bubble: commits on Enter, on blur or when closed; Escape cancels. */
function InlineEditor({ node, fields }: { node: BoardNode; fields: ("label" | "text")[] }) {
  const board = useBoard();
  const [label, setLabel] = useState(node.label);
  const [text, setText] = useState(node.text);
  const latest = useRef({ label, text });
  latest.current = { label, text };
  const done = useRef(false);
  const first = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const boardRef = useRef(board);
  boardRef.current = board;

  const save = () => {
    const { label: nextLabel, text: nextText } = latest.current;
    if (nextLabel !== node.label || nextText !== node.text) boardRef.current.commit(node.id, { label: nextLabel, text: nextText }, "bubble text");
  };
  const finish = (keep: boolean) => {
    if (done.current) return;
    done.current = true;
    if (keep) save();
    board.stopEdit();
    if (!keep) board.discardIfEmpty(node.id);
  };

  // Closing the editor any other way (clicking the board, switching views) still keeps the words.
  useEffect(() => {
    // Reset on (re)mount: StrictMode runs this cleanup once on a pretend unmount.
    done.current = false;
    return () => {
      if (!done.current) {
        done.current = true;
        save();
      }
    };
  },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // React Flow keeps a new node hidden until it is measured, and hidden fields
  // cannot take focus, so wait for it to show. Only take focus while it is still
  // on the board itself, never from something the writer clicked meanwhile.
  useEffect(() => {
    let timer = 0;
    const started = performance.now();
    const tick = () => {
      const field = first.current;
      if (!field || done.current) return;
      const active = document.activeElement;
      const boardHasFocus = !active || active === document.body || !!active.closest(".react-flow");
      if (!boardHasFocus) return;
      const shell = field.closest(".react-flow__node") as HTMLElement | null;
      const visible = !shell || getComputedStyle(shell).visibility !== "hidden";
      if (visible) {
        field.focus({ preventScroll: true });
        if (document.activeElement === field) {
          if (field instanceof HTMLInputElement) field.select();
          return;
        }
      }
      if (performance.now() - started < 5000) timer = window.setTimeout(tick, 16);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);


  return (
    <div
      className="inline-editor nodrag nowheel"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as HTMLElement | null)) finish(true);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") finish(false);
        if (event.key === "Enter" && !event.shiftKey) {
          const isTitle = (event.target as HTMLElement).dataset.field === "label";
          if (isTitle && fields.includes("text")) {
            event.preventDefault();
            (event.currentTarget.querySelector('[data-field="text"]') as HTMLTextAreaElement | null)?.focus();
            return;
          }
          event.preventDefault();
          finish(true);
        }
      }}
    >
      {fields.includes("label") && (
        <input
          ref={(element) => {
            if (element && !first.current) first.current = element;
          }}
          data-field="label"
          aria-label="Title"
          placeholder={node.kind === "major" ? "Topic" : "Title"}
          value={label}
          onChange={(event) => setLabel(event.target.value)}
        />
      )}
      {fields.includes("text") && (
        <textarea
          ref={(element) => {
            if (element && !fields.includes("label")) first.current = element;
          }}
          data-field="text"
          aria-label="Note"
          placeholder={node.kind === "image" ? "Caption" : "Write a note…"}
          value={text}
          rows={Math.min(8, Math.max(2, text.split("\n").length + 1))}
          onChange={(event) => setText(event.target.value)}
        />
      )}
    </div>
  );
}

function TopicNode({ data, selected }: NodeProps<BubbleNode>) {
  const { node, editing, boardKind } = data;
  return (
    <div className={`bubble topic${selected ? " selected" : ""}`} style={{ ...bubbleStyle(node.color), zoom: node.scale }}>
      <Dots />
      <BubbleTools node={node} boardKind={boardKind} />
      {editing ? <InlineEditor node={node} fields={["label"]} /> : <span className="topic-label">{node.label || <em className="placeholder">New topic</em>}</span>}
    </div>
  );
}

function NoteNode({ data, selected }: NodeProps<BubbleNode>) {
  const { node, editing, boardKind } = data;
  return (
    <div className={`bubble note${selected ? " selected" : ""}`} style={{ ...bubbleStyle(node.color), zoom: node.scale }}>
      <Dots />
      <BubbleTools node={node} boardKind={boardKind} />
      {editing ? (
        <InlineEditor node={node} fields={["label", "text"]} />
      ) : (
        <>
          {node.label ? <strong>{node.label}</strong> : !node.text && <strong className="placeholder">Untitled note</strong>}
          {node.text ? <p>{node.text}</p> : !node.label && <p className="placeholder">Double-click to write</p>}
        </>
      )}
    </div>
  );
}

function GroupOutline({ data }: NodeProps<Node<{ group: BoardGroup }>>) {
  const board = useBoard();
  const { group } = data;
  return (
    <div className="board-group" style={{ borderColor: group.color }}>
      <span className="board-group-name nodrag nopan">
        <input
          key={group.name}
          aria-label="Group name"
          defaultValue={group.name}
          placeholder="Name this group"
          size={Math.max(8, group.name.length)}
          onBlur={(event) => event.target.value.trim() !== group.name && board.renameGroup(group.id, event.target.value.trim())}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") event.currentTarget.value = group.name;
            if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
          }}
        />
        <button type="button" className="icon-button" aria-label={`Ungroup ${group.name || "these"}`} title="Ungroup. The bubbles stay." onClick={() => board.ungroup(group.id)}>
          <CloseIcon size={13} />
        </button>
      </span>
    </div>
  );
}

function PictureNode({ data, selected }: NodeProps<BubbleNode>) {
  const board = useBoard();
  const { node, editing, imageUrl, boardKind } = data;
  return (
    <div className={`bubble picture${selected ? " selected" : ""}`} style={node.color ? { borderColor: node.color } : undefined}>
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={120}
        minHeight={100}
        lineClassName="resize-line"
        handleClassName="resize-handle"
        onResizeEnd={(_, params) =>
          board.commit(node.id, { w: Math.round(params.width), h: Math.round(params.height), x: Math.round(params.x), y: Math.round(params.y) }, "resizing a picture")
        }
      />
      <Dots />
      <BubbleTools node={node} boardKind={boardKind} />
      <div className="picture-frame">
        {imageUrl ? (
          <img src={imageUrl} alt={node.text || node.label || "Mood picture"} draggable={false} loading="lazy" decoding="async" />
        ) : (
          <button type="button" className="picture-empty nodrag" onClick={() => board.pickImage({ nodeId: node.id })}>
            <ImageIcon size={22} />
            <span>Choose, paste or drop a picture</span>
          </button>
        )}
      </div>
      {editing ? (
        <InlineEditor node={node} fields={["text"]} />
      ) : (
        (node.text || node.label) && <p className="caption">{node.text || node.label}</p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Edges                                                               */
/* ------------------------------------------------------------------ */

type BendData = { bend?: { x: number; y: number } };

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
): { path: string; midX: number; midY: number } {
  if (!bend.x && !bend.y) {
    const [path, midX, midY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition });
    return { path, midX, midY };
  }
  const [c1x, c1y] = controlPoint(sourcePosition, sourceX, sourceY, targetX, targetY);
  const [c2x, c2y] = controlPoint(targetPosition, targetX, targetY, sourceX, sourceY);
  const p1x = c1x + bend.x;
  const p1y = c1y + bend.y;
  const p2x = c2x + bend.x;
  const p2y = c2y + bend.y;
  // Point on a cubic Bézier at t = 0.5.
  const midX = 0.125 * sourceX + 0.375 * p1x + 0.375 * p2x + 0.125 * targetX;
  const midY = 0.125 * sourceY + 0.375 * p1y + 0.375 * p2y + 0.125 * targetY;
  return { path: `M${sourceX},${sourceY} C${p1x},${p1y} ${p2x},${p2y} ${targetX},${targetY}`, midX, midY };
}

function BendableEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected }: EdgeProps<Edge<BendData>>) {
  const board = useBoard();
  const { screenToFlowPosition } = useReactFlow();
  const bend = data?.bend ?? { x: 0, y: 0 };
  const { path, midX, midY } = curvedPath(sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, bend);
  return (
    <>
      <BaseEdge id={id} path={path} className={selected ? "board-line selected" : "board-line"} />
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={22}
        pointerEvents="stroke"
        className="edge-grab"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.stopPropagation();
          board.selectLine(id);
          const start = screenToFlowPosition({ x: event.clientX, y: event.clientY });
          const origin = { ...bend };
          let latest: { x: number; y: number } | null = null;
          let frame = 0;
          const move = (pointer: PointerEvent) => {
            const point = screenToFlowPosition({ x: pointer.clientX, y: pointer.clientY });
            const next = { x: origin.x + point.x - start.x, y: origin.y + point.y - start.y };
            if (!latest && Math.hypot(next.x - origin.x, next.y - origin.y) < 4) return;
            latest = next;
            if (!frame) {
              frame = requestAnimationFrame(() => {
                frame = 0;
                if (latest) board.previewBend(id, latest);
              });
            }
          };
          const stop = () => {
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", stop);
            if (frame) cancelAnimationFrame(frame);
            if (latest) board.commitBend(id, { x: Math.round(latest.x), y: Math.round(latest.y) });
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", stop);
        }}
      />
      {selected && (
        <EdgeLabelRenderer>
          <div className="edge-tools nodrag nopan" style={{ transform: `translate(-50%, -50%) translate(${midX}px, ${midY}px)` }}>
            {(bend.x !== 0 || bend.y !== 0) && (
              <button type="button" onClick={() => board.commitBend(id, { x: 0, y: 0 })} title="Straighten the curve">
                Reset curve
              </button>
            )}
            <button type="button" className="danger-text" aria-label="Delete line" onClick={() => board.removeLine(id)}>
              <CloseIcon size={14} />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

