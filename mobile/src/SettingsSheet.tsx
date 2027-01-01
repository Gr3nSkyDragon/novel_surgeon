import { ACCENT_PRESETS, DESK_THEMES, customTheme, deskTheme } from "../../src/model/deskThemes";
import { Sheet } from "./App";
import { FONTS, PAGES } from "./look";
import { TabsSetting } from "./TabsSetting";
import { setSettings, useSettings, type Settings } from "./settings";
import { removeModel, usePageReader } from "./transcribe/reader";

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const now = useSettings();
  const themes = [{ ...(now.desk.custom ? customTheme(now.desk.custom) : deskTheme(now.desk.theme)), id: "desk", name: "Match desktop" }, ...DESK_THEMES];
  const accents = [{ name: "Match desktop", hex: "desk" }, ...ACCENT_PRESETS];
  return (
    <Sheet title="Settings" onClose={onClose}>
      <Switch label="Minimal mode" hint="In Write, only the page while you type" on={now.minimal} onSet={(minimal) => setSettings({ minimal })} />
      <Switch label="Typewriter scrolling" hint="Keeps your line in the middle of the page" on={now.typewriter} onSet={(typewriter) => setSettings({ typewriter })} />
      <Switch label="Dictation bar in Write" on={now.dictation} onSet={(dictation) => setSettings({ dictation })} />
      <Switch label="Show words as you speak" hint="When off, words appear when you pause" on={now.liveWords} onSet={(liveWords) => setSettings({ liveWords })} />
      <Switch label="Enter, Enter, Enter in Write" hint="Paragraph, scene break, new chapter" on={now.enters} onSet={(enters) => setSettings({ enters })} />
      <Switch label="Add row in Outline" hint="Pick the level of each new point" on={now.addRow} onSet={(addRow) => setSettings({ addRow })} />
      <PageReader />
      <TabsSetting />
      <div className="themes pages-of" role="group" aria-label="Page color">
        <h3>Page color</h3>
        {(Object.keys(PAGES) as Settings["page"][]).map((page) => (
          <button key={page} type="button" aria-pressed={now.page === page} style={{ background: PAGES[page].page, color: PAGES[page].ink, borderColor: PAGES[page].faint }} onClick={() => setSettings({ page })}>
            {page[0].toUpperCase() + page.slice(1)}
          </button>
        ))}
      </div>
      <FontPick id="app-font" label="App font" value={now.appFont} onPick={(appFont) => setSettings({ appFont })} />
      <FontPick id="text-font" label="Writing font" value={now.textFont} onPick={(textFont) => setSettings({ textFont })} />
      <div className="themes" role="group" aria-label="Theme">
        <h3>Theme</h3>
        {themes.map(({ id, name, colors }) => (
          <button key={id} type="button" aria-pressed={now.theme === id} style={{ background: colors.panel, color: colors.text, borderColor: colors.lineStrong }} onClick={() => setSettings({ theme: id })}>
            {name}
          </button>
        ))}
      </div>
      <div className="accents" role="group" aria-label="Accent color">
        <h3>Accent color</h3>
        {accents.map(({ name, hex }) => (
          <button key={hex} type="button" aria-label={name} aria-pressed={now.accent === hex} onClick={() => setSettings({ accent: hex })}>
            <i style={{ background: hex === "desk" ? now.desk.accent : hex }} />
            {hex === "desk" && name}
          </button>
        ))}
      </div>
      <a className="setting" href="https://novelsurgeon.com/privacy" target="_blank" rel="noreferrer">Privacy policy</a>
    </Sheet>
  );
}

/** The model for handwritten pages takes a lot of room, so it can go. */
function PageReader() {
  const { ready } = usePageReader();
  if (!ready) return null;
  return (
    <div className="setting">
      <span>Missive reader, 1.4 GB</span>
      <button type="button" onClick={() => void removeModel()}>Delete</button>
    </div>
  );
}

function FontPick({ id, label, value, onPick }: { id: string; label: string; value: string; onPick: (id: string) => void }) {
  return (
    <label className="setting" htmlFor={id}>
      <span>{label}</span>
      <select id={id} value={value} onChange={(event) => onPick(event.target.value)}>
        {FONTS.map((font) => (
          <option key={font.id} value={font.id}>{font.name}</option>
        ))}
      </select>
    </label>
  );
}

function Switch({ label, hint, on, onSet }: { label: string; hint?: string; on: boolean; onSet: (on: boolean) => void }) {
  return (
    <label className="switch">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" role="switch" checked={on} onChange={(event) => onSet(event.target.checked)} />
    </label>
  );
}
