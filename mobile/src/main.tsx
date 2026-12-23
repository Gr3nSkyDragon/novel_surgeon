import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyLook } from "./look";
import { currentSettings, watchSettings } from "./settings";
import "./fonts.css";
import "./styles.css";

applyLook(currentSettings());
watchSettings(() => applyLook(currentSettings()));
createRoot(document.getElementById("root")!).render(<App />);
