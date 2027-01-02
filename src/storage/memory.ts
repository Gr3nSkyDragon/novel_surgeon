import { t } from "../i18n";
import type { ProjectStore } from "./store";

export function memoryStore(label = t("Sample (not saved)")): ProjectStore {
  const files = new Map<string, string | Uint8Array>();
  return {
    kind: "memory",
    label,
    async readText(path) {
      const value = files.get(path);
      return typeof value === "string" ? value : null;
    },
    async writeText(path, contents) {
      files.set(path, contents);
    },
    async readBytes(path) {
      const value = files.get(path);
      return value instanceof Uint8Array ? value : null;
    },
    async writeBytes(path, contents) {
      files.set(path, contents);
    },
    async remove(path) {
      files.delete(path);
    },
    async rename(from, to) {
      const value = files.get(from);
      if (value === undefined) return;
      files.set(to, value);
      files.delete(from);
    },
    async list(dir) {
      const prefix = dir.endsWith("/") ? dir : `${dir}/`;
      return [...files.keys()]
        .filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
        .map((path) => path.slice(prefix.length));
    },
  };
}
