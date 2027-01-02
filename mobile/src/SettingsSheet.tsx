import { t } from "../../src/i18n";
import { INTERFACE_LANGUAGES, chooseInterfaceLanguage, interfaceLanguage } from "../../src/language";
import { ACCENT_PRESETS, DESK_THEMES, customTheme, deskTheme } from "../../src/model/deskThemes";
import { Sheet } from "./App";
import { FONTS, PAGES } from "./look";
import { TabsSetting } from "./TabsSetting";
import { setSettings, useSettings, type Settings } from "./settings";
import { removeModel, usePageReader } from "./transcribe/reader";

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const now = useSettings();
  const themes = [{ ...(now.desk.custom ? customTheme(now.desk.custom) : deskTheme(now.desk.theme)), id: "desk", name: t("Match Desktop") }, ...DESK_THEMES];
  const accents = [{ name: t("Match Desktop"), hex: "desk" }, ...ACCENT_PRESETS];
  return (
    <Sheet title={t("Settings")} onClose={onClose}>
      <Switch label={t("Minimal Mode")} hint={t("In Write, only the page while you type")} on={now.minimal} onSet={(minimal) => setSettings({ minimal })} />
      <Switch label={t("Typewriter Scrolling")} hint={t("Keeps your line in the middle of the page")} on={now.typewriter} onSet={(typewriter) => setSettings({ typewriter })} />
      <Switch label={t("Dictation Bar in Write")} on={now.dictation} onSet={(dictation) => setSettings({ dictation })} />
      <Switch label={t("Show Words as You Speak")} hint={t("When off, words appear when you pause")} on={now.liveWords} onSet={(liveWords) => setSettings({ liveWords })} />
      <Switch label={t("Enter, Enter, Enter in Write")} hint={t("Paragraph, scene break, new chapter")} on={now.enters} onSet={(enters) => setSettings({ enters })} />
      <Switch label={t("Add Row in Outline")} hint={t("Pick the level of each new point")} on={now.addRow} onSet={(addRow) => setSettings({ addRow })} />
      {INTERFACE_LANGUAGES.length > 1 && (
        <label className="setting">
          {t("App Language")}
          <select value={interfaceLanguage()} onChange={(event) => (chooseInterfaceLanguage(event.target.value), location.reload())}>
            {INTERFACE_LANGUAGES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
      )}
      <PageReader />
      <TabsSetting />
      <div className="themes pages-of" role="group" aria-label={t("Page Color")}>
        <h3>{t("Page Color")}</h3>
        {(Object.keys(PAGES) as Settings["page"][]).map((page) => (
          <button key={page} type="button" aria-pressed={now.page === page} style={{ background: PAGES[page].page, color: PAGES[page].ink, borderColor: PAGES[page].faint }} onClick={() => setSettings({ page })}>
            {page[0].toUpperCase() + page.slice(1)}
          </button>
        ))}
      </div>
      <FontPick id="app-font" label={t("App Font")} value={now.appFont} onPick={(appFont) => setSettings({ appFont })} />
      <FontPick id="text-font" label={t("Writing Font")} value={now.textFont} onPick={(textFont) => setSettings({ textFont })} />
      <div className="themes" role="group" aria-label={t("Theme")}>
        <h3>{t("Theme")}</h3>
        {themes.map(({ id, name, colors }) => (
          <button key={id} type="button" aria-pressed={now.theme === id} style={{ background: colors.panel, color: colors.text, borderColor: colors.lineStrong }} onClick={() => setSettings({ theme: id })}>
            {name}
          </button>
        ))}
      </div>
      <div className="accents" role="group" aria-label={t("Accent Color")}>
        <h3>{t("Accent Color")}</h3>
        {accents.map(({ name, hex }) => (
          <button key={hex} type="button" aria-label={name} aria-pressed={now.accent === hex} onClick={() => setSettings({ accent: hex })}>
            <i style={{ background: hex === "desk" ? now.desk.accent : hex }} />
            {hex === "desk" && name}
          </button>
        ))}
      </div>
      <a className="setting" href="https://novelsurgeon.com/privacy" target="_blank" rel="noreferrer">{t("Privacy Policy")}</a>
    </Sheet>
  );
}

/** The model for handwritten pages takes a lot of room, so it can go. */
function PageReader() {
  const { ready } = usePageReader();
  if (!ready) return null;
  return (
    <div className="setting">
      <span>{t("Missive reader, 1.4 GB")}</span>
      <button type="button" onClick={() => void removeModel()}>{t("Delete")}</button>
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
