import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { setTheme } from "../model/project";
import {
  DEFAULT_PAGE,
  DISPLAY_FONTS,
  GENRE_FONTS,
  TEXT_FONTS,
  isFontInstalled,
  resolvePage,
  type FontChoice,
  type PageStyle,
} from "../model/pageStyle";
import { PAPER_COLORS, pageInk, paperColor, type PaperPreset } from "../model/types";
import { ACCENT_PRESETS, DESK_THEMES, MINIMAL_PARTS, setAppearance, useAppearance, type DeskTheme } from "../state/appearance";
import { enterMinimal } from "../state/minimal";
import { COVER_FILE, KINDLE } from "../model/cover";
import { CoverEditor, removeCover } from "./CoverEditor";
import { useStudio } from "../state/studio";
import { ColorField } from "./fields";
import { CheckIcon, CloseIcon } from "./Icons";

type Section = "desk" | "minimal" | "page" | "dropcap" | "book";

const SECTIONS: { id: Section; label: string; hint: string; needsBook: boolean }[] = [
  { id: "minimal", label: "Minimal mode", hint: "Only the page", needsBook: false },
  { id: "desk", label: "Desk", hint: "Theme, accent and sidebar", needsBook: false },
  { id: "page", label: "Page", hint: "Paper, type and paragraphs", needsBook: true },
  { id: "dropcap", label: "Drop cap", hint: "The big first letter", needsBook: true },
  { id: "book", label: "This book", hint: "Close or delete", needsBook: true },
];

const PAPER_NAMES: Record<Exclude<PaperPreset, "custom">, string> = {
  white: "White",
  cream: "Cream",
  sepia: "Sepia",
  silver: "Silver",
  gray: "Gray",
  charcoal: "Charcoal",
  midnight: "Midnight",
  espresso: "Espresso",
  graphite: "Graphite",
  black: "Black",
};

let lastSection: Section = "minimal";

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const hasBook = !!studio.project;
  const [section, setSectionState] = useState<Section>(hasBook ? lastSection : "desk");
  const setSection = (next: Section) => {
    lastSection = next;
    setSectionState(next);
  };
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    dialog.current?.querySelector<HTMLElement>(".settings-nav button.on")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // With a book open, minimal mode comes first; on the projects page the look of the desk does.
  const sections = hasBook ? SECTIONS : SECTIONS.filter((item) => !item.needsBook).reverse();
  return (
    <div className="modal-back" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={dialog} className="settings-dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-head">
          <h2 id="settings-title">Settings</h2>
          <button type="button" className="icon-button" aria-label="Close settings" onClick={onClose}>
            <CloseIcon />
          </button>
        </header>
        <div className="settings-body">
          <nav className="settings-nav" aria-label="Settings sections">
            {sections.map((item) => (
              <button key={item.id} type="button" className={section === item.id ? "on" : ""} aria-current={section === item.id} onClick={() => setSection(item.id)}>
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </button>
            ))}
          </nav>
          <div className="settings-content">
            {section === "desk" && <DeskSection />}
            {section === "minimal" && <MinimalSection onClose={onClose} />}
            {section === "page" && hasBook && <PageSection />}
            {section === "dropcap" && hasBook && <DropCapSection />}
            {section === "book" && hasBook && <BookSection onClose={onClose} />}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Desk ---------- */

function DeskSection() {
  const appearance = useAppearance();
  const custom = !ACCENT_PRESETS.some((preset) => preset.hex.toLowerCase() === appearance.accent.toLowerCase());
  return (
    <div className="settings-stack">
      <Group title="Theme" hint="The color of everything around the page. Saved on this computer for every book.">
        {(["dark", "light"] as const).map((mode) => (
          <div key={mode} className="theme-row">
            <span className="theme-mode">{mode === "dark" ? "Dark" : "Light"}</span>
            <div className="theme-grid" role="radiogroup" aria-label={`${mode} themes`}>
              {DESK_THEMES.filter((theme) => theme.mode === mode).map((theme) => (
                <ThemeCard key={theme.id} theme={theme} accent={appearance.accent} on={appearance.desk === theme.id} onPick={() => setAppearance({ desk: theme.id })} />
              ))}
            </div>
          </div>
        ))}
      </Group>
      <Group title="Accent" hint="Buttons, highlights and the active tab.">
        <div className="swatches">
          {ACCENT_PRESETS.map((preset) => (
            <button
              key={preset.hex}
              type="button"
              className={appearance.accent.toLowerCase() === preset.hex ? "swatch on" : "swatch"}
              style={{ background: preset.hex }}
              aria-label={`${preset.name} accent`}
              aria-pressed={appearance.accent.toLowerCase() === preset.hex}
              title={preset.name}
              onClick={() => setAppearance({ accent: preset.hex })}
            />
          ))}
          <span className={custom ? "custom-accent on" : "custom-accent"}>
            <span className="muted small">Custom</span>
            <ColorField label="Accent color" value={appearance.accent} onChange={(hex) => setAppearance({ accent: hex })} />
          </span>
        </div>
      </Group>
      <Group title="Sidebar">
        <Toggle
          checked={appearance.sidebar === "open"}
          onChange={(open) => setAppearance({ sidebar: open ? "open" : "collapsed" })}
          label="Show the chapter sidebar"
          hint={"Ctrl + \\ hides and shows it at any time."}
        />
      </Group>
    </div>
  );
}

function ThemeCard({ theme, accent, on, onPick }: { theme: DeskTheme; accent: string; on: boolean; onPick: () => void }) {
  const c = theme.colors;
  return (
    <button type="button" role="radio" aria-checked={on} className={on ? "theme-card on" : "theme-card"} onClick={onPick}>
      <span className="theme-mini" style={{ background: c.bg, borderColor: c.line }} aria-hidden="true">
        <span className="theme-mini-side" style={{ background: c.panel, borderColor: c.line }}>
          <span style={{ background: accent }} />
          <span style={{ background: c.faint }} />
          <span style={{ background: c.faint }} />
        </span>
        <span className="theme-mini-page" style={{ background: c.raised }}>
          <span style={{ background: c.text }} />
          <span style={{ background: c.muted }} />
          <span style={{ background: c.muted }} />
        </span>
      </span>
      <span className="theme-name">
        {on && <CheckIcon size={13} />} {theme.name}
      </span>
    </button>
  );
}

/* ---------- Page ---------- */

function usePage() {
  const studio = useStudio();
  const theme = studio.project!.theme;
  const page = resolvePage(theme.page);
  const set = (patch: Partial<PageStyle>) =>
    studio.changeProject((project) => setTheme(project, { ...project.theme, page: { ...resolvePage(project.theme.page), ...patch } }), {
      label: "page style",
      coalesce: "page-style",
    });
  const setPaper = (paper: PaperPreset, paperHex?: string) =>
    studio.changeProject((project) => setTheme(project, { ...project.theme, paper, paperHex: paperHex ?? project.theme.paperHex }), {
      label: "paper color",
      coalesce: "paper",
    });
  return { theme, page, set, setPaper };
}

function PageSection() {
  const { theme, page, set, setPaper } = usePage();
  return (
    <div className="settings-split">
      <div className="settings-stack">
        <Group title="Paper" hint="How the page looks while you write. Printed and exported books are always dark text on white.">
          <div className="swatches">
            {(Object.keys(PAPER_COLORS) as Exclude<PaperPreset, "custom">[]).map((paper) => (
              <button
                key={paper}
                type="button"
                className={theme.paper === paper ? "paper-swatch on" : "paper-swatch"}
                style={{ background: PAPER_COLORS[paper], color: pageInk(PAPER_COLORS[paper]).ink }}
                aria-pressed={theme.paper === paper}
                onClick={() => setPaper(paper)}
              >
                {PAPER_NAMES[paper]}
              </button>
            ))}
            <span className={theme.paper === "custom" ? "custom-accent on" : "custom-accent"}>
              <span className="muted small">Custom</span>
              <ColorField label="Paper color" value={paperColor(theme)} onChange={(hex) => setPaper("custom", hex)} />
            </span>
          </div>
        </Group>
        <Group title="Typeface">
          <FontSelect value={page.font} onChange={(font) => set({ font })} fonts={TEXT_FONTS} label="Text typeface" />
          <Slider label="Size" value={page.size} min={14} max={26} step={1} format={(value) => `${value} px`} onChange={(size) => set({ size })} />
          <Choice
            label="Line spacing"
            value={nearest(page.leading, [1.4, 1.62, 1.85, 2.05])}
            options={[
              [1.4, "Snug"],
              [1.62, "Normal"],
              [1.85, "Roomy"],
              [2.05, "Double"],
            ]}
            onChange={(leading) => set({ leading })}
          />
          <Choice
            label="Page width"
            value={page.width}
            options={[
              ["narrow", "Narrow"],
              ["medium", "Medium"],
              ["wide", "Wide"],
            ]}
            onChange={(width) => set({ width })}
          />
        </Group>
        <Group title="Paragraphs">
          <Choice
            label="Style"
            value={page.paragraphs}
            options={[
              ["indent", "Indented (book)"],
              ["spaced", "Spaced (web)"],
            ]}
            onChange={(paragraphs) => set({ paragraphs })}
          />
          {page.paragraphs === "indent" && (
            <>
              <Slider label="Indent" value={page.indent} min={0.5} max={3} step={0.25} format={(value) => `${value} em`} onChange={(indent) => set({ indent })} />
              <Toggle
                checked={page.flushOpening}
                onChange={(flushOpening) => set({ flushOpening })}
                label="No indent on opening paragraphs"
                hint="The first paragraph of a chapter or scene starts flush left, as in most printed books."
              />
            </>
          )}
          <Choice
            label="Alignment"
            value={page.align}
            options={[
              ["left", "Ragged right"],
              ["justify", "Justified"],
            ]}
            onChange={(align) => set({ align })}
          />
          <Toggle checked={page.hyphenate || page.align === "justify"} disabled={page.align === "justify"} onChange={(hyphenate) => set({ hyphenate })} label="Hyphenate long words" hint={page.align === "justify" ? "Always on with justified text, to avoid gaps." : undefined} />
        </Group>
        <button type="button" className="link-button" onClick={() => set({ ...pick(DEFAULT_PAGE, ["font", "size", "leading", "width", "paragraphs", "indent", "flushOpening", "align", "hyphenate"]) })}>
          Reset page to defaults
        </button>
      </div>
      <PagePreview />
    </div>
  );
}

function DropCapSection() {
  const { page, set } = usePage();
  const [sampleLetter, setSampleLetter] = useState<string>("B");
  const off = page.dropCap === "off";
  return (
    <div className="settings-split">
      <div className="settings-stack">
        <Group title="Drop cap" hint="An enlarged first letter at the start of every chapter.">
          <Choice
            label="Style"
            value={page.dropCap}
            options={[
              ["off", "Off"],
              ["drop", "Dropped"],
              ["raised", "Raised"],
            ]}
            onChange={(dropCap) => set({ dropCap })}
          />
        </Group>
        <fieldset className="settings-fieldset" disabled={off}>
          <Group title="Look">
            <Choice
              label="Height"
              value={page.dropLines}
              options={[
                [2, "2 lines"],
                [3, "3 lines"],
                [4, "4 lines"],
                [5, "5 lines"],
              ]}
              onChange={(dropLines) => set({ dropLines })}
            />
            <DropFontPicker value={page.dropFont} letter={sampleLetter} bold={page.dropBold} onChange={(dropFont) => set({ dropFont })} />
            <Toggle checked={page.dropBold} onChange={(dropBold) => set({ dropBold })} label="Bold" />
          </Group>
          <Group title="Spacing" hint="Room between the big letter and the lines beside it, so the text never hugs it.">
            <Choice
              label="Space after"
              value={page.dropGap}
              options={[
                [0, "None"],
                [0.2, "Small"],
                [0.4, "Medium"],
                [0.65, "Large"],
              ]}
              onChange={(dropGap) => set({ dropGap })}
            />
            <Toggle
              checked={page.dropOptical}
              onChange={(dropOptical) => set({ dropOptical })}
              label="Optical spacing"
              hint="Open letters like T, V, W and Y already leave a gap, so they get about a third of the space. Rounded letters like B, D and O get all of it, so every chapter opening looks evenly spaced."
            />
            <Choice label="Preview with" value={sampleLetter} options={SAMPLE_LETTERS.map((letter) => [letter, letter] as [string, string])} onChange={setSampleLetter} />
          </Group>
          <Group title="Color">
            <Choice
              label="Color"
              value={page.dropColor}
              options={[
                ["ink", "Same as text"],
                ["accent", "Accent"],
                ["custom", "Custom"],
              ]}
              onChange={(dropColor) => set({ dropColor })}
            />
            {page.dropColor === "custom" && <ColorField label="Drop cap color" value={page.dropHex} onChange={(dropHex) => set({ dropHex })} />}
          </Group>
          <Group title="Opening line">
            <Toggle checked={page.leadIn} onChange={(leadIn) => set({ leadIn })} label="Small capitals for the rest of the first line" hint="A classic touch that eases the eye from the big letter into the text." />
          </Group>
        </fieldset>
      </div>
      <PagePreview letter={sampleLetter} />
    </div>
  );
}

const SAMPLE_LETTERS = ["B", "T", "O", "W", "A", "H"] as const;
const SAMPLE_OPENINGS: Record<string, string> = {
  B: "Before the sun was up the river was already cold, and it kept the cold long after.",
  T: "The river was cold, and it kept the cold long after the sun had gone.",
  O: "Only the river was awake, cold and quick, keeping the cold long after the sun had gone.",
  W: "When the river turned cold it kept the cold long after the sun had gone.",
  A: "At the bend the river was cold, and it kept the cold long after the sun had gone.",
  H: "Her river was cold, and it kept the cold long after the sun had gone.",
};

/** A small page using exactly the same rules as the writing page. */
function PagePreview({ letter = "T" }: { letter?: string }) {
  const studio = useStudio();
  return (
    <aside className="page-preview" aria-label="Preview">
      <span className="preview-label">Preview</span>
      <div className="preview-paper">
        <h3>{studio.project?.chapters[0]?.title || "Chapter One"}</h3>
        <div className="page-sample">
          <p data-initial={letter}>{SAMPLE_OPENINGS[letter] ?? SAMPLE_OPENINGS.T} Mara stood on the bank and watched the water take the last of the light.</p>
          <p>She had come back because the letter said she should. It was very short, and it was really only one line, written in a hand she knew.</p>
          <hr />
          <p>Morning came gray. The boards of the porch were loud under her feet, and the house smelled of rain.</p>
          <p>Somewhere upstairs a door moved on its hinges.</p>
        </div>
      </div>
    </aside>
  );
}

/* ---------- Book ---------- */

function BookSection({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="settings-stack">
      <BookCoverGroup />
      <Group title={studio.project?.title ?? "This book"} hint={studio.inMemory ? "This book is only in memory until you save it to your library." : "Saved in your Novel Surgeon folder as you write."}>
        <div className="row">
          <button type="button" onClick={() => { onClose(); void studio.closeProject(); }}>
            Close this book
          </button>
        </div>
      </Group>
      {studio.libraryId && (
        <Group title="Delete" hint="Moves the whole book to Deleted on the projects page, where you can restore it until you erase it.">
          {confirm ? (
            <div className="confirm-row">
              <span>Move “{studio.project?.title}” to Deleted? You can restore it from the projects page.</span>
              <div className="row">
                <button type="button" className="danger" onClick={() => void studio.deleteProject(studio.libraryId!)}>
                  Move to Deleted
                </button>
                <button type="button" className="ghost" onClick={() => setConfirm(false)}>
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="danger-outline" onClick={() => setConfirm(true)}>
              Delete this book…
            </button>
          )}
        </Group>
      )}
    </div>
  );
}

/* ---------- Small controls ---------- */

/** The open book's cover: a thumbnail, and buttons to add, crop or remove it. */
function BookCoverGroup() {
  const studio = useStudio();
  const store = studio.store;
  const [version, setVersion] = useState(0);
  const [url, setUrl] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!store) return;
    let made: string | null = null;
    let live = true;
    void store
      .readBytes(COVER_FILE)
      .catch(() => null)
      .then((bytes) => {
        if (!live) return;
        made = bytes ? URL.createObjectURL(new Blob([bytes as BlobPart], { type: "image/jpeg" })) : null;
        setUrl(made);
      });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [store, version]);
  if (!store || !studio.project) return null;
  return (
    <Group title="Cover" hint={`Shown on your bookshelf. Saved at Kindle’s cover size, ${KINDLE.width.toLocaleString()} × ${KINDLE.height.toLocaleString()} pixels.`}>
      <div className="book-cover-row">
        <span className={url ? "cover large has-picture" : "cover large cover-empty"} aria-hidden="true">
          {url ? <img src={url} alt="" /> : <span className="muted small">No cover</span>}
          <span className="cover-spine" />
        </span>
        <div className="settings-controls">
          <button type="button" onClick={() => setEditing(true)}>
            {url ? "Change or crop the cover…" : "Add a cover…"}
          </button>
          {url && (
            <button
              type="button"
              className="ghost"
              onClick={() => void removeCover(store).then(() => setVersion((value) => value + 1))}
            >
              Remove the cover
            </button>
          )}
        </div>
      </div>
      {editing && (
        <CoverEditor
          title={studio.project.title}
          store={store}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setVersion((value) => value + 1);
            studio.refreshProjects();
          }}
        />
      )}
    </Group>
  );
}

function MinimalSection({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const appearance = useAppearance();
  const keep = appearance.minimalKeep;
  const setKeep = (id: (typeof MINIMAL_PARTS)[number]["id"], on: boolean) =>
    setAppearance({ minimalKeep: MINIMAL_PARTS.map((part) => part.id).filter((part) => (part === id ? on : keep.includes(part))) });
  return (
    <>
      <p className="muted settings-intro">
        Minimal mode hides everything but your words and a small button to leave it. Turn it on with the corners button in the top bar or{" "}
        <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>; <kbd>Esc</kbd> leaves it.
      </p>
      <Group title="Keep on screen" hint={keep.length === 0 ? "Everything is hidden: the barest page." : `Keeping ${keep.length} of ${MINIMAL_PARTS.length}.`}>
        {MINIMAL_PARTS.map((part) => (
          <Toggle key={part.id} checked={keep.includes(part.id)} onChange={(on) => setKeep(part.id, on)} label={part.label} hint={part.hint} />
        ))}
        {keep.length > 0 && (
          <button type="button" className="ghost small align-start" onClick={() => setAppearance({ minimalKeep: [] })}>
            Hide everything again
          </button>
        )}
      </Group>
      <Group title="Screen">
        <Toggle
          checked={appearance.minimalFullscreen}
          onChange={(on) => setAppearance({ minimalFullscreen: on })}
          label="Fill the whole screen"
          hint="Hides the window’s title bar and your taskbar too. Leaving minimal mode puts the window back."
        />
      </Group>
      {studio.project && (
        <button
          type="button"
          className="primary align-start"
          onClick={() => {
            onClose();
            studio.setView("manuscript");
            enterMinimal();
          }}
        >
          Try minimal mode now
        </button>
      )}
    </>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="settings-group">
      <h3>{title}</h3>
      {hint && <p className="muted small">{hint}</p>}
      <div className="settings-controls">{children}</div>
    </section>
  );
}

function Choice<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  return (
    <div className="setting-line">
      <span className="setting-label">{label}</span>
      <div className="segmented" role="radiogroup" aria-label={label}>
        {options.map(([option, text]) => (
          <button key={String(option)} type="button" role="radio" aria-checked={value === option} className={value === option ? "on" : ""} onClick={() => onChange(option)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="setting-line">
      <span className="setting-label">{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
      <span className="setting-value">{format(value)}</span>
    </label>
  );
}

function Toggle({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  return (
    <label className={disabled ? "toggle-line disabled" : "toggle-line"}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      <span className="switch" aria-hidden="true" />
      <span>
        {label}
        {hint && <span className="muted small block">{hint}</span>}
      </span>
    </label>
  );
}

/**
 * Drop cap typefaces by genre: pick a genre, then a tile showing your letter
 * in each face. "Everyday" holds the text faces and decorative ones already on
 * this computer.
 */
function DropFontPicker({ value, letter, bold, onChange }: { value: string; letter: string; bold: boolean; onChange: (id: string) => void }) {
  const everyday = useMemo(
    () => [
      { id: "body", name: "Same as the text", stack: "var(--page-font)" },
      ...[...TEXT_FONTS, ...DISPLAY_FONTS].filter((font) => isFontInstalled(font.probe)).map((font) => ({ id: font.id, name: font.name, stack: font.stack })),
    ],
    [],
  );
  const groups = useMemo(() => [{ id: "everyday", label: "Everyday", fonts: everyday }, ...GENRE_FONTS], [everyday]);
  const [genre, setGenre] = useState(() => groups.find((group) => group.fonts.some((font) => font.id === value))?.id ?? "everyday");
  const shown = groups.find((group) => group.id === genre) ?? groups[0];
  const current = groups.flatMap((group) => group.fonts).find((font) => font.id === value);
  return (
    <div className="setting-line top">
      <span className="setting-label">Typeface</span>
      <div className="dropfont-picker">
        <div className="genre-chips" role="tablist" aria-label="Typeface genre">
          {groups.map((group) => (
            <button key={group.id} type="button" role="tab" aria-selected={genre === group.id} className={genre === group.id ? "on" : ""} onClick={() => setGenre(group.id)}>
              {group.label}
            </button>
          ))}
        </div>
        <div className="dropfont-grid" role="radiogroup" aria-label={`${shown.label} typefaces`}>
          {shown.fonts.map((font) => (
            <button
              key={font.id}
              type="button"
              role="radio"
              aria-checked={value === font.id}
              className={value === font.id ? "dropfont-tile on" : "dropfont-tile"}
              onClick={() => onChange(font.id)}
              title={font.name}
            >
              <span className="dropfont-letter" style={{ fontFamily: font.stack, fontWeight: bold ? 700 : 400 }}>
                {letter}
              </span>
              <span className="dropfont-name">{font.name}</span>
            </button>
          ))}
        </div>
        {current && <span className="muted small">Using {current.name}</span>}
      </div>
    </div>
  );
}

function FontSelect({ value, onChange, fonts, label, withBody }: { value: string; onChange: (id: string) => void; fonts: FontChoice[]; label: string; withBody?: boolean }) {
  const available = useMemo(() => new Map(fonts.map((font) => [font.id, isFontInstalled(font.probe)])), [fonts]);
  const text = fonts.filter((font) => font.kind === "text");
  const display = fonts.filter((font) => font.kind === "display");
  const option = (font: FontChoice) => (
    <option key={font.id} value={font.id} disabled={!available.get(font.id) && font.id !== value} style={{ fontFamily: font.stack }}>
      {font.name}
      {available.get(font.id) ? "" : " (not on this computer)"}
    </option>
  );
  return (
    <label className="setting-line">
      <span className="setting-label">{withBody ? "Typeface" : "Font"}</span>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
        {withBody && <option value="body">Same as the text</option>}
        {display.length > 0 ? (
          <>
            <optgroup label="Text faces">{text.map(option)}</optgroup>
            <optgroup label="Decorative">{display.map(option)}</optgroup>
          </>
        ) : (
          text.map(option)
        )}
      </select>
    </label>
  );
}

function nearest(value: number, options: number[]): number {
  return options.reduce((best, option) => (Math.abs(option - value) < Math.abs(best - value) ? option : best), options[0]);
}

function pick<T extends object, K extends keyof T>(source: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const key of keys) out[key] = source[key];
  return out;
}
