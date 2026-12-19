import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./styles.css";
import { applyAppearance } from "./state/appearance";
import { registerBundledFonts } from "./model/pageStyle";

applyAppearance();

registerBundledFonts(import.meta.env.BASE_URL);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
