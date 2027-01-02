import { many, t, tn } from "../i18n";
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from "react";
import { createId } from "../model/ids";
import { dropGroup, moveGroup, moveStack, orderStack, putOnTop, stackOnto, stacksIn, unstack, type Arrangement } from "../model/spareCovers";
import { decodePicture, mimeFor } from "../state/coverPicture";
import { useSmallCover } from "../state/smallCover";
import { useStudio } from "../state/studio";
import { addSpareCover, arrangeSpareCovers, deleteSpareCover, listSpareCovers, renameSpareCover, restoreFromBin, spareCoverTitle, spareCoverUrl, type SpareCover } from "../storage/library";
import { wearSpareCover } from "./CoverEditor";
import { Dialog } from "./Dialog";
import { placeAt, useDragSlide } from "./dragSlide";
import { BooksIcon, ChevronLeftIcon, ImageIcon, SearchIcon, TrashIcon } from "./Icons";

const KINDS = ".jpg,.jpeg,.png,.webp,.gif";

/** "" is outside the groups, and WORN the covers there that are on a book. */
const WORN = "worn";
type Spot = { kind: "group"; index: number } | { kind: "cover"; section: string; index: number; /** The top of the stack it would join. */ onto?: string };

function Cover({ cover, style }: { cover: SpareCover; style?: CSSProperties }) {
  const picture = useRef<HTMLImageElement>(null);
  return <img ref={picture} src={useSmallCover(spareCoverUrl(cover), picture)} alt="" data-cover={cover.name} style={style} draggable={false} />;
}

/** How a cover peeks out from under the top one: the first two to either side, the rest hidden. */
const peek = (index: number) => ({ "--tilt": `${[0, 3.8, -3.8][index] ?? 0}deg` }) as CSSProperties;

/** Works out where each cover of a stack goes when it spreads along its row: the top one stays, the rest go to either side, wherever there is room. */
function spread(tile: HTMLElement): void {
  const covers = [...tile.querySelectorAll<HTMLElement>(".spare-pile img")].reverse();
  const grid = tile.closest(".spare-grid");
  if (covers.length < 2 || !grid) return;
  const row = grid.getBoundingClientRect();
  const box = tile.getBoundingClientRect();
  const rest = covers.length - 1;
  const step = Math.min(box.width + parseFloat(getComputedStyle(grid).columnGap), (row.width - box.width) / rest);
  const left = Math.max(0, Math.min(rest, Math.max(Math.floor(rest / 2), Math.ceil(rest - (row.right - box.right + 1) / step)), Math.floor((box.left - row.left + 1) / step)));
  const places = covers.map((_, place) => place - left).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
  covers.forEach((cover, index) => cover.style.setProperty("--go", `${places[index] * step}px`));
}

/** Covers that wait for a book, in place of the projects. The files are kept as they came (see server/covers.ts). */
export function SpareCovers({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [covers, setCovers] = useState<SpareCover[] | null>(null);
  const [query, setQuery] = useState("");
  const [arrangement, setArrangement] = useState<Arrangement>({ loose: [], groups: [] });
  const [open, setOpen] = useState("");
  const [named, setNamed] = useState("");
  const [progress, setProgress] = useState("");
  const [problem, setProblem] = useState("");
  const [dropping, setDropping] = useState(false);

  // One at a time, so that the last change is the one that stays.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const load = () =>
    saving.current.then(listSpareCovers).then((now) => {
      setCovers(now.covers);
      setArrangement(now.arrangement);
    }, () => {
      setCovers((now) => now ?? []);
      setProblem(t("The covers could not be read."));
    });
  useEffect(() => void load(), []);

  const arrange = (next: Arrangement) => {
    setArrangement(next);
    saving.current = saving.current.then(() => arrangeSpareCovers(next)).catch(() => setProblem(t("The arrangement could not be saved.")));
  };

  const add = async (files: File[]) => {
    if (!files.length || progress) return;
    setProblem("");
    let [added, known] = [0, 0];
    const failed: string[] = [];
    for (const [at, file] of files.entries()) {
      setProgress(tn(files.length, "Adding…", "Adding {at} of {files}", { at: at + 1, files: files.length }));
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        // Better to hear now than years from now that a picture is damaged.
        URL.revokeObjectURL((await decodePicture(bytes, mimeFor(file.name), true)).url);
        if ((await addSpareCover(file.name, bytes)).known) known += 1;
        else added += 1;
      } catch {
        failed.push(file.name);
      }
    }
    setProgress("");
    if (failed.length) setProblem(t("Couldn’t add {failed}{x}. Use JPEG, PNG, WebP or GIF.", { failed: failed.slice(0, 5).join(", "), x: failed.length > 5 ? t(" and {failed} more", { failed: failed.length - 5 }) : "" }));
    if (added || known) studio.notify([added && t("Added {added}", { added: many(added, "cover") }), known && t("{known} already here", { known })].filter(Boolean).join(", "));
    await load();
  };

  const remove = async (cover: SpareCover) => {
    setOpen("");
    try {
      const entry = await deleteSpareCover(cover.name);
      studio.notify(t("Deleted {spareCoverTitle}", { spareCoverTitle: spareCoverTitle(cover) }), { action: { label: t("Undo"), run: () => void restoreFromBin([entry]).then(load) } });
    } catch (reason) {
      setProblem(reason instanceof Error ? reason.message : t("That cover could not be deleted."));
    }
    await load();
  };

  const byName = new Map((covers ?? []).map((cover) => [cover.name, cover]));
  const needle = query.trim().toLowerCase();
  const matches = (name: string) => `${name} ${byName.get(name)?.book ?? ""}`.toLowerCase().includes(needle);
  const wornIn = (stack: string[]) => stack.map((name) => byName.get(name)?.book).find(Boolean);
  const shown = (section: string): string[][] =>
    stacksIn(arrangement, section === WORN ? "" : section)
      .filter((stack) => stack.some((name) => byName.has(name)) && (!needle || stack.some(matches)))
      .filter((stack) => (section && section !== WORN) || !!wornIn(stack) === (section === WORN));
  const groups = arrangement.groups.filter((group) => !needle || group.name.toLowerCase().includes(needle) || shown(group.id).length);

  const scope = useRef<HTMLElement>(null);
  const slide = useDragSlide<Spot>(scope, (id, spot) => {
    if (spot.kind === "group") arrange(moveGroup(arrangement, id, spot.index));
    else if (spot.onto) arrange(stackOnto(arrangement, id, spot.onto));
    else arrange(moveStack(arrangement, id, spot.section, shown(spot.section).filter(([top]) => top !== id)[spot.index]?.[0]));
  });
  const spot = slide.drag?.spot;
  const wornDrag = !!slide.drag && !!wornIn([...arrangement.loose, ...arrangement.groups.flatMap((group) => group.stacks)].find(([top]) => top === slide.drag!.id) ?? []);
  /** Over the middle of a cover, it would join the stack. Anywhere else, it would go between. */
  const over = (event: DragEvent, section: string) => {
    if (spot?.kind !== "cover") return;
    const tile = (event.target as Element).closest<HTMLElement>("[data-stack]");
    const box = tile?.getBoundingClientRect();
    const across = box ? (event.clientX - box.left) / box.width : 0;
    if (tile && across > 0.25 && across < 0.75) return slide.over(event, { ...spot, onto: tile.dataset.stack });
    // Whether a cover outside the groups is with those on a book isn't for the writer to say.
    if ((section === WORN) !== wornDrag && (section === WORN || !section)) return slide.over(event, slide.drag!.home);
    slide.over(event, { kind: "cover", section, index: placeAt(event.currentTarget, "[data-stack]", event, "grid") });
  };
  const picker = <input type="file" accept={KINDS} multiple disabled={!!progress} aria-label={t("Add covers")} onChange={(event) => {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    void add(files);
  }} />;
  const grid = (section: string) => {
    const at = spot?.kind === "cover" && spot.section === section ? spot.index : null;
    return (
      <div className="spare-grid" onDragOver={(event) => over(event, section)}>
        {slide.fill(shown(section), ([top]) => top, at, (stack, index) => {
          const [top] = stack;
          const book = wornIn(stack);
          return (
            <button
              key={top}
              type="button"
              data-slide=""
              data-stack={top}
              className={`spare-cover${slide.away(top)}${spot?.kind === "cover" && spot.onto === top ? " onto" : ""}`}
              draggable={!needle}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", spareCoverTitle({ name: top }));
                slide.start(event, top, { kind: "cover", section, index }, { image: event.currentTarget.querySelector<HTMLElement>("img:last-of-type")! });
              }}
              onDragEnd={slide.cancel}
              onPointerEnter={(event) => spread(event.currentTarget)}
              onFocus={(event) => spread(event.currentTarget)}
              onClick={(event) => setOpen((event.target as HTMLElement).dataset.cover ?? ((needle && stack.find(matches)) || top))}
            >
              <span className={`spare-pile${stack.length > 1 ? " many" : ""}`}>
                {stack.map((name, place) => <Cover key={name} cover={byName.get(name) ?? { name, at: 0 }} style={peek(place)} />).reverse()}
                {stack.length > 1 && <span className="spare-count" aria-label={t("{stack} variants", { stack: stack.length })}>{stack.length}</span>}
              </span>
              <span>{spareCoverTitle({ name: top })}</span>
              {book && <span className="muted">{book}</span>}
            </button>
          );
        })}
      </div>
    );
  };
  const addGroup = () => {
    const id = createId("group");
    setNamed(id);
    arrange({ ...arrangement, groups: [...arrangement.groups, { id, name: "", stacks: [] }] });
  };
  const removeGroup = (id: string) => {
    const before = arrangement;
    arrange(dropGroup(arrangement, id));
    if (stacksIn(before, id).length) studio.notify(t("Group removed"), { action: { label: t("Undo"), run: () => arrange(before) } });
  };
  const found = !!shown("").length || !!shown(WORN).length || !!groups.length;
  const looked = open ? byName.get(open) : undefined;

  return (
    <div
      className="apothecary-page"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setDropping(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDropping(false);
        void add([...event.dataTransfer.files]);
      }}
    >
      <header className="series-head">
        <button type="button" className="back-link" autoFocus onClick={onClose}>
          <ChevronLeftIcon size={16} /> <BooksIcon size={16} />{" "}{t("Library")}
        </button>
      </header>
      <main
        ref={scope}
        className={dropping ? "spare-page over" : "spare-page"}
        {...slide.area}
        onDragOver={(event) => {
          if (spot?.kind === "group") slide.over(event, { kind: "group", index: placeAt(event.currentTarget, "[data-group]", event) });
          else slide.area.onDragOver(event);
        }}
      >
        <header>
          <h1>{t("Spare Covers")}</h1>
          {covers && covers.length > 8 && (
            <label className="search">
              <SearchIcon />
              <input aria-label={t("Search covers")} placeholder={t("Search")} value={query} onChange={(event) => setQuery(event.target.value)} />
            </label>
          )}
          {!!covers?.length && <button type="button" onClick={addGroup}>{t("Add group")}</button>}
          {!!covers?.length && <label className="button-label primary file-button">{progress || t("Add covers")}{picker}</label>}
        </header>
        {problem && <p className="cover-problem" role="alert">{problem}</p>}
        {covers?.length === 0 && (
          <label className="cover-drop">
            <ImageIcon size={34} />
            <strong>{progress || t("Choose covers, or drop them here")}</strong>
            {picker}
          </label>
        )}
        {slide.fill(groups, (group) => group.id, spot?.kind === "group" ? spot.index : null, (group, index) => (
          <section key={group.id} data-slide="" data-group={group.id} className={`spare-group${slide.away(group.id)}`} aria-label={group.name || t("Group")}>
            <header
              draggable={!needle}
              onDragStart={(event) => {
                event.dataTransfer.setData("text/plain", group.name);
                slide.start(event, group.id, { kind: "group", index }, { element: event.currentTarget.parentElement!, image: event.currentTarget });
              }}
              onDragEnd={slide.cancel}
            >
              <input
                className="shelf-name"
                aria-label={t("Group name")}
                placeholder={t("Group name")}
                autoFocus={group.id === named}
                defaultValue={group.name}
                maxLength={120}
                onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
                onBlur={({ target }) => {
                  const name = target.value.trim();
                  if (name !== group.name) arrange({ ...arrangement, groups: arrangement.groups.map((item) => (item.id === group.id ? { ...item, name } : item)) });
                }}
              />
              <button type="button" className="icon-button" aria-label={t("Remove the group {name}", { name: group.name }).trim()} title={t("Remove group")} onClick={() => removeGroup(group.id)}>
                <TrashIcon size={16} />
              </button>
            </header>
            {grid(group.id)}
          </section>
        ))}
        {shown(WORN).length > 0 && (
          <>
            <h2>{t("On a book")}</h2>
            {grid(WORN)}
          </>
        )}
        {arrangement.groups.length === 0 ? shown("").length > 0 && grid("") : (!needle || shown("").length > 0) && (
          <section className="spare-group" aria-label={t("Unsorted")}>
            <h2>{t("Unsorted")}</h2>
            {grid("")}
          </section>
        )}
        {needle && !found && <p className="muted">{t("No covers match “{query}”.", { query: query.trim() })}</p>}
      </main>
      {looked && (
        <CoverLook
          key={looked.name}
          cover={looked}
          covers={byName}
          arrangement={arrangement}
          onArrange={arrange}
          onLook={setOpen}
          onClose={() => setOpen("")}
          onChanged={load}
          onDelete={() => void remove(looked)}
        />
      )}
    </div>
  );
}

type CoverLookProps = {
  cover: SpareCover;
  covers: Map<string, SpareCover>;
  arrangement: Arrangement;
  onArrange: (next: Arrangement) => void;
  onLook: (name: string) => void;
  onClose: () => void;
  onChanged: () => Promise<void>;
  onDelete: () => void;
};

/** One cover, whole: to name it, place it, delete it or start its book. */
function CoverLook({ cover, covers, arrangement, onArrange, onLook, onClose, onChanged, onDelete }: CoverLookProps) {
  const studio = useStudio();
  const [name, setName] = useState(spareCoverTitle(cover));
  const [size, setSize] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const home = arrangement.groups.find((group) => group.stacks.some((stack) => stack.includes(cover.name)))?.id ?? "";
  const stack = stacksIn(arrangement, home).find((names) => names.includes(cover.name)) ?? [cover.name];
  const strip = useRef<HTMLDivElement>(null);
  const slide = useDragSlide<number>(strip, (item, index) => onArrange(orderStack(arrangement, item, index)));
  const settle = async (): Promise<SpareCover> => {
    if (!name.trim() || name.trim() === spareCoverTitle(cover)) return cover;
    const next = { ...cover, name: await renameSpareCover(cover.name, name.trim()) };
    await onChanged();
    return next;
  };
  const fail = (reason: unknown) => {
    setBusy(false);
    setProblem(reason instanceof Error ? reason.message : t("That didn’t work. Try again."));
  };
  const close = () => {
    if (!busy) settle().then(onClose, fail);
  };
  const start = async () => {
    setBusy(true);
    try {
      const named = await settle();
      await studio.newProject(spareCoverTitle(named), undefined, (store) => wearSpareCover(store, named).catch(() => studio.notify(t("The cover couldn’t be added to the book"))));
      setBusy(false);
    } catch (reason) {
      fail(reason);
    }
  };
  return (
    <Dialog title={spareCoverTitle(cover)} className="spare-dialog" onClose={close}>
      <div className="spare-look">
        <img src={spareCoverUrl(cover)} alt="" onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => setSize(`${naturalWidth.toLocaleString()} × ${naturalHeight.toLocaleString()}`)} />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            close();
          }}
        >
          <label>
            {t("Name")}
            <input value={name} maxLength={120} onChange={(event) => setName(event.target.value)} />
          </label>
          <span className="muted small">{cover.book ? t("{size} · On “{book}”", { size, book: cover.book }) : size}</span>
          {arrangement.groups.length > 0 && (
            <label>
              {t("Group")}
              <select value={home} onChange={(event) => onArrange(moveStack(arrangement, stack[0], event.target.value))}>
                <option value="">{t("None")}</option>
                {arrangement.groups.map((group) => <option key={group.id} value={group.id}>{group.name || t("Unnamed")}</option>)}
              </select>
            </label>
          )}
          {stack.length > 1 && (
            <div ref={strip} className="spare-variants" role="group" aria-label={t("Variants")} {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, "[data-slide]", event, "grid"))}>
              {slide.fill(stack, (item) => item, slide.drag?.spot, (item, index) => (
                <button key={item} type="button" data-slide="" className={slide.away(item).trim()} draggable={!busy} onDragStart={(event) => (event.dataTransfer.setData("text/plain", spareCoverTitle({ name: item })), slide.start(event, item, index))} onDragEnd={slide.cancel} aria-label={spareCoverTitle({ name: item })} aria-pressed={item === cover.name} disabled={busy} onClick={() => settle().then(() => onLook(item), fail)}>
                  <Cover cover={covers.get(item) ?? { name: item, at: 0 }} />
                </button>
              ))}
            </div>
          )}
          {stack.length > 1 && (
            <div className="spare-stack-actions">
              <button type="button" disabled={stack[0] === cover.name} onClick={() => onArrange(putOnTop(arrangement, cover.name))}>{t("Put on top")}</button>
              <button type="button" onClick={() => onArrange(unstack(arrangement, cover.name))}>{t("Take out of stack")}</button>
            </div>
          )}
          {problem && <p className="danger-text" role="alert">{problem}</p>}
          <div className="dialog-actions">
            <button type="button" className="ghost danger-text" disabled={busy} onClick={onDelete}>{t("Delete")}</button>
            <button type="button" className="primary" disabled={busy} onClick={() => void start()}>{t("Start a book")}</button>
          </div>
        </form>
      </div>
    </Dialog>
  );
}
