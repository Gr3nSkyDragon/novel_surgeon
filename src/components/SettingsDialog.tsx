import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { setTheme } from "../model/project";
import {
  DEFAULT_PAGE,
  DISPLAY_FONTS,
  TEXT_FONTS,
  isFontInstalled,
  resolvePage,
  type FontChoice,
  type PageStyle,
} from "../model/pageStyle";
import { PAPER_COLORS, type PaperPreset } from "../model/types";
import { ACCENT_PRESETS, DESK_THEMES, setAppearance, useAppearance, type DeskTheme } from "../state/appearance";
import { useStudio } from "../state/studio";
import { ColorField } from "./fields";
import { CheckIcon, CloseIcon } from "./Icons";

type Section = "desk" | "page" | "dropcap" | "book";

const SECTIONS: { id: Section; label: string; hint: string; needsBook: boolean }[] = [
  { id: "desk", label: "Desk", hint: "Theme, accent and sidebar", needsBook: false },
  { id: "page", label: "Page", hint: "Paper, type and paragraphs", needsBook: true },
  { id: "dropcap", label: "Drop cap", hint: "The big first letter", needsBook: true },
  { id: "book", label: "This book", hint: "Close or delete", needsBook: true },
];

const PAPER_NAMES: Record<Exclude<PaperPreset, "custom">, string> = { white: "White", cream: "Cream", sepia: "Sepia" };

let lastSection: Section = "desk";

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

  const sections = SECTIONS.filter((item) => hasBook || !item.needsBook);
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
      <Group title="Theme" hint="The colour of everything around the page. Saved on this computer for every book.">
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
            <ColorField label="Accent colour" value={appearance.accent} onChange={(hex) => setAppearance({ accent: hex })} />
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
      label: "paper colour",
      coalesce: "paper",
    });
  return { theme, page, set, setPaper };
}

function PageSection() {
  const { theme, page, set, setPaper } = usePage();
  return (
    <div className="settings-split">
      <div className="settings-stack">
        <Group title="Paper">
          <div className="swatches">
            {(Object.keys(PAPER_COLORS) as Exclude<PaperPreset, "custom">[]).map((paper) => (
              <button
                key={paper}
                type="button"
                className={theme.paper === paper ? "paper-swatch on" : "paper-swatch"}
                style={{ background: PAPER_COLORS[paper] }}
                aria-pressed={theme.paper === paper}
                onClick={() => setPaper(paper)}
              >
                {PAPER_NAMES[paper]}
              </button>
            ))}
            <span className={theme.paper === "custom" ? "custom-accent on" : "custom-accent"}>
              <span className="muted small">Custom</span>
              <ColorField label="Paper colour" value={theme.paper === "custom" ? theme.paperHex : PAPER_COLORS[theme.paper]} onChange={(hex) => setPaper("custom", hex)} />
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
            <FontSelect value={page.dropFont} onChange={(dropFont) => set({ dropFont })} fonts={[...TEXT_FONTS, ...DISPLAY_FONTS]} label="Drop cap typeface" withBody />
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
          <Group title="Colour">
            <Choice
              label="Colour"
              value={page.dropColor}
              options={[
                ["ink", "Same as text"],
                ["accent", "Accent"],
                ["custom", "Custom"],
              ]}
              onChange={(dropColor) => set({ dropColor })}
            />
            {page.dropColor === "custom" && <ColorField label="Drop cap colour" value={page.dropHex} onChange={(dropHex) => set({ dropHex })} />}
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
          <p>Morning came grey. The boards of the porch were loud under her feet, and the house smelled of rain.</p>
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
      <Group title={studio.project?.title ?? "This book"} hint={studio.inMemory ? "This book is only in memory until you save it to your library." : "Saved in your Bookplate folder as you write."}>
        <div className="row">
          <button type="button" onClick={() => { onClose(); void studio.closeProject(); }}>
            Close this book
          </button>
        </div>
      </Group>
      {studio.libraryId && (
        <Group title="Delete" hint="Removes the book's folder: chapters, boards and pictures.">
          {confirm ? (
            <div className="confirm-row">
              <span>Delete “{studio.project?.title}” and all its files? This cannot be undone.</span>
              <div className="row">
                <button type="button" className="danger" onClick={() => void studio.deleteProject(studio.libraryId!)}>
                  Delete the book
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
