import "./styles.css";
import { restoreSettings } from "./state/keptSettings";

/**
 * Settings an update emptied from the window come back from the books folder
 * first: everything after reads them as it loads.
 */
async function start(): Promise<void> {
  await restoreSettings();
  const [{ StrictMode, createElement }, { createRoot }, { App }, { applyAppearance }, { registerBundledFonts }] = await Promise.all([
    import("react"),
    import("react-dom/client"),
    import("./App"),
    import("./state/appearance"),
    import("./model/pageStyle"),
  ]);
  applyAppearance();
  registerBundledFonts(import.meta.env.BASE_URL);
  createRoot(document.getElementById("root")!).render(createElement(StrictMode, null, createElement(App)));
}

void start();
