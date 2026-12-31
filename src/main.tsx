import "./styles.css";
import { restoreSettings } from "./state/keptSettings";

/**
 * Settings an update emptied from the window come back from the books folder
 * first: everything after reads them as it loads.
 */
async function start(): Promise<void> {
  await restoreSettings();
  const [{ StrictMode, createElement }, { createRoot }, { App }, { applyAppearance }, { registerBundledFonts }, { boxArtCss, onOwnBoxes, ownBoxCss }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./App"),
    import("./state/appearance"),
    import("./model/pageStyle"),
    import("./model/boxArt"),
  ]);
  applyAppearance();
  const drawn = document.createElement("style");
  const on = ":root :is(.writing-surface, .prose-preview, .split-text)";
  const look = { line: `${on} p`, inside: `${on} `, page: "var(--page-here, var(--paper))", edge: 1.2 };
  const usual = boxArtCss(look);
  const draw = () => (drawn.textContent = `${usual}\n${ownBoxCss(look)}`);
  onOwnBoxes(draw);
  draw();
  document.head.append(drawn);
  registerBundledFonts(import.meta.env.BASE_URL);
  createRoot(document.getElementById("root")!).render(createElement(StrictMode, null, createElement(App)));
}

// The keys that set a line left, center or right are a browser's own for its address bar and for reloading, which would lose the writer's place.
window.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && !event.altKey && /^[ler]$/i.test(event.key)) event.preventDefault();
});

void start();
