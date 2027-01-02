import { t, tx } from "../i18n";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { KDP_BLEED, type CoverSize } from "../model/kdpCover";
import { LOGO_SIZES } from "../model/frontPages";
import { DISPLAY_FONTS, GENRE_FONTS, TEXT_FONTS, isFontInstalled, ownFonts, ownTextFonts } from "../model/pageStyle";
import { LOGO_SPOTS, coverParts, inkOn, newPaperback, pdfInches, readyNotes, spineWords, type Box, type CoverNote, type PaperbackCover as Cover, type SpineNumber, type SpineText } from "../model/paperback";
import { bookAuthor } from "../model/frontPages";
import { ASSETS_DIR, type Project } from "../model/types";
import { decodePicture, extensionFor, useCoverVersion, useHasCover } from "../state/coverPicture";
import { drawPaperback, edgeColor, loadCoverFonts, loadPaperbackArt, planPaperback, publisherLogo, type PaperbackArt, type PaperbackPlan } from "../state/paperbackArt";
import { useSiblings } from "../state/series";
import { useStudio } from "../state/studio";
import { hashBytes, type ProjectStore } from "../storage/store";
import { Choice, Group, Slider, Toggle } from "./controls";
import { CoverEditor } from "./CoverEditor";
import { ColorField } from "./fields";
import { ImageIcon } from "./Icons";

/** Change the cover as one undo step for each thing being adjusted. */
function useEditCover() {
  const studio = useStudio();
  return (recipe: (cover: Cover) => Cover, what = "cover") =>
    studio.changeProject((project) => (project.paperback ? { ...project, paperback: recipe(project.paperback) } : project), { label: t("the paperback cover"), coalesce: `paperback:${what}` });
}

/** The paperback's cover made from the ebook cover: the sheet as it prints, and everything that can be changed about it. */
export function MadeCover({ size }: { size: CoverSize }) {
  const { project, store, changeProject, fail } = usePaperbackStudio();
  const has = useHasCover(store);
  const [picking, setPicking] = useState(false);
  if (!project || !store || has === null) return null;

  const start = async () => {
    const color = (await edgeColor(store).catch(() => null)) ?? "#2b2b2b";
    changeProject((current) => ({ ...current, paperback: { ...newPaperback(color), ...(current.paperback?.ready ? { ready: current.paperback.ready } : {}) } }), { label: t("the paperback cover") });
  };
  if (!has || !project.paperback) {
    return (
      <div className="wrap-empty">
        <ImageIcon size={34} />
        <strong>{has ? t("Make a paperback cover from your ebook cover") : t("This book has no ebook cover yet")}</strong>
        <span className="muted">{has ? t("It becomes the front. You design the spine and back.") : t("Add one to use as the front.")}</span>
        <button type="button" className="primary" onClick={() => (has ? void start().catch(fail) : setPicking(true))}>
          {has ? t("Make the cover") : t("Add an ebook cover")}
        </button>
        {picking && <CoverEditor title={project.title} store={store} onClose={() => setPicking(false)} onSaved={() => undefined} />}
      </div>
    );
  }
  return <Designer project={project} store={store} cover={project.paperback} size={size} />;
}

function usePaperbackStudio() {
  const studio = useStudio();
  return { ...studio, fail: () => studio.notify(t("Couldn’t make the paperback cover. Choose the ebook cover again.")) };
}

/** Loads the pictures and fonts, and keeps the last good ones on screen while new ones arrive. */
function useArt(project: Project, store: ProjectStore, cover: Cover): PaperbackArt | null {
  const [art, setArt] = useState<PaperbackArt | null>(null);
  const version = useCoverVersion();
  const latest = useRef({ project, cover });
  latest.current = { project, cover };
  const key = [version, cover.kind, cover.ready?.file, cover.logo.color, publisherLogo(project)?.file, cover.spine.title.font, cover.spine.author.font, cover.spine.number.font, cover.back.font].join("|");
  useEffect(() => {
    let live = true;
    const { project: book, cover: wanted } = latest.current;
    void Promise.all([loadPaperbackArt(book, store, wanted), loadCoverFonts(wanted)])
      .then(([next]) => live && setArt(next))
      .catch(() => live && setArt({ front: null, logo: null, ready: null }));
    return () => {
      live = false;
    };
  }, [store, key]);
  return art;
}

/** The sheet on screen, with the trim, the folds and the barcode marked if asked. */
function Sheet({ project, cover, size, art, plan, guides }: { project: Project; cover: Cover; size: CoverSize; art: PaperbackArt; plan: PaperbackPlan; guides: boolean }) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const box = holder.current;
    if (!box) return;
    const observer = new ResizeObserver(() => setRoom({ width: box.clientWidth, height: box.clientHeight }));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  const scale = Math.max(0, Math.min((room.width - 32) / size.width, (room.height - 32) / size.height));
  useEffect(() => {
    if (canvas.current && scale > 0) drawPaperback(canvas.current, size, cover, art, plan, scale * (window.devicePixelRatio || 1));
  }, [scale, size, cover, art, plan]);
  const parts = coverParts(size);
  const at = ({ x, y, w, h }: Box): CSSProperties => ({ left: x * scale, top: y * scale, width: w * scale, height: h * scale });
  return (
    <div className="wrap-stage" ref={holder}>
      <div className="wrap-sheet" style={{ width: size.width * scale, height: size.height * scale }}>
        <canvas ref={canvas} role="img" aria-label={t("The paperback cover of {title}: back, spine and front", { title: project.title })} />
        {guides && (
          <div aria-hidden="true">
            <span className="wrap-trim" style={at({ x: KDP_BLEED, y: KDP_BLEED, w: size.width - 2 * KDP_BLEED, h: size.height - 2 * KDP_BLEED })} />
            <span className="wrap-fold" style={at({ ...parts.spine, y: KDP_BLEED, h: size.trimHeight })} />
            <span className="wrap-barcode" style={at(parts.barcode)}>
              {t("Barcode")}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function Notes({ notes }: { notes: CoverNote[] }) {
  if (notes.length === 0) return null;
  return (
    <ul className="cover-advice" aria-live="polite">
      {notes.map((note) => (
        <li key={note.text} className={note.tone}>
          {note.text}
        </li>
      ))}
    </ul>
  );
}

function madeNotes(plan: PaperbackPlan, cover: Cover, size: CoverSize): CoverNote[] {
  const notes: CoverNote[] = [];
  if (plan.front) {
    const { lost, dpi } = plan.front;
    if (lost > 0.02) notes.push({ tone: "note", text: t("About {lost}% of the ebook cover is cut off to fill this trim size. “Show all of it” keeps the whole cover.", { lost: Math.round(lost * 100) }) });
    if (dpi < 299) {
      const { front } = coverParts(size);
      notes.push({
        tone: dpi < 200 ? "warn" : "note",
        text: t("The front prints at {round} dots per inch. KDP asks for 300, so use a picture of at least {ceil} × {ceil2} if you have one.", { round: Math.round(dpi), ceil: Math.ceil(front.w * 300).toLocaleString(), ceil2: Math.ceil(front.h * 300).toLocaleString() }),
      });
    }
  }
  if (plan.back?.overflow) notes.push({ tone: "warn", text: t("The back text doesn’t fit above the barcode. Make it shorter or smaller.") });
  if (plan.spine.note) notes.push({ tone: size.pages < 79 ? "note" : "warn", text: plan.spine.note });
  if (cover.back.shade && cover.back.shadeStrength > 0.6 && cover.back.color === cover.back.shadeColor) notes.push({ tone: "warn", text: t("The back text is the same color as its shading.") });
  return notes;
}

function Designer({ project, store, cover, size }: { project: Project; store: ProjectStore; cover: Cover; size: CoverSize }) {
  const edit = useEditCover();
  const [guides, setGuides] = useState(true);
  const made = useMemo<Cover>(() => ({ ...cover, kind: "made" }), [cover]);
  const art = useArt(project, store, made);
  const plan = useMemo(() => art && planPaperback(project, made, art, size), [project, made, art, size]);
  const logo = publisherLogo(project);
  const words = spineWords(project, { ...cover, spine: { ...cover.spine, title: { ...cover.spine.title, show: true }, author: { ...cover.spine.author, show: true }, number: { ...cover.spine.number, show: true, roman: false } } }, bookAuthor(project));
  const siblings = useSiblings();
  const { libraryId } = useStudio();
  const shelved = siblings?.books.length && libraryId ? siblings.shelf.bookIds.indexOf(libraryId) + 1 : 0;
  const { back } = cover;
  const setBack = (patch: Partial<Cover["back"]>, what = "back") => edit((now) => ({ ...now, back: { ...now.back, ...patch } }), what);
  const setLogo = (patch: Partial<Cover["logo"]>) => edit((now) => ({ ...now, logo: { ...now.logo, ...patch } }), "logo");
  const spine = (part: "title" | "author" | "number") => (patch: Partial<SpineNumber>) => edit((now) => ({ ...now, spine: { ...now.spine, [part]: { ...now.spine[part], ...patch } } }), `spine-${part}`);

  /** Words still in the plain black or white they started with follow the color behind them. */
  const recolor = (color: string) =>
    edit((now) => {
      const [was, ink] = [inkOn(now.color), inkOn(color)];
      const follow = (value: string) => (value === was ? ink : value);
      return {
        ...now,
        color,
        spine: { ...now.spine, title: { ...now.spine.title, color: follow(now.spine.title.color) }, author: { ...now.spine.author, color: follow(now.spine.author.color) }, number: { ...now.spine.number, color: follow(now.spine.number.color) } },
        back: now.back.shade ? now.back : { ...now.back, color: follow(now.back.color), shadeColor: ink === "#ffffff" ? "#000000" : "#ffffff" },
      };
    }, "color");

  return (
    <div className="wrap-page">
      {art && plan ? <Sheet project={project} cover={made} size={size} art={art} plan={plan} guides={guides} /> : <div className="wrap-stage" />}
      <div className="wrap-side">
        {plan && <Notes notes={madeNotes(plan, cover, size)} />}
        <Toggle checked={guides} onChange={setGuides} label={t("Show the trim, folds and barcode")} hint={t("On screen only. KDP prints the barcode.")} />

        <Group title={t("Front and color")}>
          <Choice
            label={t("Ebook cover")}
            value={cover.fit}
            options={[
              ["fill", t("Fill the front")],
              ["whole", t("Show all of it")],
            ]}
            onChange={(fit) => edit((now) => ({ ...now, fit }))}
          />
          <div className="setting-line">
            <span className="setting-label">{t("Spine and back")}</span>
            <span className="row">
              <ColorField label={t("Spine and back color")} value={cover.color} onChange={recolor} />
              <button type="button" className="ghost small" onClick={() => void edgeColor(store).then((color) => color && recolor(color)).catch(() => undefined)}>
                {t("Match the cover")}
              </button>
            </span>
          </div>
        </Group>

        <Group title={t("Spine")}>
          <Choice
            label={t("Direction")}
            value={cover.spine.turn}
            options={[
              ["rotated", t("Rotated")],
              ["horizontal", t("Horizontal")],
            ]}
            // A size means something else each way: how much of the spine's width the letters stand in, or the longest word runs across.
            onChange={(turn) =>
              turn !== cover.spine.turn &&
              edit((now) => {
                const [title, author] = turn === "horizontal" ? [1, 0.85] : [0.7, 0.5];
                return { ...now, spine: { ...now.spine, turn, title: { ...now.spine.title, size: title }, author: { ...now.spine.author, size: author } } };
              })
            }
          />
          <SpineControls label={t("Title")} words={words.title} value={cover.spine.title} onChange={spine("title")} />
          <SpineControls label={t("Author")} words={words.author} value={cover.spine.author} onChange={spine("author")} />
          <SpineControls
            label={t("Series number")}
            words={words.number}
            value={cover.spine.number}
            // Switched on with no number to show, it starts with the book's place on its shelf.
            onChange={(patch) => spine("number")(patch.show && !words.number ? { ...patch, text: String(shelved || 1) } : patch)}
          >
            <Choice
              label={t("Place")}
              value={cover.spine.number.place}
              options={[
                ["top", t("Top")],
                ["foot", t("Foot")],
              ]}
              onChange={(place) => spine("number")({ place })}
            />
            <Choice
              label={t("Numerals")}
              value={cover.spine.number.roman ? "roman" : "digits"}
              options={[
                ["digits", "1, 2, 3"],
                ["roman", "I, II, III"],
              ]}
              onChange={(next) => spine("number")({ roman: next === "roman" })}
            />
          </SpineControls>
        </Group>

        <Group title={t("Back")}>
          <textarea
            className="wrap-text"
            rows={6}
            aria-label={t("Words on the back")}
            placeholder={t("Blurb, praise, or a line about you. Optional.")}
            value={back.text}
            onChange={(event) => setBack({ text: event.target.value }, "back-text")}
          />
          {back.text.trim() && (
            <>
              <FontLine label={t("Font")} value={back.font} onChange={(font) => setBack({ font })} />
              <Slider label={t("Size")} value={back.size} min={8} max={24} step={0.5} format={(value) => t("{value} pt", { value })} onChange={(value) => setBack({ size: value }, "back-size")} />
              <div className="setting-line">
                <span className="setting-label">{t("Color")}</span>
                <ColorField label={t("Color of the words on the back")} value={back.color} onChange={(color) => setBack({ color }, "back-color")} />
              </div>
              <Choice
                label={t("Lines")}
                value={back.align}
                options={[
                  ["left", t("Left")],
                  ["center", t("Centered")],
                ]}
                onChange={(align) => setBack({ align })}
              />
              <Choice
                label={t("Place")}
                value={back.place}
                options={[
                  ["top", t("Top")],
                  ["middle", t("Middle")],
                ]}
                onChange={(place) => setBack({ place })}
              />
              <Toggle checked={back.shade} onChange={(shade) => setBack({ shade })} label={t("Shaded background behind the words")} />
              {back.shade && (
                <>
                  <div className="setting-line">
                    <span className="setting-label">{t("Shading")}</span>
                    <ColorField label={t("Shading color")} value={back.shadeColor} onChange={(shadeColor) => setBack({ shadeColor }, "shade-color")} />
                  </div>
                  <Slider label={t("Strength")} value={back.shadeStrength} min={0.1} max={1} step={0.05} format={(value) => `${Math.round(value * 100)}%`} onChange={(shadeStrength) => setBack({ shadeStrength }, "shade-strength")} />
                </>
              )}
            </>
          )}
        </Group>

        <Group title={t("Publisher logo")} hint={logo ? undefined : t("Add a logo to the copyright page to use it here.")}>
          {logo && (
            <>
              <Toggle checked={cover.logo.back} onChange={(on) => setLogo({ back: on })} label={t("On the back")} />
              {cover.logo.back && (
                <>
                  <div className="setting-line">
                    <span className="setting-label">{t("Place")}</span>
                    <select aria-label={t("Place of the logo on the back")} value={cover.logo.spot} onChange={(event) => setLogo({ spot: event.target.value as Cover["logo"]["spot"] })}>
                      {LOGO_SPOTS.map((spot) => (
                        <option key={spot.id} value={spot.id}>
                          {spot.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Choice label={t("Size")} value={cover.logo.size} options={LOGO_SIZES.map((item) => [item.id, item.label] as [typeof item.id, string])} onChange={(next) => setLogo({ size: next })} />
                </>
              )}
              <Toggle checked={cover.spine.logo} onChange={(on) => edit((now) => ({ ...now, spine: { ...now.spine, logo: on } }))} label={t("At the foot of the spine")} />
              {(cover.logo.back || cover.spine.logo) && (
                <>
                  <Choice
                    label={t("Color")}
                    value={cover.logo.color ? "one" : "own"}
                    options={[
                      ["own", t("Its own")],
                      ["one", t("One color")],
                    ]}
                    onChange={(next) => setLogo({ color: next === "one" ? inkOn(cover.color) : null })}
                  />
                  {cover.logo.color && (
                    <div className="setting-line">
                      <span className="setting-label" />
                      <ColorField label={t("Logo color")} value={cover.logo.color} onChange={(color) => setLogo({ color })} />
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </Group>
      </div>
    </div>
  );
}

function SpineControls({ label, words, value, onChange, children }: { label: string; words: string; value: SpineText; onChange: (patch: Partial<SpineText>) => void; children?: ReactNode }) {
  return (
    <div className="wrap-part">
      <Toggle checked={value.show} onChange={(show) => onChange({ show })} label={label} />
      {value.show && (
        <>
          <input
            aria-label={t("{label} on the spine", { label })}
            placeholder={label}
            value={value.text ?? words}
            onChange={(event) => onChange({ text: event.target.value })}
            // Emptied, it goes back to following the book.
            onBlur={() => value.text !== undefined && !value.text.trim() && onChange({ text: undefined })}
          />
          {children}
          <FontLine label={t("Font")} name={`${label} font`} value={value.font} onChange={(font) => onChange({ font })} />
          <div className="setting-line">
            <span className="setting-label">{t("Color")}</span>
            <ColorField label={t("{label} color", { label })} value={value.color} onChange={(color) => onChange({ color })} />
          </div>
          <Slider label={t("Size")} value={value.size} min={0.3} max={1} step={0.05} format={(size) => `${Math.round(size * 100)}%`} onChange={(size) => onChange({ size })} />
        </>
      )}
    </div>
  );
}

function FontLine({ label, name = label, value, onChange }: { label: string; name?: string; value: string; onChange: (id: string) => void }) {
  const groups = useMemo(
    () =>
      [
        { label: t("Everyday"), fonts: [...TEXT_FONTS, ...DISPLAY_FONTS].filter((font) => isFontInstalled(font.probe)) },
        { label: t("Yours"), fonts: [...ownTextFonts(), ...ownFonts()] },
        // The ornamented initials have capitals only.
        ...GENRE_FONTS.filter((group) => group.id !== "initials"),
      ].filter((group) => group.fonts.length > 0),
    [],
  );
  return (
    <label className="setting-line">
      <span className="setting-label">{label}</span>
      <select aria-label={name} value={value} onChange={(event) => onChange(event.target.value)}>
        {!groups.some((group) => group.fonts.some((font) => font.id === value)) && <option value={value}>{t("Book")}</option>}
        {groups.map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.fonts.map((font) => (
              <option key={font.id} value={font.id}>
                {font.name}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** A finished cover of the writer's own: a PDF, or a picture that is set at the right size. */
export function ReadyCoverPage({ size }: { size: CoverSize }) {
  const { project, store, changeProject, notify } = useStudio();
  const [over, setOver] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  if (!project || !store) return null;
  const cover = project.paperback;
  const ready = cover?.ready;

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pdf = new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-");
      if (!pdf && !file.type.startsWith("image/")) {
        setProblem(t("{name} is not a PDF or a picture.", { name: file.name }));
        return;
      }
      let shape = { w: 0, h: 0 };
      if (pdf) shape = pdfInches(bytes) ?? shape;
      else {
        const picture = await decodePicture(bytes, file.type, true);
        URL.revokeObjectURL(picture.url);
        shape = { w: picture.width, h: picture.height };
      }
      const path = `${ASSETS_DIR}/${await hashBytes(bytes)}.${pdf ? "pdf" : extensionFor(file.type)}`;
      await store.writeBytes(path, bytes);
      changeProject((current) => ({ ...current, paperback: { ...(current.paperback ?? newPaperback("#2b2b2b")), kind: "ready", ready: { file: path, name: file.name, ...shape } } }), { label: t("the paperback cover") });
    } catch {
      setProblem(t("Novel Surgeon could not open {name}.", { name: file.name }));
    }
  };
  const input = <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ""; }} />;

  if (!cover || !ready) {
    return (
      <div className="wrap-empty">
        <label
          className={over ? "cover-drop over" : "cover-drop"}
          onDragOver={(event) => {
            event.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setOver(false);
            void choose(event.dataTransfer.files[0]);
          }}
        >
          <ImageIcon size={34} />
          <strong>{t("Choose your finished cover, or drop it here")}</strong>
          <span className="muted">
            {t("A PDF or picture of the back, spine and front together, {width} × {height} in for this book.", { width: size.width.toFixed(3), height: size.height.toFixed(3) })}
          </span>
          {input}
        </label>
        {problem && (
          <p className="cover-problem" role="alert">
            {problem}
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="wrap-page">
      {ready.file.endsWith(".pdf") ? <PdfPreview store={store} file={ready.file} name={ready.name} /> : <ReadyPicture project={project} store={store} cover={cover} size={size} />}
      <div className="wrap-side">
        <strong className="wrap-name">{ready.name}</strong>
        <Notes notes={readyNotes(ready, size)} />
        {problem && (
          <p className="cover-problem" role="alert">
            {problem}
          </p>
        )}
        <div className="row">
          <label className="ghost small file-button">
            {tx("Choose a different file{input}", { input })}
          </label>
          <button
            type="button"
            className="ghost small"
            onClick={() => {
              changeProject((current) => ({ ...current, paperback: current.paperback && { ...current.paperback, kind: "made", ready: undefined } }), { label: t("removing the paperback cover") });
              notify(t("Removed your paperback cover"));
            }}
          >
            {t("Remove")}
          </button>
        </div>
      </div>
    </div>
  );
}

function ReadyPicture({ project, store, cover, size }: { project: Project; store: ProjectStore; cover: Cover; size: CoverSize }) {
  const shown = useMemo<Cover>(() => ({ ...cover, kind: "ready" }), [cover]);
  const art = useArt(project, store, shown);
  const plan = useMemo<PaperbackPlan>(() => ({ front: null, spine: { turned: true, pieces: [], logo: null, note: null }, back: null, logo: null }), []);
  return art ? <Sheet project={project} cover={shown} size={size} art={art} plan={plan} guides /> : <div className="wrap-stage" />;
}

/** Browsers show a PDF themselves. The desktop app has no viewer built in, so there it is named instead. */
function PdfPreview({ store, file, name }: { store: ProjectStore; file: string; name: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const viewer = navigator.pdfViewerEnabled && !/Electron/.test(navigator.userAgent);
  useEffect(() => {
    let live = true;
    let made: string | null = null;
    void store
      .readBytes(file)
      .catch(() => null)
      .then((bytes) => {
        if (!live) return;
        setMissing(!bytes);
        made = bytes ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" })) : null;
        setUrl(made);
      });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [store, file]);
  return (
    <div className="wrap-stage">
      {viewer && url ? (
        <iframe className="wrap-pdf" title={name} src={`${url}#toolbar=0&navpanes=0&view=Fit`} />
      ) : (
        <p className="muted">{missing ? t("The file is missing. Choose it again.") : t("Your PDF is saved unchanged.")}</p>
      )}
    </div>
  );
}
