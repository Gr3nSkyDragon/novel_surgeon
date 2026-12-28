import { registerPlugin } from "@capacitor/core";
import { LINK_PORT, pairingText, readPairing, seal, unseal, type Message, type Pairing, type SyncAsk } from "../../src/model/link";
import { askName, meet } from "../../src/model/meet";
import { setSettings } from "./settings";
import { base64ToBytes, bytesToBase64 } from "../../src/storage/store";

/** The desktop this phone is paired with, and talking to it. */
const Desktop = registerPlugin<{ reach(options: { hosts: string[]; port: number }): Promise<{ hello: string }>; exchange(options: { data: string }): Promise<{ data: string }>; find(options: { port: number }): Promise<{ hosts: string[] }>; hangUp(): Promise<void> }>("Desktop");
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

/** Why the desktop could not be reached, as far as the phone can tell. */
export function unreached(code?: string): string {
  if (code === "DENIED") return "Apprentice needs permission to reach your desktop. Allow Nearby devices for it in the phone's settings, then try again.";
  if (code === "CLOSED") return "Found the computer, but it isn't waiting. Click the phone button at the top there, then try again.";
  return "The desktop didn't answer. Click the phone button at the top there, on the same home network. If it is open, allow Novel Surgeon through the computer's firewall, or tap Forget this desktop and pair again.";
}

type Came = { message: Message; file: Uint8Array<ArrayBuffer> };
class Unreached extends Error {
  constructor(readonly why?: string) {
    super(unreached(why));
  }
}

/** One question to whichever of these addresses answers. */
async function exchange(hosts: string[], port: number, message: (hello: Uint8Array) => Promise<Uint8Array> | Uint8Array) {
  const { hello } = await Desktop.reach({ hosts, port }).catch((reason: { code?: string }) => {
    throw new Unreached(reason.code);
  });
  const greeting = base64ToBytes(hello);
  const { data } = await Desktop.exchange({ data: bytesToBase64(await message(greeting)) }).catch(() => {
    throw new Error("The desktop stopped answering. Try again.");
  });
  return { hello: greeting, data: base64ToBytes(data) };
}

const look = async (port: number): Promise<string[]> => (await Desktop.find({ port }).catch((reason: { code?: string }) => {
  throw new Unreached(reason.code);
})).hosts;

/** Desktops on this network with Apprentice open. One without a name is too old to pair with by number. */
export async function findDesks(): Promise<{ host: string; name: string | null }[]> {
  const found: { host: string; name: string | null }[] = [];
  for (const host of (await look(LINK_PORT)).slice(0, 8)) {
    try {
      const name = await askName((bytes) => exchange([host], LINK_PORT, () => bytes));
      // A computer with both a cable and Wi-Fi answers twice.
      if (!found.some((desk) => desk.name === name)) found.push({ host, name });
    } catch {
      // Something else that uses this port.
    }
  }
  return found;
}

/** Asks that desktop to pair. Gives its code once the person there allows it. */
export const meetDesk = (host: string, onNumber: (number: string) => void) => meet((bytes) => exchange([host], LINK_PORT, () => bytes), onNumber);
export const hangUp = () => void Desktop.hangUp().catch(() => {});

/** When the network was last gone through for a desktop that has moved. A sync does that only now and then. */
let searched = 0;

async function talk(message: Message, file?: Uint8Array): Promise<Came> {
  const desk = pairedDesk();
  if (!desk) throw new Error("Pair with the desktop first.");
  const ask = async (hosts: string[]): Promise<Came> => {
    const { hello, data } = await exchange(hosts, desk.port, (greeting) => seal(desk.key, "phone", greeting, message, file));
    return unseal(desk.key, "desk", hello, data).catch(() => {
      throw new Error("The desktop no longer knows this phone. Tap Forget this desktop and pair again.");
    });
  };
  const came = await ask(desk.hosts).catch(async (reason) => {
    if (!(reason instanceof Unreached) || reason.why === "DENIED") throw reason;
    if (message.type === "sync" && Date.now() - searched < 5 * 60_000) throw reason;
    searched = Date.now();
    // Home networks hand out new addresses now and then, so look for it. Any other desktop can't read this.
    for (const host of (await look(desk.port).catch(() => [])).filter((host) => !desk.hosts.includes(host))) {
      try {
        const found = await ask([host]);
        pairWith(pairingText({ ...desk, hosts: [host, ...desk.hosts].slice(0, 6) }));
        return found;
      } catch {
        // Not that one.
      }
    }
    throw reason;
  });
  if ((came.message.type === "done" || came.message.type === "book" || came.message.type === "synced") && came.message.desk) setSettings({ desk: came.message.desk });
  return came;
}

/** Sends what changed here and hears what changed there (see sync). */
export const syncWithDesk = (ask: SyncAsk, file?: Uint8Array): Promise<Came> => talk(ask, file);

/** What the desktop says came of it. */
export async function sendToDesk(name: string, file: Uint8Array): Promise<string> {
  const { message } = await talk({ type: "send", name }, file);
  if (message.type !== "done") throw new Error("Update both apps, then try again.");
  if (!message.ok) throw new Error(message.said);
  return `Sent. ${message.said}`;
}

/** A missive, for Scribe, and the stack it goes in. One sent again takes the place of the first. */
export async function sendPage({ id, at, jpeg }: { id: string; at: number; jpeg: Blob }, stack: string): Promise<void> {
  const { message } = await talk({ type: "page", id, at, stack }, new Uint8Array(await jpeg.arrayBuffer()));
  if (message.type !== "done") throw new Error("Update both apps, then try again.");
  if (!message.ok) throw new Error(message.said);
}

/** The book that is open on the desktop. */
export async function bookFromDesk(): Promise<File> {
  const { message, file } = await talk({ type: "fetch" });
  if (message.type === "done") throw new Error(message.said);
  if (message.type !== "book") throw new Error("Update both apps, then try again.");
  return new File([file], `${message.name}.novelsurgeon`);
}
