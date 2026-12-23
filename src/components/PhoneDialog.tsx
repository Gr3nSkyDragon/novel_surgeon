import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { renderSVG } from "uqr";
import { LINK_PORT, newKey, pairingText, seal, unseal, type Message } from "../model/link";
import { useStudio } from "../state/studio";
import { base64ToBytes, bytesToBase64, isTauri } from "../storage/store";
import { Dialog } from "./Dialog";

let open = false;
const listeners = new Set<() => void>();
const show = (next: boolean) => {
  open = next;
  for (const listener of listeners) listener();
};
/** Tools > Phone. */
export const openPhone = () => show(true);

export function PhoneDialog() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
  return shown ? <Waiting onClose={() => show(false)} /> : null;
}

/** The key stays the same from day to day, so a phone scans it once. */
const KEY = "novel-surgeon.phone-key";
function savedKey(fresh = false): string {
  try {
    const old = localStorage.getItem(KEY);
    if (old && !fresh) return old;
    const key = newKey();
    localStorage.setItem(KEY, key);
    return key;
  } catch {
    return newKey();
  }
}

/** The desktop listens for the phone only while this is open. */
function Waiting({ onClose }: { onClose: () => void }) {
  const studio = useStudio();
  const latest = useRef(studio);
  latest.current = studio;
  const [key, setKey] = useState(savedKey);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [news, setNews] = useState<string[]>([]);
  const app = isTauri();

  useEffect(() => {
    if (!app) return;
    let live = true;
    let stop = () => {};
    void (async () => {
      const [{ invoke }, { listen }] = await Promise.all([import("@tauri-apps/api/core"), import("@tauri-apps/api/event")]);
      let hello = crypto.getRandomValues(new Uint8Array(16));
      const act = async (message: Message, file: Uint8Array<ArrayBuffer>): Promise<{ reply: Message; file?: Uint8Array }> => {
        if (message.type === "fetch") {
          const book = await latest.current.bookForPhone();
          if (!book) return { reply: { type: "done", ok: false, said: "Open a book on the desktop first." } };
          setNews((list) => [`Sent “${book.name}” to the phone.`, ...list]);
          return { reply: { type: "book", name: book.name }, file: book.bytes };
        }
        if (message.type !== "send") return { reply: { type: "done", ok: false, said: "The desktop didn't understand that. Update both apps." } };
        const came = new File([file], message.name);
        if (!/\.novelsurgeon$/i.test(message.name)) {
          await latest.current.importFiles([came]);
          setNews((list) => ["A chapter came in.", ...list]);
          return { reply: { type: "done", ok: true, said: "The desktop has it." } };
        }
        const { ok, said } = await latest.current.importFromPhone(came);
        setNews((list) => [said, ...list]);
        return { reply: { type: "done", ok, said } };
      };
      const off = await listen<string>("phone-message", async ({ payload }) => {
        const [mine, next] = [hello, crypto.getRandomValues(new Uint8Array(16))];
        hello = next;
        let data = new Uint8Array();
        try {
          const { message, file } = await unseal(key, "phone", mine, base64ToBytes(payload));
          const { reply, file: back } = await act(message, file);
          data = await seal(key, "desk", mine, reply, back);
        } catch {
          // Not from a phone that has this code: it gets nothing back.
          if (live) setNews((list) => ["Something tried to connect without this code. If it was your phone, scan the code again.", ...list]);
        }
        await invoke("phone_answer", { data: bytesToBase64(data), hello: bytesToBase64(next) });
      });
      stop = () => {
        off();
        void invoke("phone_stop");
      };
      if (!live) return stop();
      try {
        const at = await invoke<{ port: number; hosts: string[] }>("phone_listen", { port: LINK_PORT, hello: bytesToBase64(hello) });
        if (live) setCode(pairingText({ key, ...at }));
      } catch (reason) {
        if (live) setProblem(String(reason));
      }
    })();
    return () => {
      live = false;
      stop();
    };
  }, [app, key]);

  return (
    <Dialog title="Phone" className="phone-dialog" onClose={onClose}>
      {!app ? (
        <p>This works in the installed Novel Surgeon app. Here, share files from the phone and choose Import Files.</p>
      ) : problem ? (
        <p className="danger-text">{problem}</p>
      ) : (
        <>
          <p>In the phone app, tap Send, then Pair with desktop, and scan this code. You only need to scan it once. After that, open this window and tap Send now on the phone.</p>
          {code && <div className="phone-code" role="img" aria-label="Pairing code for the phone app" data-code={code} dangerouslySetInnerHTML={{ __html: renderSVG(code, { border: 2 }) }} />}
          <p className="muted small">Keep this window open while you send. Both need the same Wi-Fi. If your computer asks whether to allow Novel Surgeon on private networks, say yes.</p>
          <ul className="phone-news" aria-live="polite">
            {news.length ? news.map((item, index) => <li key={news.length - index}>{item}</li>) : <li className="muted">Waiting for the phone…</li>}
          </ul>
          <button type="button" className="ghost" onClick={() => (setCode(""), setKey(savedKey(true)))} title="Phones that scanned the old code will have to scan this one">
            Make a new code
          </button>
        </>
      )}
    </Dialog>
  );
}
