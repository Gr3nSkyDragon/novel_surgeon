import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { addEntry, entriesOf } from "../model/bible";
import { CHART_KINDS, type ChartKind } from "../model/charts";
import { addMap, addPin, isPrinted, mapsOf, moveMap, pinName, printMap, removeMap, removePin, unpinned, updateMap, updatePin, type MapPin, type WorldMap } from "../model/maps";
import { sceneName } from "../model/corkboard";
import { plotting } from "../model/plotting";
import { legPath, routeOn, scenesAt, travellers, type RouteScene } from "../model/routes";
import type { Project } from "../model/types";
import { ownStampsOn } from "../model/mapDrawing";
import { onMapRequest, takeMap } from "../state/bibleNav";
import { useStudio } from "../state/studio";
import { Toggle } from "./controls";
import { ChevronLeftIcon, ChevronRightIcon, CloseIcon, ImageIcon, BeltIcon, JoinIcon, PenIcon, PlanetIcon, PlusIcon } from "./Icons";
import { fitted } from "./Portrait";

const ChartMaker = lazy(() => import("./ChartMaker").then((module) => ({ default: module.ChartMaker })));
const MapMaker = lazy(() => import("./MapMaker").then((module) => ({ default: module.MapMaker })));

/** A map keeps more of its detail than other pictures: it may be printed as large as the page. */
const LONGEST = 3000;

/** A picked file, kept in the book and measured. Null when it can't be read, once the writer has been told. */
function useMapFile() {
  const studio = useStudio();
  return async (file: File | undefined): Promise<Pick<WorldMap, "image" | "w" | "h"> | null> => {
    if (!file) return null;
    try {
      const { bytes, mime } = await fitted(file, LONGEST);
      const bitmap = await createImageBitmap(new Blob([bytes.slice()], { type: mime }));
      const { width: w, height: h } = bitmap;
      bitmap.close();
      const image = await studio.storeImage(bytes, mime);
      return image ? { image, w, h } : null;
    } catch {
      studio.notify("Couldn’t read that picture. Try another.");
      return null;
    }
  };
}

function FileButton({ label, className, onPick }: { label: React.ReactNode; className?: string; onPick: (file: File | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          onPick(file);
        }}
      />
    </>
  );
}

/** The Story Bible's Maps tab: pictures of the world with pins on its places, to look at here and print at the front of the book. Or its Charts tab, the same for the skies. */
export function BibleMaps({ charts = false, onOpen }: { charts?: boolean; onOpen: (entryId: string) => void }) {
  const studio = useStudio();
  const read = useMapFile();
  const [chosen, setChosen] = useState<string | null>(null);
  /** The map being drawn, or null for a new one. `kind` is what a new chart is of. */
  const [drawing, setDrawing] = useState<{ id: string | null; kind?: ChartKind } | null>(null);
  useEffect(() => {
    const look = () => {
      const id = takeMap();
      if (id) setChosen(id);
    };
    look();
    return onMapRequest(look);
  }, []);
  const project = studio.project;
  if (!project) return null;
  const all = mapsOf(project, charts);
  const map = all.find((item) => item.id === chosen) ?? all[0];
  const add = async (file: File | undefined) => {
    const picture = await read(file);
    if (!picture) return;
    const name = file!.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim();
    let id = "";
    studio.changeProject(
      (draft) => {
        const added = addMap(draft, { ...picture, name });
        id = added.id;
        return added.project;
      },
      { label: "a map" },
    );
    setChosen(id);
  };
  const close = (id: string | null) => {
    if (id) setChosen(id);
    setDrawing(null);
  };
  const maker = drawing && <Suspense fallback={null}>{charts ? <ChartMaker chartId={drawing.id} kind={drawing.kind ?? "stars"} onClose={close} /> : <MapMaker mapId={drawing.id} onClose={close} />}</Suspense>;
  // The maker keeps its place here while the first map joins the book behind it.
  const page = !map && charts ? (
    <div className="bible-column map-empty">
      <p className="muted">Chart your skies, then pin their places.</p>
      <div className="chart-start">
        {CHART_KINDS.map(([kind, name]) => {
          const Icon = CHART_ICONS[kind];
          return (
            <button key={kind} type="button" onClick={() => setDrawing({ id: null, kind })}>
              <Icon size={26} /> {name}
            </button>
          );
        })}
      </div>
    </div>
  ) : !map ? (
    <div className="bible-column map-empty">
      <p className="muted">Draw your world, or add a picture of it, then pin its places.</p>
      <div className="map-start">
        <button type="button" className="primary" onClick={() => setDrawing({ id: null })}>
          <PenIcon size={15} /> Draw a map
        </button>
        <FileButton label={<><ImageIcon size={15} /> Add a picture</>} onPick={(file) => void add(file)} />
      </div>
    </div>
  ) : (
    <div className="maps-page">
      <div className="maps-tools">
        {all.map((item) => (
          <button key={item.id} type="button" className={item.id === map.id ? "map-tab on" : "map-tab"} aria-pressed={item.id === map.id} onClick={() => setChosen(item.id)}>
            {item.name.trim() || (charts ? "Untitled chart" : "Untitled map")}
          </button>
        ))}
        {charts ? (
          CHART_KINDS.map(([kind, name]) => (
            <button key={kind} type="button" className="ghost small" aria-label={`New ${name.toLowerCase()}`} onClick={() => setDrawing({ id: null, kind })}>
              <PlusIcon size={13} /> {name}
            </button>
          ))
        ) : (
          <>
            <button type="button" className="ghost small" onClick={() => setDrawing({ id: null })}>
              <PenIcon size={13} /> Draw a map
            </button>
            <FileButton className="ghost small" label={<><PlusIcon size={13} /> Add a picture</>} onPick={(file) => void add(file)} />
          </>
        )}
      </div>
      {!drawing && <Redraw key={`redraw-${map.id}`} map={map} />}
      <MapEditor key={map.id} project={project} map={map} count={all.length} at={all.indexOf(map)} onOpen={onOpen} onDraw={() => setDrawing({ id: map.id })} />
    </div>
  );
  return (
    <>
      {page}
      {maker}
    </>
  );
}

const CHART_ICONS = { stars: JoinIcon, solar: BeltIcon, systems: PlanetIcon };

/** Makes the picture of a map that was being drawn on when the app closed. */
function Redraw({ map }: { map: WorldMap }) {
  const studio = useStudio();
  const behind = map.behind && map.drawing;
  const chart = map.behind && map.chart;
  useEffect(() => {
    if (!behind && !chart) return;
    let gone = false;
    const keep = async ({ w, h }: { w: number; h: number }, bytes: Uint8Array) => {
      const image = await studio.storeImage(bytes, "image/jpeg");
      if (image && !gone) studio.changeProject((draft) => updateMap(draft, map.id, { image, w, h, behind: undefined }), { label: chart ? "the chart's picture" : "the map's picture" });
    };
    void (async () => {
      if (chart) return keep(chart, await (await import("../state/chartPainter")).drawnChart(chart));
      if (!behind) return;
      const [{ drawnMap }, { loadOwnStamps, ownStamp }] = await Promise.all([import("../state/mapPainter"), import("../state/ownStamps")]);
      await loadOwnStamps();
      if (!ownStampsOn(behind).every(ownStamp)) return;
      await keep(behind, await drawnMap(behind));
    })().catch(() => undefined);
    return () => void (gone = true);
  }, [behind, chart]);
  return null;
}

const NEW_PLACE = "+";

function MapEditor({ project, map, count, at, onOpen, onDraw }: { project: Project; map: WorldMap; count: number; at: number; onOpen: (entryId: string) => void; onDraw: () => void }) {
  const studio = useStudio();
  const word = map.chart ? "chart" : "map";
  const read = useMapFile();
  const sheet = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  /** A pin being dragged, and where it is now. It is put down in the book only when let go. */
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  /** Whose route is drawn. */
  const [shownRoute, setShownRoute] = useState("");
  const url = studio.assetUrls[map.image];
  const change = (recipe: (draft: Project) => Project, label: string, coalesce?: string) => studio.changeProject(recipe, { label, coalesce });
  const pin = map.pins.find((item) => item.id === picked);
  const spot = (event: { clientX: number; clientY: number }) => {
    const box = sheet.current!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)), y: Math.min(1, Math.max(0, (event.clientY - box.top) / box.height)) };
  };
  const drop = (where: { x: number; y: number }, entryId?: string) => {
    let id = "";
    change((draft) => {
      const added = addPin(draft, map.id, { ...where, entryId });
      id = added.id;
      return added.project;
    }, "a pin");
    setPicked(id);
  };
  const nudge = (event: KeyboardEvent, item: MapPin) => {
    const step = event.shiftKey ? 0.02 : 0.004;
    const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (by) {
      event.preventDefault();
      change((draft) => updatePin(draft, map.id, item.id, { x: item.x + by[0], y: item.y + by[1] }), "moving a pin", `pin:${item.id}`);
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      change((draft) => removePin(draft, map.id, item.id), "a pin");
    } else if (event.key === "Escape") setPicked(null);
  };
  const waiting = unpinned(project, map);
  const going = travellers(project, map);
  const who = going.find((item) => `${item.kind}:${item.id}` === shownRoute);
  const route = who && routeOn(project, map, who);
  const { lines } = plotting(project);
  const entryName = (id: string) => project.bible?.entries.find((entry) => entry.id === id)?.name.trim() || "Unnamed";
  const routeColor = (who?.kind === "line" && lines.find((line) => line.id === who.id)?.hex) || "#c0392b";
  const script = project.kind === "screenplay";
  const printed = !script && isPrinted(project, map);
  return (
    <div className="map-editor">
      <div className="map-side">
        <input className="bible-entry-name map-name" aria-label={`Name of the ${word}`} placeholder={`Name of the ${word}`} value={map.name} onChange={(event) => change((draft) => updateMap(draft, map.id, { name: event.target.value }), `the ${word}'s name`, `map:${map.id}`)} />
        {!script && <Toggle label="Print at the front of the book" checked={printed} onChange={(on) => change((draft) => printMap(draft, map.id, on), `${on ? "printing" : "leaving out"} the ${word}`)} />}
        {printed && <Toggle label="Print the pins" checked={!map.bare} onChange={(on) => change((draft) => updateMap(draft, map.id, { bare: !on }), "the printed pins")} />}
        {printed && (
          <button type="button" className="link-button" onClick={() => studio.openBookPage("maps")}>
            See the page
          </button>
        )}
        {going.length > 0 && (
          <label className="map-route-pick">
            <span>Route</span>
            <select value={who ? shownRoute : ""} onChange={(event) => (setShownRoute(event.target.value), setPicked(null))}>
              <option value="">None</option>
              {(["entry", "line"] as const).map((kind) => {
                const some = going.filter((item) => item.kind === kind);
                return some.length ? (
                  <optgroup key={kind} label={kind === "entry" ? "Characters" : "Plotlines"}>
                    {some.map((item) => (
                      <option key={item.id} value={`${kind}:${item.id}`}>
                        {kind === "entry" ? entryName(item.id) : lines.find((line) => line.id === item.id)?.name || "Untitled"}
                      </option>
                    ))}
                  </optgroup>
                ) : null;
              })}
            </select>
          </label>
        )}
        {pin ? (
          <PinForm project={project} map={map} pin={pin} change={change} onOpen={onOpen} onClose={() => setPicked(null)} />
        ) : route ? (
          <section aria-label="Stops along the route">
            <ol className="map-stops">
              {route.stops.map((stop, index) => (
                <li key={index}>
                  <strong>{entryName(stop.entryId)}</strong>
                  <SceneLinks project={project} scenes={stop.scenes} />
                </li>
              ))}
            </ol>
            {route.missing.length > 0 && <p className="muted small">Not on this {word}: {route.missing.map(entryName).join(", ")}</p>}
          </section>
        ) : (
          <>
            <p className="muted small">Click to pin. Drag to move.</p>
            {waiting.length > 0 && (
              <section>
                <h3>Not on this {word} yet</h3>
                <div className="bible-chips">
                  {waiting.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      className="bible-chip map-place"
                      draggable
                      title={`Drag onto the ${word}`}
                      onDragStart={(event) => event.dataTransfer.setData("text/x-map-place", entry.id)}
                      onClick={() => drop({ x: 0.5, y: 0.5 }, entry.id)}
                    >
                      {entry.name.trim()}
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
        <div className="map-actions">
          {count > 1 && (
            <>
              <button type="button" className="ghost icon-button" aria-label={`Move this ${word} earlier`} title="Earlier" disabled={at === 0} onClick={() => change((draft) => moveMap(draft, map.id, -1), `the order of the ${word}s`)}>
                <ChevronLeftIcon size={14} />
              </button>
              <button type="button" className="ghost icon-button" aria-label={`Move this ${word} later`} title="Later" disabled={at === count - 1} onClick={() => change((draft) => moveMap(draft, map.id, 1), `the order of the ${word}s`)}>
                <ChevronRightIcon size={14} />
              </button>
            </>
          )}
          {map.drawing || map.chart ? (
            <button type="button" className="ghost small" onClick={onDraw}>
              Edit drawing
            </button>
          ) : (
            <FileButton
              className="ghost small"
              label="Change picture"
              onPick={(file) =>
                void read(file).then((picture) => {
                  if (picture) change((draft) => updateMap(draft, map.id, picture), "the map's picture");
                })
              }
            />
          )}
          <button type="button" className="ghost small" onClick={() => (change((draft) => removeMap(draft, map.id), `removing a ${word}`), studio.notify(`Removed ${map.name.trim() ? `“${map.name.trim()}”` : `the ${word}`}.`, { action: { label: "Undo", run: studio.undo } }))}>
            Remove {word}
          </button>
        </div>
      </div>
      <div className="map-stage">
        <div
          ref={sheet}
          className="map-sheet"
          style={{ aspectRatio: `${map.w} / ${map.h}`, "--map-shape": map.w / map.h } as CSSProperties}
          onClick={(event) => {
            if ((event.target as Element).closest(".map-pin")) return;
            if (picked) setPicked(null);
            else drop(spot(event));
          }}
          onDragOver={(event) => event.dataTransfer.types.includes("text/x-map-place") && event.preventDefault()}
          onDrop={(event) => {
            const id = event.dataTransfer.getData("text/x-map-place");
            if (!id) return;
            event.preventDefault();
            drop(spot(event), id);
          }}
        >
          {url ? <img src={url} alt={map.name.trim() || (map.chart ? "Chart" : "Map")} draggable={false} /> : <span className="muted">This {word}’s picture is missing.</span>}
          {route && (
            <svg className="map-route" viewBox={`0 0 ${map.w} ${map.h}`} aria-hidden="true" style={{ "--route": routeColor } as CSSProperties}>
              <defs>
                <marker id={`route-${map.id}`} viewBox="0 0 10 10" refX="16" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={routeColor} />
                </marker>
              </defs>
              {route.stops.slice(1).map((_, index) => (
                <path key={index} d={legPath(route.stops, index, map.w, map.h)} markerEnd={`url(#route-${map.id})`} />
              ))}
            </svg>
          )}
          {map.pins.map((item) => {
            const here = drag?.id === item.id ? drag : item;
            return (
              <button
                key={item.id}
                type="button"
                className={["map-pin", item.id === picked ? "on" : "", here.x > 0.8 ? "left" : ""].filter(Boolean).join(" ")}
                style={{ left: `${here.x * 100}%`, top: `${here.y * 100}%` }}
                aria-pressed={item.id === picked}
                aria-label={`${pinName(project, item) || "Unnamed pin"}. Arrow keys move it`}
                onKeyDown={(event) => nudge(event, item)}
                onPointerDown={(event: PointerEvent<HTMLButtonElement>) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setDrag({ id: item.id, x: item.x, y: item.y, moved: false });
                }}
                onPointerMove={(event) => {
                  if (drag?.id !== item.id) return;
                  const next = spot(event);
                  const box = sheet.current!.getBoundingClientRect();
                  // A hand that shakes a little while clicking has not moved the pin.
                  if (!drag.moved && Math.hypot((next.x - item.x) * box.width, (next.y - item.y) * box.height) < 6) return;
                  setDrag({ id: item.id, ...next, moved: true });
                }}
                onPointerUp={() => {
                  if (drag?.moved) change((draft) => updatePin(draft, map.id, item.id, { x: drag.x, y: drag.y }), "moving a pin");
                  else setPicked(item.id);
                  setDrag(null);
                }}
                onPointerCancel={() => setDrag(null)}
                onClick={(event) => event.detail === 0 && setPicked(item.id)}
              >
                <i />
                <span>
                  {pinName(project, item) || "?"}
                  {route && item.entryId && <em>{route.stops.flatMap((stop, index) => (stop.entryId === item.entryId ? [index + 1] : [])).join(", ")}</em>}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Scenes by name, each opening its chapter. */
function SceneLinks({ project, scenes }: { project: Project; scenes: RouteScene[] }) {
  const studio = useStudio();
  return (
    <span className="map-scenes">
      {scenes.map((scene) => (
        <button key={scene.beat.id} type="button" className="link-button" onClick={() => studio.selectChapter(scene.chapterId, { scroll: true })}>
          {sceneName(project, scene)}
        </button>
      ))}
    </span>
  );
}

/** What a pin stands for: a place in the Story Bible, a new one, or only some words. */
function PinForm({ project, map, pin, change, onOpen, onClose }: { project: Project; map: WorldMap; pin: MapPin; change: (recipe: (draft: Project) => Project, label: string, coalesce?: string) => void; onOpen: (entryId: string) => void; onClose: () => void }) {
  const places = entriesOf(project, "place");
  const linked = project.bible?.entries.find((entry) => entry.id === pin.entryId);
  const here = linked ? scenesAt(project, linked.id) : [];
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const link = (value: string) => {
    if (value === NEW_PLACE) return setNaming(true);
    change((draft) => updatePin(draft, map.id, pin.id, { entryId: value || undefined, ...(value ? { label: undefined } : {}) }), "what a pin stands for");
  };
  return (
    <section className="pin-form" aria-label="This pin">
      <div className="pin-head">
        <h3>Pin</h3>
        <button type="button" className="ghost icon-button" aria-label="Done with this pin" title="Done" onClick={onClose}>
          <CloseIcon size={13} />
        </button>
      </div>
      {naming ? (
        <form
          className="pin-new"
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            change((draft) => {
              const added = addEntry(draft, "place", name.trim());
              return updatePin(added.project, map.id, pin.id, { entryId: added.id, label: undefined });
            }, "a new place");
            setNaming(false);
            setName("");
          }}
        >
          <input autoFocus value={name} placeholder="Name of the place" aria-label="Name of the new place" onChange={(event) => setName(event.target.value)} />
          <button type="submit" className="primary small" disabled={!name.trim()}>
            Add
          </button>
          <button type="button" className="ghost small" onClick={() => setNaming(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <label className="bible-field">
          <span>Place</span>
          <select value={pin.entryId ?? ""} onChange={(event) => link(event.target.value)}>
            <option value="">None</option>
            {places.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name.trim() || "Unnamed"}
              </option>
            ))}
            <option value={NEW_PLACE}>New place…</option>
          </select>
        </label>
      )}
      <label className="bible-field">
        <span>{`Words on the ${map.chart ? "chart" : "map"}${linked ? ", if not its name" : ""}`}</span>
        <input value={pin.label ?? ""} maxLength={200} placeholder={linked?.name ?? "Here be dragons"} onChange={(event) => change((draft) => updatePin(draft, map.id, pin.id, { label: event.target.value }), "a pin's words", `pinlabel:${pin.id}`)} />
      </label>
      {here.length > 0 && (
        <div className="bible-field">
          <span>Scenes here</span>
          <SceneLinks project={project} scenes={here} />
        </div>
      )}
      {linked?.summary && <p className="muted small">{linked.summary}</p>}
      <div className="map-actions">
        {linked && (
          <button type="button" className="ghost small" onClick={() => onOpen(linked.id)}>
            Open {linked.name.trim() || "its page"}
          </button>
        )}
        <button type="button" className="ghost small" onClick={() => (change((draft) => removePin(draft, map.id, pin.id), "a pin"), onClose())}>
          Remove pin
        </button>
      </div>
    </section>
  );
}
