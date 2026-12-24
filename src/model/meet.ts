import { fromText, seal, toText, unseal } from "./link";

/**
 * How a phone and a desktop that have never met come to share a key, without a
 * code to scan. They swap one-time public keys, and both screens show a number
 * made from them. Someone in the middle would have to use keys of their own, and
 * the numbers would differ. The phone first sends only a hash of its key (its
 * promise), so nobody can try keys until the numbers happen to agree.
 */
const MARK = "NSMEET1";
type Ask = { ask: "who" } | { ask: "meet"; promise: string } | { ask: "key"; phone: string; nonce: string };
type Reply = { name: string } | { desk: string };

const encode = (value: Ask | Reply) => new TextEncoder().encode(MARK + JSON.stringify(value));
function decode<T>(bytes: Uint8Array): T | null {
  try {
    const text = new TextDecoder().decode(bytes);
    return text.startsWith(MARK) ? (JSON.parse(text.slice(MARK.length)) as T) : null;
  } catch {
    return null;
  }
}
/** Whether this is a phone introducing itself, not a locked message. */
export const isMeeting = (bytes: Uint8Array): boolean => new TextDecoder().decode(bytes.slice(0, MARK.length)) === MARK;

const hash = async (use: string, ...parts: Uint8Array[]) => new Uint8Array(await crypto.subtle.digest("SHA-256", new Uint8Array([...new TextEncoder().encode(`${MARK} ${use} `), ...parts.flatMap((part) => [...part])])));
const newKeys = async () => {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
  return { own: pair.privateKey, open: new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)) };
};

/** The number both screens show, and the key that locks the answer. */
async function agree(own: CryptoKey, other: Uint8Array<ArrayBuffer>, phone: Uint8Array, desk: Uint8Array, nonce: Uint8Array): Promise<{ number: string; key: string }> {
  const theirs = await crypto.subtle.importKey("raw", other, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: theirs }, own, 256));
  const digits = String(new DataView((await hash("number", phone, desk, nonce)).buffer).getUint32(0) % 1_000_000).padStart(6, "0");
  return { number: `${digits.slice(0, 3)} ${digits.slice(3)}`, key: toText(await hash("key", shared, phone, desk, nonce)) };
}

/** The desktop's side. `approve` shows the number and waits for the person; `code` is what a phone would have scanned. */
export function createMeeting({ name, approve, code }: { name: string; approve: (number: string) => Promise<boolean>; code: () => string }) {
  let met: { promise: string; own: CryptoKey; open: Uint8Array } | null = null;
  return async (bytes: Uint8Array, hello: Uint8Array): Promise<Uint8Array> => {
    const asked = decode<Ask>(bytes);
    if (asked?.ask === "who") return encode({ name });
    if (asked?.ask === "meet") {
      met = { promise: asked.promise, ...(await newKeys()) };
      return encode({ desk: toText(met.open) });
    }
    if (asked?.ask !== "key" || !met) return new Uint8Array();
    // Each promise is good for one try.
    const { promise, own, open } = met;
    met = null;
    const [phone, nonce] = [fromText(asked.phone), fromText(asked.nonce)];
    if (toText(await hash("promise", phone, nonce)) !== promise) return new Uint8Array();
    const { number, key } = await agree(own, phone, phone, open, nonce);
    return (await approve(number)) ? seal(key, "desk", hello, { type: "paired", code: code() }) : new Uint8Array();
  };
}

/** One question to the desktop, and its answer with the greeting it was tied to. */
export type Exchange = (message: Uint8Array) => Promise<{ hello: Uint8Array; data: Uint8Array }>;

/** The desktop's name, or null when it is too old to be met this way. */
export async function askName(exchange: Exchange): Promise<string | null> {
  const name = decode<{ name?: unknown }>((await exchange(encode({ ask: "who" }))).data)?.name;
  return typeof name === "string" ? name.trim().slice(0, 60) || "Desktop" : null;
}

/** The phone's side. Gives the desktop's code, or null when the person there said no. */
export async function meet(exchange: Exchange, onNumber: (number: string) => void): Promise<string | null> {
  const { own, open } = await newKeys();
  const nonce = crypto.getRandomValues(new Uint8Array(16));
  const reply = decode<{ desk?: string }>((await exchange(encode({ ask: "meet", promise: toText(await hash("promise", open, nonce)) }))).data);
  if (!reply?.desk) return null;
  const desk = fromText(reply.desk);
  const { number, key } = await agree(own, desk, open, desk, nonce);
  onNumber(number);
  const { hello, data } = await exchange(encode({ ask: "key", phone: toText(open), nonce: toText(nonce) }));
  if (!data.length) return null;
  const { message } = await unseal(key, "desk", hello, data);
  return message.type === "paired" ? message.code : null;
}
