import { Capacitor } from "@capacitor/core";
import { createRoot } from "react-dom/client";
import { boxArtCss, onOwnBoxes, ownBoxCss } from "../../src/model/boxArt";
import { App } from "./App";
import { Mishap } from "./Mishap";
import { openDesk } from "./desk";
import { applyLook } from "./look";
import { currentSettings, watchSettings } from "./settings";
import "./fonts.css";
import "./styles.css";

const drawn = document.createElement("style");
const look = { line: ".strip p", inside: ".prose ", page: "var(--page, var(--paper))", edge: 0 };
const draw = () => (drawn.textContent = `${boxArtCss(look)}\n${ownBoxCss(look)}`);
onOwnBoxes(draw);
draw();
document.head.append(drawn);
applyLook(currentSettings());
watchSettings(() => applyLook(currentSettings()));
// An iPhone's keyboard covers the page instead of shrinking it, and zooms in on small text. Android does neither.
const seen = window.visualViewport;
if (Capacitor.getPlatform() === "ios" && seen) {
  document.querySelector("meta[name=viewport]")?.setAttribute("content", "width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover");
  const fit = () => {
    document.getElementById("root")!.style.height = `${seen.height}px`;
    window.scrollTo(0, 0);
  };
  seen.addEventListener("resize", fit);
  seen.addEventListener("scroll", fit);
}

void openDesk();
createRoot(document.getElementById("root")!).render(<Mishap><App /></Mishap>);
