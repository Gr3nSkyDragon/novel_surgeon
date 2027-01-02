import { t, tn } from "../i18n";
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
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, useLayoutEffect, type ReactNode } from "react";
import {
  BUBBLE_PALETTE,
  addBoard,
  addConnectedNode,
  addNodeAt,
  bendLink,
  boardEdges,
  boardToOpen,
  colorGroup,
  connectNodes,
  connectedTo,
  defaultBoardId,
  duplicateBoard,
  groupNodes,
  groupOf,
  linesBetween,
  moveNodes,
  nodeSize,
  paintNodes,
  putPicture,
  removeBoard,
  removeLink,
  removeNodes,
  renameBoard,
  renameGroup,
  setDefaultBoard,
  takePicture,
  tidyNodes,
  toggleLine,
  ungroup,
  updateNode,
  type NodePatch,
} from "../model/board";
import { inkForPaper, type Board, type BoardGroup, type BoardNode, type Project } from "../model/types";
import { onBoardRequest, takeBoard } from "../state/boardNav";
import { useStudio, useStudioActions } from "../state/studio";
import { focusSoon } from "./focusSoon";
import { BulbIcon, CloseIcon, FitIcon, ImageIcon, LinkIcon, MoreIcon, NoteIcon, PlusIcon, StarIcon, TopicIcon, TrashIcon } from "./Icons";

/** Remembers the last board opened for the whole session. */
let lastBoard: string | undefined;

/* ------------------------------------------------------------------ */
/* Screen: board tabs + canvas                                         */
/* ------------------------------------------------------------------ */

export function BoardView() {
  const studio = useStudio();
  const project = studio.project;
  const [boardId, setBoardIdState] = useState(lastBoard);
  const setBoardId = (id: string) => {
    lastBoard = id;
    setBoardIdState(id);
  };
  // Asked for from somewhere else.
  useEffect(() => {
    const open = () => {
      const id = takeBoard();
      if (id) setBoardId(id);
    };
    open();
    return onBoardRequest(open);
  }, []);
  if (!project) return null;
  const { boards } = project;
  const defaultId = defaultBoardId(project);
  const board = boardToOpen(boards, boardId, defaultId);

  const createBoard = () => {
    let created = "";
    studio.changeProject(
      (current) => {
        const count = current.boards.length;
        const added = addBoard(current, count ? t("Ideas {count}", { count: count + 1 }) : "Ideas");
        created = added.id;
        return added.project;
      },
      { label: t("new board") },
    );
    if (created) setBoardId(created);
  };

  if (!board) {
    return (
      <div className="board-screen">
        <div className="board-welcome">
          <BulbIcon size={40} />
          <h2>{t("Board")}</h2>
          <button type="button" className="primary" onClick={createBoard}>
            <PlusIcon size={16} />{" "}{t("Start a Board")}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="board-screen">
      <BoardTabs boards={boards} active={board} defaultId={defaultId} onSelect={setBoardId} onCreate={createBoard} />
      <ReactFlowProvider>
        <BoardCanvas key={board.id} board={board} assetUrls={studio.assetUrls} />
      </ReactFlowProvider>
    </div>
  );
}

function BoardTabs({
  boards,
  active,
  defaultId,
  onSelect,
  onCreate,
}: {
  boards: Board[];
  active: Board;
  defaultId?: string;
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  const actions = useStudioActions();
  const [renaming, setRenaming] = useState<string | null>(null);
  /** The open menu, and where its button is: it floats, since the row of tabs scrolls and would cut it off. */
  const [menuFor, setMenuFor] = useState<{ id: string; left: number; top: number } | null>(null);
  return (
    <div className="board-tabs" role="tablist" aria-label={t("Boards")}>
      {boards.map((item) => (
        <div key={item.id} className={item.id === active.id ? "board-tab active" : "board-tab"}>
          {renaming === item.id ? (
            <input
              aria-label={t("Board Name")}
              defaultValue={item.name}
              autoFocus
              onFocus={(event) => event.target.select()}
              onBlur={(event) => {
                const value = event.target.value.trim();
                if (value && value !== item.name) {
                  actions.changeProject((current) => renameBoard(current, item.id, value), { label: t("board rename") });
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
              title={t("Double-Click to Rename")}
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
              aria-label={t("More for {name}", { name: item.name })}
              onClick={(event) => {
                const { left, bottom } = event.currentTarget.getBoundingClientRect();
                setMenuFor(menuFor?.id === item.id ? null : { id: item.id, left: Math.min(left, window.innerWidth - 220), top: bottom + 6 });
              }}
              onBlur={() => window.setTimeout(() => setMenuFor((current) => (current?.id === item.id ? null : current)), 150)}
            >
              <MoreIcon size={15} />
            </button>
            {menuFor?.id === item.id && (
              <div className="popover-menu board-tab-menu" role="menu" style={{ left: menuFor.left, top: menuFor.top }}>
                <button type="button" role="menuitem" onClick={() => setRenaming(item.id)}>
                  {t("Rename")}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => actions.changeProject((current) => setDefaultBoard(current, item.id), { label: t("default board") })}
                >
                  {defaultId === item.id ? t("Opens first ✓") : t("Open This Board First")}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    let created = "";
                    actions.changeProject(
                      (current) => {
                        const result = duplicateBoard(current, item.id);
                        created = result.id;
                        return result.project;
                      },
                      { label: t("duplicating a board") },
                    );
                    if (created) onSelect(created);
                  }}
                >
                  {t("Duplicate Board")}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="danger-text"
                  onClick={() => {
                    actions.changeProject((current) => removeBoard(current, item.id), { label: t("deleting {name}", { name: item.name }) });
                    actions.notify(t("Deleted {name}", { name: item.name }), { action: { label: t("Undo"), run: actions.undo } });
                  }}
                >
                  {t("Delete Board")}
                </button>
              </div>
            )}
          </span>
        </div>
      ))}
      <button type="button" className="board-tab-add" aria-label={t("New Board")} title={t("New Board")} onClick={onCreate}>
        <PlusIcon size={16} />{" "}{t("New Board")}
      </button>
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
  removePicture: (id: string) => void;
  previewBend: (linkId: string, bend: { x: number; y: number } | null) => void;
  commitBend: (linkId: string, bend: { x: number; y: number }) => void;
  renameGroup: (id: string, name: string) => void;
  ungroup: (id: string) => void;
  colorGroup: (id: string, color: string) => void;
  selectGroup: (id: string) => void;
  selectLine: (linkId: string | null) => void;
  removeLine: (linkId: string) => void;
  soleSelection: string | null;
  selectedLine: string | null;
};

const BoardContext = createContext<BoardApi | null>(null);
const useBoard = () => {
  const api = useContext(BoardContext);
  if (!api) throw new Error(t("Board is not ready."));
  return api;
};

const NODE_TYPES = { major: memo(TopicNode), sub: memo(NoteNode), image: memo(PictureNode), group: memo(GroupOutline) } as unknown as NodeTypes;
const EDGE_TYPES = { bend: BendableEdge };

function BoardCanvas({ board, assetUrls }: { board: Board; assetUrls: Record<string, string> }) {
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
          data: { node: source, imageUrl: url, editing },
        };
      });
    });
  }, [board.nodes, assetUrls, editingId]);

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
      }, kind === "major" ? t("new topic") : kind === "image" ? t("new picture") : t("new note"));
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
          change((project) => putPicture(project, boardRef.current.id, ontoId, path), t("picture"));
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
        }, t("new bubble"));
        if (created) {
          selectOnly(created.id);
          setEditingId(created.id);
          reveal(created);
        }
      },
      discardIfEmpty: (id) => {
        const node = boardRef.current.nodes.find((item) => item.id === id);
        if (node && node.kind !== "image" && !node.image && !node.label.trim() && !node.text.trim()) {
          change((project) => removeNodes(project, boardRef.current.id, [id]), t("empty bubble"));
        }
      },
      remove: (ids) => {
        if (ids.length === 0) return;
        change((project) => removeNodes(project, boardRef.current.id, ids), tn(ids.length, "deleting a bubble", "deleting {ids} bubbles", { ids: ids.length }));
        setEditingId(null);
        actions.notify(tn(ids.length, "Bubble deleted", "{ids} bubbles deleted", { ids: ids.length }), { action: { label: t("Undo"), run: actions.undo } });
      },
      pickImage: (target) => {
        pickTarget.current = target;
        fileInput.current?.click();
      },
      removePicture: (id) => change((project) => takePicture(project, boardRef.current.id, id), t("removing a picture")),
      previewBend: (id, bend) => setBendPreview(bend ? { id, bend } : null),
      commitBend: (id, bend) => {
        setBendPreview(null);
        change((project) => bendLink(project, boardRef.current.id, id, bend), t("line bend"));
      },
      selectLine: (id) => {
        setLineId(id);
        if (id) selectOnly(null);
      },
      renameGroup: (id, name) => change((project) => renameGroup(project, boardRef.current.id, id, name), t("group name")),
      ungroup: (id) => change((project) => ungroup(project, boardRef.current.id, id), t("ungrouping")),
      colorGroup: (id, color) => change((project) => colorGroup(project, boardRef.current.id, id, color), t("group color"), `group:${id}`),
      selectGroup: (id) => {
        const members = new Set(boardRef.current.groups?.find((group) => group.id === id)?.nodeIds);
        setLineId(null);
        setEditingId(null);
        setNodes((current) => current.map((node) => (node.selected === members.has(node.id) ? node : { ...node, selected: members.has(node.id) })));
      },
      removeLine: (id) => {
        change((project) => removeLink(project, boardRef.current.id, id), t("deleting a line"));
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
      }, t("new bubble"));
      if (created) {
        selectOnly(created);
        setEditingId(created);
      }
    },
    [change, dropLine, flow, selectOnly],
  );

  /** What a dragged bubble brings along, as on the phone: everything it is joined to. */
  const followers = useRef<{ id: string; x: number; y: number }[]>([]);
  /** Where the followers belong, now that the bubble they follow has moved. */
  const followed = (lead: BubbleNode) => {
    const from = followers.current.length ? boardRef.current.nodes.find((node) => node.id === lead.id) : undefined;
    return from ? followers.current.map((node) => ({ id: node.id, x: node.x + lead.position.x - from.x, y: node.y + lead.position.y - from.y })) : [];
  };
  const dropped = (moved: BubbleNode[], along: { id: string; x: number; y: number }[] = []) => {
    followers.current = [];
    const moves = [...moved.map((node) => ({ id: node.id, x: node.position.x, y: node.position.y })), ...along];
    change((project) => moveNodes(project, boardRef.current.id, moves), moves.length > 1 ? t("moving bubbles") : t("moving a bubble"));
  };

  const empty = board.nodes.length === 0;
  const hint = editingId
    ? t("Enter to finish · Shift+Enter for a new line")
    : placingLine
      ? t("Click another bubble to connect it · Esc to cancel")
      : selectedIds.length === 1
        ? t("Tab adds · Enter edits · Alt+drag moves it alone · Ctrl+click selects more")
        : lineId
          ? t("Drag the line to bend it · Delete removes it")
          : "";

  return (
    <BoardContext.Provider value={api}>
      <div
        ref={wrapper}
        className="board-canvas"
        data-board={board.name}
        onDoubleClick={(event) => {
          if (!(event.target instanceof Element) || !event.target.closest(".react-flow__pane")) return;
          const position = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
          addAt("sub", { x: position.x - 80, y: position.y - 30 });
        }}
        onPaste={(event) => {
          const target = event.target as HTMLElement;
          if (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName)) return;
          const files = [...event.clipboardData.files];
          if (files.some((file) => file.type.startsWith("image/"))) {
            event.preventDefault();
            void addImages(files, undefined, selectedIds.length === 1 ? selectedIds[0] : undefined);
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
          void addImages(files, { x: position.x - 100, y: position.y - 85 }, board.nodes.some((node) => node.id === onto) ? onto : undefined);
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
              t("new line"),
            );
          }}
          onConnectEnd={onConnectEnd}
          onNodeDragStart={(event, node, dragged) => {
            // Several chosen move by themselves, and so does one dragged with Alt.
            const along = dragged.length > 1 || event.altKey ? [] : connectedTo(boardRef.current, node.id).filter((id) => id !== node.id);
            followers.current = boardRef.current.nodes.filter((item) => along.includes(item.id));
          }}
          onNodeDrag={(_, node) => {
            const spots = new Map(followed(node).map((spot) => [spot.id, spot]));
            if (!spots.size) return;
            setNodes((current) =>
              current.map((item) => {
                const spot = spots.get(item.id);
                return spot ? { ...item, position: { x: spot.x, y: spot.y } } : item;
              }),
            );
          }}
          onNodeDragStop={(_, node, dragged) => dropped(dragged, followed(node))}
          onSelectionDragStop={(_, dragged) => dropped(dragged)}
          onNodeContextMenu={(event, node) => {
            event.preventDefault();
            if (node.type === "group") return;
            setLineId(null);
            // One of several already chosen keeps them all, with their shared menu.
            setNodes((current) => (current.some((item) => item.id === node.id && item.selected) ? current : current.map((item) => (item.selected === (item.id === node.id) ? item : { ...item, selected: item.id === node.id }))));
          }}
          onSelectionContextMenu={(event) => event.preventDefault()}
          onNodeDoubleClick={(_, node) => node.type !== "group" && api.startEdit(node.id)}
          onNodeClick={(_, node) => {
            if (node.type === "group") return;
            setLineId(null);
            // With a line in hand, the whole bubble is a target, not just its dots.
            const from = connectionStore.getState().connectionClickStartHandle;
            if (!from || from.nodeId === node.id) return;
            const nodesById = new Map(boardRef.current.nodes.map((item) => [item.id, item]));
            const [, side] = facingSides(nodesById.get(from.nodeId), nodesById.get(node.id));
            change((project) => connectNodes(project, boardRef.current.id, from.nodeId, node.id, from.id ?? undefined, side), t("new line"));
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
          {selectedIds.length > 1 && !editingId && (
            <SeveralTools
              board={board}
              ids={selectedIds}
              onColor={(color) => change((project) => paintNodes(project, boardRef.current.id, selectedIds, color), "color", "paint")}
              onLine={() => change((project) => toggleLine(project, boardRef.current.id, selectedIds[0], selectedIds[1]), t("a line"))}
              onGroup={() => {
                let created = "";
                change((project) => {
                  const result = groupNodes(project, boardRef.current.id, selectedIds);
                  created = result.id;
                  return result.project;
                }, "grouping");
                focusSoon(`[data-group-name="${created}"]`);
              }}
              onTidy={() =>
                change(
                  (project) =>
                    tidyNodes(project, boardRef.current.id, selectedIds, (node) => {
                      const drawn = flow.getInternalNode(node.id)?.measured;
                      const [w, h] = nodeSize(node);
                      return [drawn?.width ?? w, drawn?.height ?? h];
                    }),
                  t("tidying bubbles"),
                )
              }
            />
          )}
          <Controls showInteractive={false} position="bottom-left" />
          {board.nodes.length > 8 && <MiniMap pannable zoomable position="bottom-right" nodeStrokeWidth={2} ariaLabel={t("Board Overview")} />}
          <Panel position="top-left" className="board-toolbar">
            <button type="button" onClick={() => addAt("major", viewportCenter())} title={t("A big bubble for a character, plot, or theme")}>
              <TopicIcon size={16} />{" "}{t("Topic")}
            </button>
            <button type="button" onClick={() => addAt("sub", viewportCenter())} title={t("A card with a title and a note")}>
              <NoteIcon size={16} />{" "}{t("Note")}
            </button>
            <button type="button" onClick={() => api.pickImage({})} title={t("Add One or More Pictures")}>
              <ImageIcon size={16} />{" "}{t("Pictures")}
            </button>
            <span className="divider" />
            <button type="button" onClick={() => void flow.fitView({ padding: 0.25, duration: 300, maxZoom: 1.1 })} title={t("Show the Whole Board")}>
              <FitIcon size={16} />{" "}{t("Fit")}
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
              <BulbIcon size={32} />
              <h3>{t("Add an Idea")}</h3>
              <p className="muted small">{t("Double-click anywhere, or start with one of these.")}</p>
              <div className="row">
                <button type="button" className="primary" onClick={() => addAt("major", viewportCenter())}>
                  {t("Add a Topic")}
                </button>
                <button type="button" className="ghost" onClick={() => addAt("sub", viewportCenter())}>
                  {t("Add a Note")}
                </button>
                <button type="button" className="ghost" onClick={() => api.pickImage({})}>
                  {t("Choose Pictures")}
                </button>
              </div>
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
        <Handle key={id} id={id} type="source" position={position} className="dot" aria-label={t("Connect from {id}", { id })} />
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

/** The board's colors, no color, and any color at all. */
function Swatches({ color, onColor }: { /** Null when several bubbles differ. */ color: string | undefined | null; onColor: (color: string | undefined) => void }) {
  // Folded to the color in use until it is clicked, so the menu stays short.
  const [open, setOpen] = useState(false);
  const pick = (next: string | undefined) => {
    onColor(next);
    setOpen(false);
  };
  const button = (
    <button type="button" className="tool-color" aria-expanded={open} title={t("Change the Color")} onClick={() => setOpen(!open)}>
      <span className={color ? "swatch" : "swatch none"} style={color ? { background: color } : undefined} aria-hidden="true" />{" "}{t("Color")}
    </button>
  );
  if (!open) return button;
  return (
    <>
    {button}
    <div className="tool-swatches" role="group" aria-label={t("Color")}>
      <button type="button" className={color === undefined ? "swatch none on" : "swatch none"} aria-label={t("No Color")} autoFocus onClick={() => pick(undefined)} />
      {BUBBLE_PALETTE.slice(0, 7).map((item) => (
        <button key={item} type="button" className={color === item ? "swatch on" : "swatch"} style={{ background: item }} aria-label={t("Color {item}", { item })} onClick={() => pick(item)} />
      ))}
      <label className="swatch custom" title={t("Any Color")}>
        <input type="color" aria-label={t("Custom Color")} value={hexOr(color)} onChange={(event) => onColor(event.target.value)} />
      </label>
    </div>
    </>
  );
}

const hexOr = (color: string | undefined | null) => (color && /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#c4842d");

/** The menu over a bubble, nudged sideways where it would run off the edge of the board. */
function ToolMenu({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [nudge, setNudge] = useState(0);
  // Drawn again each time the board moves, and measured each time.
  useViewport();
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const menu = box.current?.getBoundingClientRect();
      const board = box.current?.closest(".board-canvas")?.getBoundingClientRect();
      if (!menu || !board) return;
      const [left, right] = [menu.left - nudge, menu.right - nudge];
      const next = left < board.left + 8 ? board.left + 8 - left : right > board.right - 8 ? Math.max(board.left + 8 - left, board.right - 8 - right) : 0;
      if (Math.abs(next - nudge) > 1) setNudge(next);
    });
    return () => cancelAnimationFrame(frame);
  });
  return (
    <div ref={box} className="bubble-tools" style={nudge ? { transform: `translateX(${nudge}px)` } : undefined}>
      {children}
    </div>
  );
}

/** What can be done with several bubbles at once. */
function SeveralTools({ board, ids, onColor, onLine, onGroup, onTidy }: { board: Board; ids: string[]; onColor: (color: string | undefined) => void; onLine: () => void; onGroup: () => void; onTidy: () => void }) {
  const { remove, ungroup } = useBoard();
  const colors = new Set(board.nodes.filter((node) => ids.includes(node.id)).map((node) => node.color));
  const group = groupOf(board, ids);
  const { zoom } = useViewport();
  // Clear of the group's name, which sits above its bubbles.
  return (
    <NodeToolbar nodeId={ids} isVisible position={Position.Top} offset={group ? 12 + 46 * zoom : 12}>
      <ToolMenu>
      <Swatches color={colors.size === 1 ? [...colors][0] : null} onColor={onColor} />
      <span className="divider" />
      {ids.length === 2 && (
        <button type="button" onClick={onLine}>
          <LinkIcon size={15} /> {linesBetween(board, ids[0], ids[1]).length ? t("Disconnect") : t("Connect")}
        </button>
      )}
      <button type="button" onClick={group ? () => ungroup(group.id) : onGroup} title={group ? t("The bubbles stay") : t("Group These Under a Name")}>
        {group ? t("Ungroup") : t("Group")}
      </button>
      <button type="button" onClick={onTidy} title={t("Move these apart until none overlap")}>
        {t("Tidy")}
      </button>
      <button type="button" className="danger-text" aria-label={t("Delete {ids} Bubbles", { ids: ids.length })} title={t("Delete (Del)")} onClick={() => remove(ids)}>
        <TrashIcon size={15} />
      </button>
      </ToolMenu>
    </NodeToolbar>
  );
}

function BubbleTools({ node }: { node: BoardNode }) {
  const board = useBoard();
  const visible = board.soleSelection === node.id;
  return (
    <NodeToolbar isVisible={visible} position={Position.Top} offset={12}>
      <ToolMenu>
      <Swatches color={node.color} onColor={(color) => board.commit(node.id, { color }, t("color"))} />
      <span className="divider" />
      <button type="button" onClick={() => board.startEdit(node.id)} title={t("Edit (Enter)")}>
        {t("Edit")}
      </button>
      <button type="button" onClick={() => board.addConnected(node.id)} title={t("Add a Connected Bubble (Tab)")}>
        <LinkIcon size={15} />{" "}{t("Branch")}
      </button>
      {node.kind !== "image" && (
        <button
          type="button"
          onClick={() => board.commit(node.id, { kind: node.kind === "major" ? "sub" : "major" }, t("bubble style"))}
          title={node.kind === "major" ? t("Turn into a Note Card") : t("Turn into a big topic bubble")}
        >
          {node.kind === "major" ? <NoteIcon size={15} /> : <TopicIcon size={15} />}
          {node.kind === "major" ? t("Make Note") : t("Make Topic")}
        </button>
      )}
      {node.kind !== "image" && (
        <>
          <button type="button" aria-label={t("Smaller")} title={t("Smaller")} disabled={(node.scale ?? 1) <= 0.6} onClick={() => board.commit(node.id, { scale: resized(node, -0.2) }, t("bubble size"))}>
            A−
          </button>
          <button type="button" aria-label={t("Larger")} title={t("Larger")} disabled={(node.scale ?? 1) >= 3} onClick={() => board.commit(node.id, { scale: resized(node, 0.2) }, t("bubble size"))}>
            A+
          </button>
        </>
      )}
      <button type="button" onClick={() => board.pickImage({ nodeId: node.id })} title={node.image ? t("Choose Another Picture") : t("Put a Picture in This")}>
        <ImageIcon size={15} /> {node.image ? t("Replace") : t("Picture")}
      </button>
      {node.image && (
        <button type="button" onClick={() => board.removePicture(node.id)}>
          {t("Remove Picture")}
        </button>
      )}
      <button type="button" className="danger-text" onClick={() => board.remove([node.id])} title={t("Delete (Del)")}>
        <TrashIcon size={15} />
      </button>
      </ToolMenu>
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
    if (nextLabel !== node.label || nextText !== node.text) boardRef.current.commit(node.id, { label: nextLabel, text: nextText }, t("bubble text"));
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
          aria-label={t("Title")}
          placeholder={node.kind === "major" ? t("Topic") : t("Title")}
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
          aria-label={t("Note")}
          placeholder={node.kind === "image" ? t("Caption") : t("Write a note…")}
          value={text}
          rows={Math.min(8, Math.max(2, text.split("\n").length + 1))}
          onChange={(event) => setText(event.target.value)}
        />
      )}
    </div>
  );
}

function TopicNode({ data, selected }: NodeProps<BubbleNode>) {
  const { node, editing, imageUrl } = data;
  return (
    <div className={`bubble topic${node.image ? " pictured" : ""}${selected ? " selected" : ""}`} style={{ ...bubbleStyle(node.color), zoom: node.scale }}>
      <Dots />
      <BubbleTools node={node} />
      <InnerPicture node={node} url={imageUrl} />
      {editing ? <InlineEditor node={node} fields={["label"]} /> : (node.label || !node.image) && <span className="topic-label">{node.label || <em className="placeholder">{t("New topic")}</em>}</span>}
    </div>
  );
}

function NoteNode({ data, selected }: NodeProps<BubbleNode>) {
  const { node, editing, imageUrl } = data;
  return (
    <div className={`bubble note${selected ? " selected" : ""}`} style={{ ...bubbleStyle(node.color), zoom: node.scale }}>
      <Dots />
      <BubbleTools node={node} />
      <InnerPicture node={node} url={imageUrl} />
      {editing ? (
        <InlineEditor node={node} fields={["label", "text"]} />
      ) : (
        <>
          {node.label ? <strong>{node.label}</strong> : !node.text && !node.image && <strong className="placeholder">{t("Untitled Note")}</strong>}
          {node.text ? <p>{node.text}</p> : !node.label && !node.image && <p className="placeholder">{t("Double-click to write")}</p>}
        </>
      )}
    </div>
  );
}

/** The picture in a topic or a note, above its words. */
function InnerPicture({ node, url }: { node: BoardNode; url?: string }) {
  return node.image && url ? <img className="inner-picture" src={url} alt={node.label || node.text || t("Picture")} draggable={false} decoding="async" /> : null;
}

function GroupOutline({ data }: NodeProps<Node<{ group: BoardGroup }>>) {
  const board = useBoard();
  const { group } = data;
  return (
    <div className="board-group" style={{ borderColor: group.color }}>
      <span className="board-group-name nodrag nopan">
        <label className="group-color" title={t("Group Color")} style={{ background: group.color }}>
          <input type="color" aria-label={t("Group Color")} value={hexOr(group.color)} onChange={(event) => board.colorGroup(group.id, event.target.value)} />
        </label>
        <input
          data-group-name={group.id}
          key={group.name}
          aria-label={t("Group Name")}
          defaultValue={group.name}
          placeholder={t("Name this group")}
          size={Math.max(8, group.name.length)}
          onBlur={(event) => event.target.value.trim() !== group.name && board.renameGroup(group.id, event.target.value.trim())}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === "Escape") event.currentTarget.value = group.name;
            if (event.key === "Enter" || event.key === "Escape") event.currentTarget.blur();
          }}
        />
        <button type="button" className="group-select" title={t("Select the Whole Group")} onClick={() => board.selectGroup(group.id)}>
          {t("Select")}
        </button>
        <button type="button" className="icon-button" aria-label={t("Ungroup {name}", { name: group.name || t("these") })} title={t("Ungroup. The bubbles stay.")} onClick={() => board.ungroup(group.id)}>
          <CloseIcon size={13} />
        </button>
      </span>
    </div>
  );
}

function PictureNode({ data, selected }: NodeProps<BubbleNode>) {
  const board = useBoard();
  const { node, editing, imageUrl } = data;
  return (
    <div className={`bubble picture${selected ? " selected" : ""}`} style={node.color ? { borderColor: node.color } : undefined}>
      <NodeResizer
        isVisible={selected && !editing}
        minWidth={120}
        minHeight={100}
        lineClassName="resize-line"
        handleClassName="resize-handle"
        onResizeEnd={(_, params) =>
          board.commit(node.id, { w: Math.round(params.width), h: Math.round(params.height), x: Math.round(params.x), y: Math.round(params.y) }, t("resizing a picture"))
        }
      />
      <Dots />
      <BubbleTools node={node} />
      <div className="picture-frame">
        {imageUrl ? (
          <img src={imageUrl} alt={node.text || node.label || t("Picture")} draggable={false} loading="lazy" decoding="async" />
        ) : (
          <button type="button" className="picture-empty nodrag" onClick={() => board.pickImage({ nodeId: node.id })}>
            <ImageIcon size={22} />
            <span>{t("Choose, Paste or Drop a Picture")}</span>
          </button>
        )}
      </div>
      {editing ? (
        <InlineEditor node={node} fields={node.label ? ["label", "text"] : ["text"]} />
      ) : (
        <>
          {node.label && <strong className="caption">{node.label}</strong>}
          {node.text && <p className="caption">{node.text}</p>}
        </>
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
              <button type="button" onClick={() => board.commitBend(id, { x: 0, y: 0 })} title={t("Straighten the Curve")}>
                {t("Reset Curve")}
              </button>
            )}
            <button type="button" className="danger-text" aria-label={t("Delete Line")} onClick={() => board.removeLine(id)}>
              <CloseIcon size={14} />
            </button>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

