import { GrammarGroup } from "./GrammarSettings";
import { CUSTOM_DESK, contrastOf, customTheme, deskTheme, type CustomDesk } from "../model/deskThemes";
import { autoNumbers } from "../model/chapterNumbers";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { setTheme } from "../model/project";
import {
  DEFAULT_PAGE,
  DISPLAY_FONTS,
  GENRE_FONTS,
  TEXT_FONTS,
  fontById,
  isFontInstalled,
  ownTextFonts,
  resolvePage,
  textFontId,
  type FontChoice,
  type PageStyle,
} from "../model/pageStyle";
import { DEFAULT_ORNAMENTS, ORNAMENTS, SCENE_TEXT, chosenOrnament, groupOf, moveOrnament, ornamentUrl, ownOrnament, type Ornament, type OrnamentSize, type OrnamentUse } from "../model/ornaments";
import { PAPER_COLORS, pageInk, paperColor, type PaperPreset, type Project } from "../model/types";
import { addDropCaps, addPieces, addTextFonts, carryOwn, forgetOwn, forgetTextFont, loadCollection, ownFontList, ownPieces, tintPiece, useOwnArt } from "../state/ownArt";
import { LanguageGroup } from "./LanguageGroup";
import { ACCENT_PRESETS, DESK_THEMES, MINIMAL_PARTS, setAppearance, setShowMarkdown, useAppearance, type DeskTheme } from "../state/appearance";
import { enterMinimal } from "../state/minimal";
import { COVER_FILE, KINDLE, coverInExports } from "../model/cover";
import { Choice, Group, Slider, Toggle } from "./controls";
import { BackupsSection } from "./BackupPlace";
import { LessonList } from "./Lessons";
import { HomeArtGroup } from "./HomeArt";
import { CoverEditor, removeCover } from "./CoverEditor";
import { useStudio } from "../state/studio";
import type { Part, Start } from "../model/tutorial";
import { ANSWERS } from "../model/tutorialScript";
import { useTutorial } from "../state/tutorial";
import { checkForUpdate, setAutoUpdate, useUpdates } from "../state/updates";
import { UpdateButton, UpdateRing } from "./Updates";
import { CREDITS } from "../model/credits";
import { ColorField } from "./fields";
import { CheckIcon, ChevronDownIcon, CloseIcon, PlusIcon } from "./Icons";
import { ToolbarArranger } from "./ToolbarArranger";
import { useDismiss } from "./useDismiss";

type Section = "desk" | "minimal" | "page" | "dropcap" | "ornaments" | "book" | "backups" | "tutorial" | "credits";

const SECTIONS: { id: Section; label: string; needsBook: boolean }[] = [
  { id: "minimal", label: "Minimal mode", needsBook: false },
  { id: "desk", label: "Desk", needsBook: false },
  { id: "page", label: "Page", needsBook: true },
  { id: "dropcap", label: "Drop cap", needsBook: true },
  { id: "ornaments", label: "Ornaments", needsBook: true },
  { id: "book", label: "This book", needsBook: true },
  { id: "backups", label: "Books and backups", needsBook: false },
  { id: "tutorial", label: "Tutorial", needsBook: false },
  { id: "credits", label: "Credits", needsBook: false },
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
  const sections = hasBook ? SECTIONS : (["desk", "minimal", "backups", "tutorial", "credits"] as const).map((id) => SECTIONS.find((item) => item.id === id)!);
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
              <button key={item.id} type="button" data-tour={`settings-${item.id}`} className={section === item.id ? "on" : ""} aria-current={section === item.id} onClick={() => setSection(item.id)}>
                <strong>{item.label}</strong>
              </button>
            ))}
          </nav>
          <div className="settings-content">
            {section === "desk" && <DeskSection />}
            {section === "minimal" && <MinimalSection onClose={onClose} />}
            {section === "page" && hasBook && <PageSection />}
            {section === "dropcap" && hasBook && <DropCapSection />}
            {section === "ornaments" && hasBook && <OrnamentSection />}
            {section === "book" && hasBook && <BookSection onClose={onClose} onBackups={() => setSection("backups")} />}
            {section === "backups" && <BackupsSection onClose={onClose} />}
            {section === "tutorial" && <TutorialSection onClose={onClose} />}
            {section === "credits" && <CreditsSection />}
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
      <Group title="Theme">
        <ThemeRows />
      </Group>
      <Group title="Accent">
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
      <HomeArtGroup />
      <Group title="Formatting bar">
        <ToolbarArranger />
      </Group>
      <div className="desk-groups">
        <Group title="Sidebar">
          <Toggle
            checked={appearance.sidebar === "open"}
            onChange={(open) => setAppearance({ sidebar: open ? "open" : "collapsed" })}
            label="Show the chapter sidebar"
          />
          <Toggle
            checked={appearance.hideChapters}
            onChange={(hideChapters) => setAppearance({ hideChapters })}
            label="Hide the chapter sidebar in side by side"
            hint="And the Loose Pages sidebar on the Scratchpad."
          />
          <Toggle
            checked={appearance.hideLoose}
            onChange={(hideLoose) => setAppearance({ hideLoose })}
            label="Hide the Loose Pages sidebar in side by side"
          />
          <Toggle
            checked={appearance.chapterTagNames}
            onChange={(chapterTagNames) => setAppearance({ chapterTagNames })}
            label="Tag names in the chapter list"
            hint="Show tag names in the sidebar. When off, a colored dot."
          />
        </Group>
        <Group title="Notes panel">
          <Toggle
            checked={appearance.goalsDash}
            onChange={(goalsDash) => setAppearance({ goalsDash })}
            label="Goals dashboard mode"
            hint="At the top of the notes panel."
          />
          <Toggle
            checked={appearance.sprintDash}
            onChange={(sprintDash) => setAppearance({ sprintDash })}
            label="Sprint dashboard mode"
            hint="At the top of the notes panel."
          />
        </Group>
        <Group title="Writing" wide>
          <Toggle
            checked={appearance.enterFlow}
            onChange={(enterFlow) => setAppearance({ enterFlow })}
            label="Enter, Enter, Enter"
            hint="Paragraph, scene break, new chapter."
          />
          <Toggle
            checked={appearance.smartPunctuation}
            onChange={(smartPunctuation) => setAppearance({ smartPunctuation })}
            label="Smart punctuation"
            hint="Curly quotes, em dashes, and ellipses. Backspace undoes one."
          />
          <Toggle
            checked={appearance.typewriter}
            onChange={(typewriter) => setAppearance({ typewriter })}
            label="Typewriter scrolling"
            hint="Keeps your line in the middle of the page."
          />
          <Toggle
            checked={appearance.suggestNames}
            onChange={(suggestNames) => setAppearance({ suggestNames })}
            label="Suggest Story Bible names"
            hint="Tab accepts one."
          />
          <Toggle
            checked={appearance.footnotes}
            onChange={(footnotes) => setAppearance({ footnotes })}
            label="Footnotes under each chapter"
          />
          <Toggle
            checked={appearance.spellcheck}
            onChange={(spellcheck) => setAppearance({ spellcheck })}
            label="Spellcheck"
            hint="Minimal mode has its own switch."
          />
          <Toggle
            checked={appearance.markdownMode}
            onChange={(markdownMode) => setAppearance({ markdownMode })}
            label="Markdown mode"
            hint="*italic*, **bold**, > quote, and --- scene break."
          />
          <Toggle
            checked={appearance.showMarkdown}
            onChange={setShowMarkdown}
            label="Show Markdown"
            hint="Shows the symbols instead of the formatting."
          />
          <Toggle
            checked={appearance.vimKeys}
            onChange={(vimKeys) => setAppearance({ vimKeys })}
            label="Vim keys"
            hint="Esc to move, i to write."
          />
          <Choice
            label="Focus on"
            value={appearance.focusOn}
            options={[["off", "Whole page"], ["paragraph", "Paragraph"], ["sentence", "Sentence"]]}
            onChange={(focusOn) => setAppearance({ focusOn })}
          />
        </Group>
        <GrammarGroup />
        <Group title="Projects">
          <Toggle
            checked={appearance.bookInfo}
            onChange={(bookInfo) => setAppearance({ bookInfo })}
            label="Show book details"
            hint="Word count, chapters, and last edited."
          />
        </Group>
        <Group title="Dictation">
          <Toggle
            checked={appearance.liveWords}
            onChange={(liveWords) => setAppearance({ liveWords })}
            label="Show words as you speak"
            hint="When off, words appear when you pause."
          />
        </Group>
        <Group title="Daily mood log">
          <Toggle
            checked={appearance.moodLog}
            onChange={(moodLog) => setAppearance({ moodLog })}
            label="Ask about my mood each day"
            hint="Once a day, when you open a book."
          />
        </Group>
        <UpdatesGroup />
      </div>
    </div>
  );
}

const THEME_ROWS = [["dark", "Dark"], ["light", "Light"], ["custom", "Custom"]] as const;

/** The themes, folded into a row for each kind. The row in use names its theme. */
function ThemeRows() {
  const appearance = useAppearance();
  const [open, setOpen] = useState<(typeof THEME_ROWS)[number][0] | null>(null);
  const current = deskTheme(appearance.desk, appearance.customDesk);
  const kind = appearance.desk === CUSTOM_DESK ? "custom" : current.mode;
  return (
    <div className="theme-rows">
      {THEME_ROWS.map(([id, label]) => (
        <div key={id} className="theme-row">
          <button type="button" className="theme-row-head" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
            <strong>{label}</strong>
            {kind === id && (
              <span className="theme-row-now">
                <i style={{ background: `linear-gradient(90deg, ${current.colors.panel} 50%, ${current.colors.raised} 50%)` }} aria-hidden="true" />
                {id === "custom" ? "In use" : current.name}
              </span>
            )}
            <ChevronDownIcon size={16} className={open === id ? "theme-caret open" : "theme-caret"} />
          </button>
          {open === id && (id === "custom" ? (
            <div className="theme-row-body theme-custom">
              <ThemeCard theme={customTheme(appearance.customDesk)} accent={appearance.accent} on={kind === "custom"} onPick={() => setAppearance({ desk: CUSTOM_DESK })} />
              <CustomColors />
            </div>
          ) : (
            <div className="theme-row-body theme-grid" role="radiogroup" aria-label={`${label} themes`}>
              {DESK_THEMES.filter((theme) => theme.mode === id).map((theme) => (
                <ThemeCard key={theme.id} theme={theme} accent={appearance.accent} on={appearance.desk === theme.id} onPick={() => setAppearance({ desk: theme.id })} />
              ))}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/** The writer's own scheme: three colors to pick, the rest follow. Changing one puts it to use. */
function CustomColors() {
  const { customDesk } = useAppearance();
  const set = (patch: Partial<CustomDesk>) => setAppearance({ desk: CUSTOM_DESK, customDesk: { ...customDesk, ...patch } });
  const faint = Math.min(contrastOf(customDesk.text, customDesk.bg), contrastOf(customDesk.text, customDesk.panel)) < 4.5;
  return (
    <div className="custom-desk">
      <div className="custom-desk-colors">
        {([["bg", "Background"], ["panel", "Panels"], ["text", "Text"]] as const).map(([key, label]) => (
          <span key={key} className="custom-desk-color">
            <span className="muted small">{label}</span>
            <ColorField label={`${label} color`} value={customDesk[key]} onChange={(hex) => set({ [key]: hex })} />
          </span>
        ))}
      </div>
      <label className="custom-desk-start">
        <span className="muted small">Start from</span>
        <select
          value=""
          onChange={(event) => {
            const { bg, panel, text } = deskTheme(event.target.value).colors;
            set({ bg, panel, text });
          }}
        >
          <option value="" disabled>
            Choose a theme
          </option>
          {DESK_THEMES.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
        </select>
      </label>
      {faint && (
        <p className="muted small" role="status">
          Text may be hard to read.
        </p>
      )}
    </div>
  );
}

/** Only in the installed app: the version, and whether it keeps itself up to date. */
function UpdatesGroup() {
  const update = useUpdates();
  if (!update) return null;
  const busy = update.state === "checking" || update.state === "downloading";
  const says = {
    idle: "",
    checking: "Looking for a new version…",
    current: "This is the newest version.",
    downloading: `Downloading ${update.latest}: ${Math.round(update.progress * 100)}%`,
    ready: `${update.latest} is ready. It is installed when you choose to restart.`,
    manual: `${update.latest} is out.`,
    failed: update.message ?? "",
  }[update.state];
  return (
    <Group title="Updates" hint={`You have version ${update.version}.`}>
      <Toggle
        checked={update.auto}
        onChange={(auto) => void setAutoUpdate(auto)}
        label="Download new versions by itself"
        hint="Asks before restarting."
      />
      <div className="row">
        <button type="button" disabled={busy} onClick={() => void checkForUpdate()}>
          Check now
        </button>
        <UpdateRing />
        <UpdateButton className="ghost" />
        <span className="muted small" role="status">{says}</span>
      </div>
    </Group>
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
  const set = (patch: Partial<PageStyle>) => {
    const styled = (project: Project) => {
      const next = { ...resolvePage(project.theme.page), ...patch };
      // Art of the writer's own travels in the book's folder.
      const carried = carryOwn(project, next);
      return { project: setTheme(carried.project, { ...project.theme, page: next }), files: carried.files };
    };
    for (const { path, bytes } of styled(studio.project!).files) {
      void studio.store?.writeBytes(path, bytes).catch(() => studio.notify("Couldn’t copy your art into this book’s folder."));
    }
    studio.changeProject((project) => styled(project).project, { label: "page style", coalesce: "page-style" });
  };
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
        <Group title="Paper" hint="Writing view only. Exports stay dark on white.">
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
          <TextFontPicker value={page.font} onChange={(font) => set({ font })} />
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
              ["print", "Paperback"],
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
                hint="First paragraph of a chapter or scene."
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
          <Toggle checked={page.hyphenate || page.align === "justify"} disabled={page.align === "justify"} onChange={(hyphenate) => set({ hyphenate })} label="Hyphenate long words" hint={page.align === "justify" ? "Always on with justified text." : undefined} />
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
        <Group title="Drop cap">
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
          <Group title="Spacing">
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
              hint="Less space after open letters such as T and Y."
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
            <Toggle checked={page.leadIn} onChange={(leadIn) => set({ leadIn })} label="Small capitals for the rest of the first line" />
          </Group>
        </fieldset>
      </div>
      <PagePreview letter={sampleLetter} />
    </div>
  );
}

const ORNAMENT_SIZES: [OrnamentSize, string][] = [
  ["small", "Small"],
  ["medium", "Medium"],
  ["large", "Large"],
  ["huge", "Extra large"],
];

function OrnamentSection() {
  const { page, set } = usePage();
  // A headpiece of the writer's own is known only once it has loaded: until then the title choices below would stay hidden.
  useOwnArt();
  const none = [{ id: "none", name: "None" }];
  const empty = [{ id: "space", name: "Empty line", text: "Empty line" }];
  const typed = Object.entries(SCENE_TEXT)
    .filter(([id]) => id !== "space")
    .map(([id, mark]) => ({ id, name: mark.name, text: mark.text }));
  const anyArt = (["head", "tail", "scene"] as const).some((use) => chosenOrnament(page, use));
  return (
    <div className="settings-split">
      <div className="settings-stack">
        <p className="muted small">Right-click an ornament to change its use.</p>
        <Group title="Chapter titles">
          <Choice
            label="Align"
            value={page.headAlign}
            options={[
              ["left", "Left"],
              ["center", "Center"],
              ["right", "Right"],
            ]}
            onChange={(headAlign) => set({ headAlign })}
          />
          {chosenOrnament(page, "head") && (
            <Choice
              label="Place"
              value={page.headPlace}
              options={[
                ["above", "Above the art"],
                ["on", "On the art"],
                ["below", "Below the art"],
              ]}
              onChange={(headPlace) => set({ headPlace })}
            />
          )}
          {chosenOrnament(page, "head") && page.headPlace === "on" && (
            <>
              <Choice
                label="Behind the title"
                value={page.headBack}
                options={[
                  ["blur", "Blurred"],
                  ["solid", "Solid"],
                  ["none", "Nothing"],
                ]}
                onChange={(headBack) => set({ headBack })}
              />
              <p className="muted small">Choose Nothing if the art already has a space for the title.</p>
            </>
          )}
        </Group>
        <Group title="Headpiece" hint="Art at the top of every chapter.">
          <OrnamentPicker use="head" label="Headpieces" plain={none} value={page.headpiece} onChange={(headpiece) => set({ headpiece })} />
          {chosenOrnament(page, "head") && <Choice label="Size" value={page.headSize} options={ORNAMENT_SIZES} onChange={(headSize) => set({ headSize })} />}
        </Group>
        <Group title="Tailpiece" hint="Under the last line of every chapter.">
          <OrnamentPicker use="tail" label="Tailpieces" plain={none} value={page.tailpiece} onChange={(tailpiece) => set({ tailpiece })} />
          {chosenOrnament(page, "tail") && <Choice label="Size" value={page.tailSize} options={ORNAMENT_SIZES} onChange={(tailSize) => set({ tailSize })} />}
        </Group>
        <Group title="Scene break" hint="Between scenes. The manuscript keeps a plain break.">
          <OrnamentPicker use="scene" label="Scene breaks" plain={empty} marks={typed} value={page.sceneBreak} onChange={(sceneBreak) => set({ sceneBreak })} />
          {chosenOrnament(page, "scene") && <Choice label="Size" value={page.sceneSize} options={ORNAMENT_SIZES} onChange={(sceneSize) => set({ sceneSize })} />}
        </Group>
        {anyArt && (
          <Group title="Color">
            <Choice
              label="Color"
              value={page.ornColor}
              options={[
                ["ink", "Same as text"],
                ["accent", "Accent"],
                ["custom", "Custom"],
              ]}
              onChange={(ornColor) => set({ ornColor })}
            />
            {page.ornColor === "custom" && <ColorField label="Ornament color" value={page.ornHex} onChange={(ornHex) => set({ ornHex })} />}
          </Group>
        )}
        <button type="button" className="link-button" onClick={() => set(DEFAULT_ORNAMENTS)}>
          Reset ornaments to defaults
        </button>
      </div>
      <PagePreview short />
    </div>
  );
}

/** Every drawing of one kind, in a scrolling grid, after Add your own and the plain choice. */
function OrnamentPicker({ use, label, plain, marks = [], value, onChange }: { use: OrnamentUse; label: string; plain: { id: string; name: string; text?: string }[]; marks?: { id: string; name: string; text?: string }[]; value: string; onChange: (id: string) => void }) {
  const studio = useStudio();
  useOwnArt();
  useEffect(() => void loadCollection(), []);
  const { ornamentMoves } = useAppearance();
  // The one in use stays listed here even after it is moved, so the book never changes behind the writer's back.
  const pieces = useMemo(() => ORNAMENTS.filter((piece) => groupOf(piece, ornamentMoves) === use || piece.id === value), [use, ornamentMoves, value]);
  const mine = ownPieces(studio.project, use, ornamentMoves, value);
  const [menu, setMenu] = useState<{ piece: Pick<Ornament, "id" | "name" | "use">; x: number; y: number } | null>(null);
  const chosen = mine.find((piece) => piece.id === value);
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    setBusy(true);
    const { ids, notes } = await addPieces(files, use);
    setBusy(false);
    if (ids.length) onChange(ids[ids.length - 1]);
    for (const note of notes.slice(0, 3)) studio.notify(note);
  };
  const tile = (id: string, name: string, content: ReactNode, piece?: Pick<Ornament, "id" | "name" | "use">) => (
    <button
      key={id}
      type="button"
      role="radio"
      aria-checked={value === id}
      aria-label={name}
      title={name}
      className={value === id ? "ornament-tile on" : "ornament-tile"}
      onClick={() => onChange(id)}
      onContextMenu={(event) => {
        if (!piece) return;
        event.preventDefault();
        // The menu key gives no place for the pointer, so the menu opens on the tile.
        const box = event.currentTarget.getBoundingClientRect();
        setMenu({ piece, x: event.clientX || box.left + 12, y: event.clientY || box.bottom - 8 });
      }}
    >
      {content}
    </button>
  );
  return (
    <>
    <div className={`ornament-grid ${use}`} role="radiogroup" aria-label={label}>
      <AddOwn className="ornament-tile add" accept="image/*,.svg" busy={busy} onFiles={add} title="Add your own: SVG, PNG, JPEG, WebP, or GIF" />
      {plain.map((item) => tile(item.id, item.name, <span className="ornament-plain">{item.text ?? item.name}</span>))}
      {mine.map((piece) => {
        const art = ownOrnament(piece.id);
        return art && tile(piece.id, piece.name, <img src={art.mask ?? art.picture} alt="" width={piece.w} height={piece.h} />, piece);
      })}
      {marks.map((item) => tile(item.id, item.name, <span className="ornament-plain">{item.text ?? item.name}</span>))}
      {pieces.map((piece: Ornament) => tile(piece.id, piece.name, <img src={ornamentUrl(piece.id)} alt="" loading="lazy" width={piece.w} height={piece.h} />, piece))}
    </div>
    {menu && (
      <OrnamentMenu
        at={menu}
        group={groupOf(menu.piece, ornamentMoves)}
        onClose={() => setMenu(null)}
        onMove={(next) => {
          setAppearance({ ornamentMoves: moveOrnament(ornamentMoves, menu.piece, next) });
          setMenu(null);
          studio.notify(`“${menu.piece.name}” is now with the ${GROUP_NAMES[next].list}`);
        }}
      />
    )}
    {chosen && (
      <OwnRow id={chosen.id} name={chosen.name}>
        <Toggle
          checked={chosen.tint}
          onChange={(tint) => {
            void tintPiece(chosen.id, tint);
            studio.changeProject((project) => ({ ...project, own: { ...project.own, pieces: project.own?.pieces?.map((piece) => (piece.id === chosen.id ? { ...piece, tint } : piece)) } }), { label: "ornament color" });
          }}
          label="Print in the ornament color"
          hint="Turn off to keep the picture’s own colors."
        />
      </OwnRow>
    )}
    </>
  );
}

const GROUP_NAMES: Record<OrnamentUse, { one: string; list: string }> = {
  head: { one: "headpiece", list: "headpieces" },
  tail: { one: "tailpiece", list: "tailpieces" },
  scene: { one: "scene break", list: "scene breaks" },
};

/** Right-click on an ornament: which group it belongs to. */
function OrnamentMenu({ at, group, onMove, onClose }: { at: { piece: { name: string }; x: number; y: number }; group: OrnamentUse; onMove: (use: OrnamentUse) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  useDismiss(true, onClose, box);
  useLayoutEffect(() => {
    const size = box.current!.getBoundingClientRect();
    setPlace({ left: Math.max(8, Math.min(at.x, window.innerWidth - size.width - 8)), top: Math.max(8, Math.min(at.y, window.innerHeight - size.height - 8)) });
  }, [at.x, at.y]);
  useEffect(() => {
    const before = document.activeElement;
    // Escape closes the menu and leaves Settings open.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      close.current();
    };
    const onScroll = () => close.current();
    window.addEventListener("keydown", onKey, true);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      document.removeEventListener("scroll", onScroll, true);
      if (before instanceof HTMLElement && before.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (place) box.current?.querySelector<HTMLElement>("[aria-checked=false]")?.focus({ preventScroll: true });
  }, [place]);
  return createPortal(
    <div
      ref={box}
      className="popover-menu ornament-menu"
      role="menu"
      aria-label={`Move ${at.piece.name}`}
      style={place ?? { left: at.x, top: at.y, visibility: "hidden" }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const items = [...box.current!.querySelectorAll<HTMLElement>("button")];
        const step = event.key === "ArrowDown" ? 1 : -1;
        items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
        event.preventDefault();
      }}
    >
      <span className="ornament-menu-name muted small">{at.piece.name}</span>
      {(["head", "tail", "scene"] as const).map((use) => (
        <button key={use} type="button" role="menuitemradio" aria-checked={group === use} className="menu-check" onClick={() => (group === use ? onClose() : onMove(use))}>
          <span className="menu-check-mark" aria-hidden="true">{group === use ? "✓" : ""}</span>
          Set as {GROUP_NAMES[use].one}
        </button>
      ))}
    </div>,
    document.body,
  );
}

/** A button that opens the file picker and hands over what was chosen. */
function AddOwn({ accept, busy, onFiles, title, className }: { accept: string; busy: boolean; onFiles: (files: File[]) => void; title: string; className: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className} disabled={busy} title={title} onClick={() => input.current?.click()}>
        <PlusIcon /> <span>{busy ? "Adding…" : "Add your own"}</span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={accept}
        aria-label={title}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

/** What can be done with a piece of the writer's own once it is chosen. */
function OwnRow({ id, name, children }: { id: string; name: string; children?: ReactNode }) {
  const studio = useStudio();
  const remove = () => {
    void forgetOwn(id);
    studio.changeProject(
      (project) => {
        const page = resolvePage(project.theme.page);
        return {
          ...setTheme(project, {
            ...project.theme,
            page: {
              ...page,
              headpiece: page.headpiece === id ? "none" : page.headpiece,
              tailpiece: page.tailpiece === id ? "none" : page.tailpiece,
              sceneBreak: page.sceneBreak === id ? DEFAULT_ORNAMENTS.sceneBreak : page.sceneBreak,
              dropFont: page.dropFont === id ? "body" : page.dropFont,
            },
          }),
          own: { ...project.own, pieces: project.own?.pieces?.filter((piece) => piece.id !== id), fonts: project.own?.fonts?.filter((font) => font.id !== id) },
        };
      },
      { label: "removing your own art" },
    );
    studio.notify(`Removed “${name}”. Other books that use it keep their copy.`);
  };
  return (
    <div className="own-row">
      <div className="own-name">
        <strong>{name}</strong>
        <span className="muted small">Added by you</span>
        <button type="button" className="link-button danger-text" onClick={remove}>
          Remove
        </button>
      </div>
      {children}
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
function PagePreview({ letter = "T", short }: { letter?: string; /** One line a scene, so a whole chapter fits. */ short?: boolean }) {
  const studio = useStudio();
  return (
    <aside className="page-preview" aria-label="Preview">
      <span className="preview-label">Preview</span>
      <div className="preview-paper">
        <div className={short ? "chapter-top with-art sample-top" : "chapter-top sample-top"}>
          {short && <div className="chapter-headpiece before" aria-hidden="true" />}
          <div className="chapter-title">
            <h3>
              <span>{studio.project?.chapters[0]?.title || "Chapter One"}</span>
            </h3>
          </div>
          {short && <div className="chapter-headpiece after" aria-hidden="true" />}
        </div>
        <div className="page-sample">
          <p data-initial={letter}>
            {SAMPLE_OPENINGS[letter] ?? SAMPLE_OPENINGS.T}
            {!short && " Mara stood on the bank and watched the water take the last of the light."}
          </p>
          {!short && <p>She had come back because the letter said she should. It was very short, and it was really only one line, written in a hand she knew.</p>}
          <hr />
          <p>Morning came gray. {!short && "The boards of the porch were loud under her feet, and the house smelled of rain."}</p>
          {!short && <p>Somewhere upstairs a door moved on its hinges.</p>}
        </div>
        {short && <div className="chapter-tailpiece page-sample" aria-hidden="true" />}
      </div>
    </aside>
  );
}

/* ---------- Book ---------- */

function TutorialSection({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const { runs } = useTutorial();
  const start = (label: string, how: Start) => (
    <button
      type="button"
      onClick={() => {
        onClose();
        void studio.openTutorial(how);
      }}
    >
      {label}
    </button>
  );
  const go = (part: Part) => {
    const run = runs[part];
    return (
      run && run.status !== "done" && studio.projects.some((item) => item.id === run.book) && (
        <button
          type="button"
          className="primary"
          onClick={() => {
            onClose();
            void studio.resumeTutorial(part);
          }}
        >
          Continue
        </button>
      )
    );
  };
  return (
    <div className="settings-stack">
      <Group title="Create" hint="Plan and write, in a new book that’s yours to keep.">
        <div className="row">
          {go("create")}
          {start(ANSWERS.plan, "plan")}
          {start(ANSWERS.write, "write")}
        </div>
      </Group>
      <Group title="Polish" hint="Edit and publish, with a practice draft or writing you import.">
        <div className="row">
          {go("polish")}
          {start(ANSWERS.practice, "practice")}
          {start(ANSWERS.own, "own")}
        </div>
      </Group>
      {studio.project?.kind !== "screenplay" && (
        <Group title="More to try" hint={studio.project ? "Short lessons, in the book that’s open. Undo takes back what you add." : "Short lessons. From here, most open in the practice draft."}>
          <LessonList onPick={onClose} />
        </Group>
      )}
    </div>
  );
}

function CreditsSection() {
  return (
    <div className="settings-stack">
      {CREDITS.map((group) => (
        <Group key={group.title} title={group.title} hint={group.hint}>
          <ul className="credits">
            {group.items.map((item) => (
              <li key={item.name}>
                <a href={item.href} target="_blank" rel="noreferrer">
                  {item.name}
                </a>{" "}
                by {item.by}
                <span className="muted small block">
                  {item.what}
                  {item.terms && ` ${item.terms}.`}
                </span>
              </li>
            ))}
          </ul>
        </Group>
      ))}
    </div>
  );
}

function BookSection({ onClose, onBackups }: { onClose: () => void; onBackups: () => void }) {
  const studio = useStudio();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="settings-stack">
      <BookCoverGroup onClose={onClose} />
      {studio.project && !studio.project.kind && <LanguageGroup />}
      {studio.project && (
        <Group title="Chapters">
          <Toggle
            checked={autoNumbers(studio.project)}
            onChange={studio.setAutoNumber}
            label="Number chapters automatically"
            hint="Only titles like “Chapter 12”."
          />
        </Group>
      )}
      <Group title={studio.project?.title ?? "This book"} hint={studio.inMemory ? "Not saved to your library yet." : undefined}>
        <div className="row">
          <button type="button" onClick={() => { onClose(); void studio.closeProject(); }}>
            Close this book
          </button>
          {studio.backupId && (
            <button type="button" onClick={onBackups}>
              Backups
            </button>
          )}
        </div>
      </Group>
      {studio.libraryId && (
        <Group title="Delete" hint="Moves it to Deleted.">
          {confirm ? (
            <div className="confirm-row">
              <span>Move “{studio.project?.title}” to Deleted?</span>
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
              Delete this book
            </button>
          )}
        </Group>
      )}
    </div>
  );
}

/* ---------- Small controls ---------- */

/** The open book's cover: a thumbnail, and buttons to add, crop or remove it. */
function BookCoverGroup({ onClose }: { onClose: () => void }) {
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
    <Group title="Cover" hint={`Kindle size, ${KINDLE.width.toLocaleString()} × ${KINDLE.height.toLocaleString()}.`}>
      <div className="book-cover-row">
        <span className={url ? "cover large has-picture" : "cover large cover-empty"} aria-hidden="true">
          {url ? <img src={url} alt="" /> : <span className="muted small">No cover</span>}
          <span className="cover-spine" />
        </span>
        <div className="settings-controls">
          <button type="button" data-tour="add-cover" onClick={() => setEditing(true)}>
            {url ? "Change or crop the cover" : "Add a cover"}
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
          <button
            type="button"
            onClick={() => {
              onClose();
              void studio.openPrint(undefined, "book", "kdp", true);
            }}
          >
            Paperback cover
          </button>
        </div>
      </div>
      {url && (
        <Toggle
          checked={coverInExports(studio.project)}
          onChange={(on) => studio.changeProject((current) => ({ ...current, coverInExports: on ? undefined : false }), { label: "the cover in exports" })}
          label="Include the cover in exports"
          hint="Word, EPUB, Regular PDF and MP3."
        />
      )}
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
    <div className="settings-stack">
      <p className="muted settings-intro">
        Hides everything but the page. <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>M</kbd>, <kbd>Esc</kbd> to leave.
      </p>
      <Group title="Keep on screen">
        {MINIMAL_PARTS.map((part) => (
          <Toggle key={part.id} checked={keep.includes(part.id)} onChange={(on) => setKeep(part.id, on)} label={part.label} />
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
          hint="Hides the title bar and taskbar."
        />
      </Group>
      {studio.project && (
        <button
          type="button"
          className="primary align-start"
          onClick={() => {
            onClose();
            if (studio.view !== "scratchpad") studio.setView("manuscript");
            enterMinimal();
          }}
        >
          Try minimal mode now
        </button>
      )}
    </div>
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
  const studio = useStudio();
  const artVersion = useOwnArt();
  useEffect(() => void loadCollection(), []);
  const groups = useMemo(
    () => [
      { id: "everyday", label: "Everyday", fonts: everyday },
      { id: "own", label: "Your own", fonts: ownFontList(studio.project).map((font) => fontById(font.id)) },
      ...GENRE_FONTS,
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [everyday, studio.project, artVersion],
  );
  const [busy, setBusy] = useState(false);
  const add = async (files: File[]) => {
    setBusy(true);
    try {
      const { id, note } = await addDropCaps(files);
      onChange(id);
      if (note) studio.notify(note);
    } catch (reason) {
      studio.notify(reason instanceof Error ? reason.message : "Couldn’t add those drop caps.");
    }
    setBusy(false);
  };
  const [genre, setGenre] = useState(() => groups.find((group) => group.fonts.some((font) => font.id === value))?.id ?? "everyday");
  const shown = groups.find((group) => group.id === genre) ?? groups[0];
  const current = groups.flatMap((group) => group.fonts).find((font) => font.id === value);
  const missing = (current as FontChoice | undefined)?.missing;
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
          {shown.id === "own" && <AddOwn className="dropfont-tile add" accept=".ttf,.otf,.woff,.woff2,image/*,.svg" busy={busy} onFiles={(files) => void add(files)} title="Add a font file, or pictures of letters" />}
        </div>
        {shown.id === "own" && (
          <span className="muted small">
            Font file, or letter pictures named B.png. Only add art you can publish.
          </span>
        )}
        {current && (
          <span className="muted small">
            Using {current.name}
            {missing &&
              (missing.length > 13
                ? `. This alphabet has only ${listLetters([..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter((item) => !missing.includes(item)).join(""), "and")}, so other letters are set in a plain serif.`
                : `. This alphabet has no ${listLetters(missing)}, so ${missing.length === 1 ? "that letter is" : "those letters are"} set in a plain serif.`)}
          </span>
        )}
        {current && shown.id === "own" && shown.fonts.some((font) => font.id === value) && <OwnRow id={value} name={current.name} />}
      </div>
    </div>
  );
}

function listLetters(letters: string, joiner = "or"): string {
  const all = [...letters];
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(", ")} ${joiner} ${all[all.length - 1]}`;
}

/** The book's text typeface: those that come with the app or this computer, and the writer's own. */
function TextFontPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const studio = useStudio();
  useOwnArt();
  useEffect(() => void loadCollection(), []);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const mine = ownTextFonts();
  const current = mine.find((font) => font.id === value);
  const installed = useMemo(() => new Map(TEXT_FONTS.map((font) => [font.id, isFontInstalled(font.probe)])), []);
  const option = (font: FontChoice) => {
    const here = installed.get(font.id) ?? true;
    return (
      <option key={font.id} value={font.id} disabled={!here && font.id !== value} style={{ fontFamily: font.stack }}>
        {font.name}
        {here ? "" : " (not on this computer)"}
      </option>
    );
  };
  const add = async (files: File[]) => {
    setBusy(true);
    const { id, notes } = await addTextFonts(files);
    if (id) onChange(id);
    for (const note of notes) studio.notify(note);
    setBusy(false);
  };
  const remove = async () => {
    onChange(DEFAULT_PAGE.font);
    studio.changeProject((project) => ({ ...project, own: { ...project.own, faces: project.own?.faces?.filter((face) => textFontId(face.name) !== value) } }), { label: "removing your typeface", coalesce: "page-style" });
    await forgetTextFont(value);
    studio.notify(`Removed “${current!.name}”.`);
  };
  const lacks = current && (["italic", "bold"] as const).filter((style) => !current.faces!.some((face) => face.style === style || (style === "bold" && face.varies)));
  return (
    <>
      <label className="setting-line">
        <span className="setting-label">Font</span>
        <select aria-label="Text typeface" value={value} onChange={(event) => onChange(event.target.value)}>
          {mine.length > 0 && <optgroup label="Your own">{mine.map(option)}</optgroup>}
          <optgroup label="Included">{TEXT_FONTS.filter((font) => font.faces).map(option)}</optgroup>
          <optgroup label="On this computer">{TEXT_FONTS.filter((font) => !font.faces).map(option)}</optgroup>
        </select>
      </label>
      <div className="setting-line">
        <span className="setting-label" />
        <span className="font-own">
          <button type="button" className="link-button" disabled={busy} title="Choose all its styles together" onClick={() => input.current?.click()}>
            {busy ? "Adding…" : "Add a font"}
          </button>
          {current && (
            <button type="button" className="link-button danger-text" onClick={() => void remove()}>
              Remove
            </button>
          )}
          {!!lacks?.length && <span className="muted small">No {lacks.join(" or ")} file</span>}
        </span>
        <input
          ref={input}
          type="file"
          hidden
          multiple
          accept=".ttf,.otf,.woff,.woff2"
          aria-label="Add a font"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length) void add(files);
          }}
        />
      </div>
    </>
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
