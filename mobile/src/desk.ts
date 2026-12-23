import { registerPlugin } from "@capacitor/core";
import { readPairing, seal, unseal, type Message, type Pairing } from "../../src/model/link";
import { setSettings } from "./settings";
import { base64ToBytes, bytesToBase64 } from "../../src/storage/store";

/** The desktop this phone is paired with, and talking to it. */
const Desktop = registerPlugin<{ reach(options: { hosts: string[]; port: number }): Promise<{ hello: string }>; exchange(options: { data: string }): Promise<{ data: string }> }>("Desktop");
const KEY = "novel-surgeon-mobile.desk";

export function pairedDesk(): Pairing | null {
  try {
    return readPairing(localStorage.getItem(KEY) ?? "");
  } catch {
    return null;
  }
}

/** False when that is not the desktop's code. */
export function pairWith(code: string): boolean {
  if (!readPairing(code)) return false;
  try {
    localStorage.setItem(KEY, code);
  } catch {
    return false;
  }
  return true;
}

export const unpair = () => localStorage.removeItem(KEY);

async function talk(message: Message, file?: Uint8Array): Promise<{ message: Message; file: Uint8Array<ArrayBuffer> }> {
  const desk = pairedDesk();
  if (!desk) throw new Error("Scan the desktop's code first.");
  const { hello } = await Desktop.reach({ hosts: desk.hosts, port: desk.port }).catch(() => {
    throw new Error("Can't find the desktop. Open Tools > Apprentice there, on the same Wi-Fi. If that fails, forget this desktop and scan again.");
  });
  const greeting = base64ToBytes(hello);
  const { data } = await Desktop.exchange({ data: bytesToBase64(await seal(desk.key, "phone", greeting, message, file)) }).catch(() => {
    throw new Error("The desktop stopped answering. Try again.");
  });
  const came = await unseal(desk.key, "desk", greeting, base64ToBytes(data)).catch(() => {
    throw new Error("The desktop has a new code. Tap Forget this desktop and scan again.");
  });
  if ((came.message.type === "done" || came.message.type === "book") && came.message.desk) setSettings({ desk: came.message.desk });
  return came;
}

/** What the desktop says came of it. */
export async function sendToDesk(name: string, file: Uint8Array): Promise<string> {
  const { message } = await talk({ type: "send", name }, file);
  if (message.type !== "done") throw new Error("Update both apps, then try again.");
  if (!message.ok) throw new Error(message.said);
  return `Sent. ${message.said}`;
}

/** The book that is open on the desktop. */
export async function bookFromDesk(): Promise<File> {
  const { message, file } = await talk({ type: "fetch" });
  if (message.type === "done") throw new Error(message.said);
  if (message.type !== "book") throw new Error("Update both apps, then try again.");
  return new File([file], `${message.name}.novelsurgeon`);
}
