import { t } from "../i18n";
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useInternalNode,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { bible, byName, entryById, type Entry } from "../model/bible";
import { addRelation, choiceOf, chooseRelation, clearMapPlaces, mapEntries, mapLayout, otherEnd, placeOnMap, RELATION_CHOICES, RELATION_KINDS, relationKind, relationsOf, removeRelation, updateRelation, type Relation, type RelationChoice, type RelationKind } from "../model/relations";
import { addRelationChange, entryAt, inOrder, relationAt, relationTurns, removeRelationChange, updateRelationChange, type RelationChange } from "../model/changes";
import { storyOrder } from "../model/plotting";
import type { Project } from "../model/types";
import { useStudio, useStudioActions } from "../state/studio";
import { ChapterOptions } from "./EntryChanges";
import { CloseIcon } from "./Icons";

const nameOf = (entry: Entry | undefined) => entry?.name.trim() || t("Unnamed");

/** One link's kind and note, changed in place. */
/** `of` is whose page it is on. On the map it is nobody's, so a parent is named. */
export function RelationFields({ project, relation, label, of }: { project: Project; relation: Relation; label: string; of?: string }) {
  const actions = useStudioActions();
  const viewer = of ?? relation.to;
  return (
    <div className="relation-row">
      <span className="relation-who" title={label}>
        {label}
      </span>
      <select
        value={choiceOf(relation, viewer)}
        aria-label={t("Relationship with {label}", { label })}
        style={{ borderColor: relationKind(relation.kind).hex }}
        onChange={(event) => actions.changeProject((current) => chooseRelation(current, relation, viewer, event.target.value as RelationChoice), { label: t("the relationship") })}
      >
        {RELATION_CHOICES.map((kind) => (
          <option key={kind.id} value={kind.id}>
            {!of && (kind.id === "parent" || kind.id === "child") ? t("{nameOf} is the parent", { nameOf: nameOf(entryById(project, kind.id === "parent" ? otherEnd(relation, viewer) : viewer)) }) : kind.label}
          </option>
        ))}
      </select>
      <input
        value={relation.note ?? ""}
        maxLength={500}
        placeholder={t("Brother, owes him money…")}
        aria-label={t("About {label}", { label })}
        onChange={(event) => actions.changeProject((current) => updateRelation(current, relation.id, { note: event.target.value }), { label: t("the relationship"), coalesce: `relation:${relation.id}` })}
      />
      <button type="button" className="ghost icon-button" aria-label={t("Remove the Link with {label}", { label })} title={t("Remove")} onClick={() => actions.changeProject((current) => removeRelation(current, relation.id), { label: t("a relationship") })}>
        <CloseIcon size={13} />
      </button>
      {inOrder(project, relation.changes ?? []).map((change) => (
        <RelationTurn key={change.id} project={project} relation={relation} change={change} label={label} />
      ))}
      <select className="bible-chip-add relation-turn-add" value="" aria-label={t("Changes with {label}, from a Chapter On", { label })} onChange={(event) => event.target.value && actions.changeProject((current) => addRelationChange(current, relation.id, event.target.value), { label: t("how a relationship turns") })}>
        <option value="">{t("Changes in…")}</option>
        <ChapterOptions project={project} />
      </select>
    </div>
  );
}

/** How a link stands from a chapter on. */
function RelationTurn({ project, relation, change, label }: { project: Project; relation: Relation; change: RelationChange; label: string }) {
  const actions = useStudioActions();
  const set = (patch: Partial<RelationChange>, coalesce?: string) => actions.changeProject((current) => updateRelationChange(current, relation.id, change.id, patch), { label: t("how a relationship turns"), coalesce });
  return (
    <>
      <select className="relation-turn-from" value={change.chapterId} aria-label={t("When It Changes with {label}", { label })} onChange={(event) => set({ chapterId: event.target.value })}>
        {!storyOrder(project).includes(change.chapterId) && <option value={change.chapterId}>{t("Chapter no longer in the book")}</option>}
        <ChapterOptions project={project} />
      </select>
      <select value={change.kind} aria-label={t("Relationship with {label} from Then On", { label })} style={{ borderColor: relationKind(change.kind).hex }} onChange={(event) => set({ kind: event.target.value as RelationKind })}>
        {RELATION_KINDS.filter((kind) => kind.id !== "parent" || change.kind === "parent").map((kind) => (
          <option key={kind.id} value={kind.id}>
            {kind.label}
          </option>
        ))}
      </select>
      <input value={change.note ?? ""} maxLength={500} placeholder={t("What happened")} aria-label={t("About {label} from Then On", { label })} onChange={(event) => set({ note: event.target.value }, `turn:${change.id}`)} />
      <button type="button" className="ghost icon-button" aria-label={t("Remove This Change with {label}", { label })} title={t("Remove")} onClick={() => actions.changeProject((current) => removeRelationChange(current, relation.id, change.id), { label: t("how a relationship turns") })}>
        <CloseIcon size={13} />
      </button>
    </>
  );
}

/** On an entry's own page: everyone it is linked to. */
export function EntryRelations({ entry, project }: { entry: Entry; project: Project }) {
  const actions = useStudioActions();
  const links = relationsOf(project, entry.id);
  const others = bible(project)
    .entries.filter((item) => item.id !== entry.id && item.name.trim() && (entry.kind === "character" || item.kind === "character"))
    .sort(byName);
  if (!links.length && (entry.kind !== "character" || !others.length)) return null;
  return (
    <section className="bible-entry-section">
      <h3>{t("Who They Know")}</h3>
      {links.map((relation) => (
        <RelationFields key={relation.id} of={entry.id} project={project} relation={relation} label={nameOf(entryById(project, otherEnd(relation, entry.id)))} />
      ))}
      <select className="bible-chip-add" value="" aria-label={t("Add Someone They Know")} onChange={(event) => event.target.value && actions.changeProject((current) => addRelation(current, entry.id, event.target.value).project, { label: t("a relationship") })}>
        <option value="">{t("Add Someone")}</option>
        {others.map((item) => (
          <option key={item.id} value={item.id}>
            {nameOf(item)}
          </option>
        ))}
      </select>
    </section>
  );
}

type PersonNode = Node<{ name: string; line: string; picture?: string }>;
type LinkEdge = Edge<{ relation: Relation; /** Which of the links between these two it is, so they lie side by side. */ lane: number }>;

const SIDES = [Position.Top, Position.Right, Position.Bottom, Position.Left];

function Person({ data, selected }: NodeProps<PersonNode>) {
  return (
    <div className={selected ? "person selected" : "person"}>
      {SIDES.map((side) => (
        <Handle key={side} id={side} type="source" position={side} className="dot" />
      ))}
      {data.picture && <img src={data.picture} alt="" draggable={false} />}
      <div>
        <strong>{data.name}</strong>
        {data.line && <span>{data.line}</span>}
      </div>
    </div>
  );
}

/** A straight line from the middle of one to the middle of the other; the names lie on top of its ends. */
function LinkLine({ source, target, data, selected }: EdgeProps<LinkEdge>) {
  const from = useInternalNode(source);
  const to = useInternalNode(target);
  if (!from || !to || !data) return null;
  const middle = (node: typeof from) => ({ x: node.internals.positionAbsolute.x + (node.measured.width ?? 0) / 2, y: node.internals.positionAbsolute.y + (node.measured.height ?? 0) / 2 });
  const [a, b] = [middle(from), middle(to)];
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const shift = data.lane * 18;
  const [dx, dy] = [(-(b.y - a.y) / length) * shift, ((b.x - a.x) / length) * shift];
  const path = `M ${a.x + dx} ${a.y + dy} L ${b.x + dx} ${b.y + dy}`;
  // Two links between the same people have their labels at different points along the way, so neither hides the other.
  const along = 0.5 + data.lane * 0.28;
  const kind = relationKind(data.relation.kind);
  return (
    <>
      <path d={path} className="react-flow__edge-path" style={{ stroke: kind.hex, strokeWidth: selected ? 4 : 2.5, strokeDasharray: kind.dash }} />
      <path d={path} className="react-flow__edge-interaction" fill="none" strokeOpacity={0} strokeWidth={20} />
      <EdgeLabelRenderer>
        <span className="relation-label" style={{ borderColor: kind.hex, transform: `translate(-50%, -50%) translate(${a.x + (b.x - a.x) * along + dx}px, ${a.y + (b.y - a.y) * along + dy}px)` }}>
          {data.relation.note || kind.label}
        </span>
      </EdgeLabelRenderer>
    </>
  );
}

const NODE_TYPES = { person: Person };
const EDGE_TYPES = { link: LinkLine };

/** The Story Bible's Relationships tab: who knows whom, as a map. */
export function RelationshipMap({ onOpen }: { onOpen: (id: string) => void }) {
  const { project } = useStudio();
  if (!project) return null;
  if (mapEntries(project).length < 2) return <p className="muted bible-hint bible-entry-empty">{t("Add two characters, then draw lines between them here.")}</p>;
  return (
    <ReactFlowProvider>
      <MapCanvas project={project} onOpen={onOpen} />
    </ReactFlowProvider>
  );
}

function MapCanvas({ project, onOpen }: { project: Project; onOpen: (id: string) => void }) {
  const studio = useStudio();
  const [chosen, setChosen] = useState<string | null>(null);
  /** The chapter to see everyone in, or the start. */
  const [asOf, setAsOf] = useState<string | null>(null);
  const [nodes, setNodes] = useState<PersonNode[]>([]);
  const book = project.bible;
  const { assetUrls } = studio;
  useEffect(() => {
    const spots = mapLayout(project);
    setNodes((old) => {
      const before = new Map(old.map((node) => [node.id, node]));
      return mapEntries(project).map((own) => entryAt(project, own, asOf).entry).map((entry) => ({
        id: entry.id,
        type: "person",
        position: spots.get(entry.id)!,
        selected: before.get(entry.id)?.selected,
        measured: before.get(entry.id)?.measured,
        data: { name: nameOf(entry), line: entry.role ?? "", picture: [entry.picture, ...(entry.images ?? [])].map((path) => path && assetUrls[path]).find(Boolean) || undefined },
      }));
    });
    // Only the Story Bible is on the map; typing in a chapter leaves it alone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, assetUrls, asOf]);
  const edges = useMemo<LinkEdge[]>(() => {
    const links = (book?.relations ?? []).map((relation) => relationAt(project, relation, asOf));
    const pair = (item: Relation) => [item.from, item.to].sort().join("|");
    return links.map((relation) => {
      const together = links.filter((item) => pair(item) === pair(relation));
      // Measured from the same end, so two lines drawn opposite ways still lie apart.
      const [source, target] = [relation.from, relation.to].sort();
      return { id: relation.id, source, target, type: "link", selected: relation.id === chosen, data: { relation, lane: together.indexOf(relation) - (together.length - 1) / 2 } };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.relations, project.plotting, project.acts, chosen, asOf]);
  const onNodesChange = useCallback<OnNodesChange<PersonNode>>((changes) => setNodes((current) => changes.applyTo(current)), []);
  const current = relationsOf(project).find((item) => item.id === chosen);
  const turns = relationTurns(project);
  return (
    <div className="relation-map">
      <ReactFlow<PersonNode, LinkEdge>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        onNodesChange={onNodesChange}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
        minZoom={0.15}
        maxZoom={2}
        zoomOnDoubleClick={false}
        deleteKeyCode={null}
        // A chosen line stays behind the names it joins.
        elevateEdgesOnSelect={false}
        connectionMode={ConnectionMode.Loose}
        connectionRadius={40}
        proOptions={{ hideAttribution: true }}
        onConnect={({ source, target }) => {
          if (!source || !target || source === target) return;
          let id = "";
          studio.changeProject(
            (draft) => {
              const added = addRelation(draft, source, target);
              id = added.id;
              return added.project;
            },
            { label: t("a relationship") },
          );
          setChosen(id);
        }}
        onNodeDragStop={(_, node, dragged) => studio.changeProject((draft) => (dragged.length ? dragged : [node]).reduce((next, item) => placeOnMap(next, item.id, item.position), draft), { label: t("moving someone on the map") })}
        onNodeDoubleClick={(_, node) => onOpen(node.id)}
        onEdgeClick={(_, edge) => setChosen(edge.id)}
        onPaneClick={() => setChosen(null)}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.4} />
        <Controls showInteractive={false} />
        {current && (
          <Panel position="top-center" className="relation-edit">
            <RelationFields project={project} relation={current} label={`${nameOf(entryById(project, current.from))} & ${nameOf(entryById(project, current.to))}`} />
          </Panel>
        )}
        <Panel position="bottom-center" className="relation-legend">
          {relationsOf(project).length ? (
            RELATION_KINDS.filter((kind) => relationsOf(project).some((relation) => relation.kind === kind.id || relation.changes?.some((change) => change.kind === kind.id))).map((kind) => (
              <span key={kind.id}>
                <svg width="26" height="6" aria-hidden="true">
                  <line x1="0" y1="3" x2="26" y2="3" stroke={kind.hex} strokeWidth="2.5" strokeDasharray={kind.dash} />
                </svg>
                {kind.label}
              </span>
            ))
          ) : (
            <span>{t("Drag from a dot on one person to another to link them.")}</span>
          )}
          {turns.length > 0 && (
            <select value={asOf && turns.includes(asOf) ? asOf : ""} aria-label={t("As Things Stand In")} onChange={(event) => setAsOf(event.target.value || null)}>
              <option value="">{t("At the Start")}</option>
              {turns.map((id) => (
                <option key={id} value={id}>
                  {t("From")}{" "}{project.chapters.find((chapter) => chapter.id === id)?.title.trim() || t("Untitled Chapter")}
                </option>
              ))}
            </select>
          )}
          {book?.spots && (
            <button type="button" className="link-button" onClick={() => studio.changeProject(clearMapPlaces, { label: t("arranging the map") })}>
              {t("Arrange")}
            </button>
          )}
        </Panel>
      </ReactFlow>
    </div>
  );
}
