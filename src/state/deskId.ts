import { createId } from "../model/ids";

/** Tells this desktop from the writer's others, so a phone that visits both knows what each has seen (see model/phone). */
const KEY = "novel-surgeon.desk-id";
let id = "";
export function deskId(): string {
  if (id) return id;
  try {
    id = localStorage.getItem(KEY) ?? "";
    if (!id) localStorage.setItem(KEY, (id = createId("desk")));
  } catch {
    id ||= createId("desk");
  }
  return id;
}
