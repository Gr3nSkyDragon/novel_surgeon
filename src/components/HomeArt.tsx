import { t } from "../i18n";
import { useRef, useState, type CSSProperties } from "react";
import { setAppearance, useAppearance } from "../state/appearance";
import { addHomeArt, forgetHomeArt, HOME_ART, NO_ART, OWN_ART, useOwnHomeArt } from "../state/homeArt";
import { Group, Slider } from "./controls";

/** The picture behind the projects page. */
export function HomeBackdrop() {
  const { homeArt, homeArtStrength } = useAppearance();
  const own = useOwnHomeArt();
  const art = homeArt === OWN_ART ? own && { url: own, kind: "own" } : HOME_ART.find((item) => item.id === homeArt);
  if (!art) return null;
  return <div className={`home-art ${art.kind}`} aria-hidden="true" style={{ backgroundImage: `url("${art.url}")`, "--strength": homeArtStrength } as CSSProperties} />;
}

/** Settings > Desk: which picture, or none. */
export function HomeArtGroup() {
  const { homeArt, homeArtStrength } = useAppearance();
  const own = useOwnHomeArt();
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState("");
  const pick = (id: string) => setAppearance({ homeArt: id });
  const choice = (id: string, name: string, url?: string) => (
    <button key={id} type="button" role="radio" aria-checked={homeArt === id} className={homeArt === id ? "art-choice on" : "art-choice"} onClick={() => pick(id)}>
      <span aria-hidden="true">{url && <img src={url} alt="" />}</span>
      {name}
    </button>
  );
  return (
    <Group title={t("Projects page background")}>
      <div className="art-choices" role="radiogroup" aria-label={t("Projects page background")}>
        {choice(NO_ART, "None")}
        {HOME_ART.map((art) => choice(art.id, art.name, art.url))}
        {own && choice(OWN_ART, "Yours", own)}
      </div>
      {homeArt !== NO_ART && (
        <Slider label={t("Strength")} value={homeArtStrength} min={5} max={100} step={5} format={(value) => `${value}%`} onChange={(value) => setAppearance({ homeArtStrength: value })} />
      )}
      <div className="row">
        <button type="button" className="small" onClick={() => file.current?.click()}>
          {own ? t("Change your picture") : t("Use your own picture")}
        </button>
        {own && (
          <button
            type="button"
            className="ghost small"
            onClick={() => {
              if (homeArt === OWN_ART) pick(NO_ART);
              void forgetHomeArt();
            }}
          >
            {t("Remove your picture")}
          </button>
        )}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label={t("Your own background picture")}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            event.target.value = "";
            if (!chosen) return;
            setProblem("");
            addHomeArt(chosen).then(() => pick(OWN_ART), () => setProblem(t("“{name}” isn’t a picture this can open.", { name: chosen.name })));
          }}
        />
        {problem && <span className="muted small" role="status">{problem}</span>}
      </div>
    </Group>
  );
}
