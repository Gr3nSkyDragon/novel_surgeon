import { t } from "../i18n";
import { INTERFACE_LANGUAGES, chooseInterfaceLanguage, interfaceLanguage } from "../language";
import { keepSettings } from "../state/keptSettings";
import { useStudio } from "../state/studio";
import { Group } from "./controls";

/** Settings > Desk: the language the app itself is in. Shown once there is more than one. */
export function InterfaceLanguage() {
  const studio = useStudio();
  if (INTERFACE_LANGUAGES.length < 2) return null;
  const change = async (id: string) => {
    if (studio.project) await studio.closeProject();
    chooseInterfaceLanguage(id);
    // Without this, the copy kept with the books would put the old language back.
    keepSettings();
    window.location.reload();
  };
  return (
    <Group title={t("Language")} hint={studio.project ? t("Closes this book to start again in that language.") : undefined}>
      <label className="setting-line">
        <span className="setting-label">{t("App language")}</span>
        <select value={interfaceLanguage()} onChange={(event) => void change(event.target.value)}>
          {INTERFACE_LANGUAGES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
    </Group>
  );
}
