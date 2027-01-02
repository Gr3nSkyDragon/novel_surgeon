import { loadLanguage } from "../../src/language";
import "./fonts.css";
import "./styles.css";

// Names are read as the rest loads, so the language has to be there first.
void loadLanguage().then(() => import("./start"));
