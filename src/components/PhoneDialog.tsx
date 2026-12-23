import { CUSTOM_DESK, customTheme } from "../model/deskThemes";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { renderSVG } from "uqr";
import { LINK_PORT, newKey, pairingText, seal, unseal, type Message } from "../model/link";
import { currentAppearance } from "../state/appearance";
import { phoneLink } from "../state/phoneLink";
import { useStudio } from "../state/studio";
import { Dialog } from "./Dialog";

let open = false;
const listeners = new Set<() => void>();
const show = (next: boolean) => {
  open = next;
  for (const listener of listeners) listener();
};
/** Tools > Apprentice: the line to Novel Surgeon Apprentice, the phone app. */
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
  const link = phoneLink();

  useEffect(() => {
    if (!link) return;
    let live = true;
    let hello = crypto.getRandomValues(new Uint8Array(16));
    const tell = (said: string) => live && setNews((list) => [said, ...list]);
    const act = async (message: Message, file: Uint8Array<ArrayBuffer>): Promise<{ reply: Message; file?: Uint8Array }> => {
      if (message.type === "fetch") {
        const book = await latest.current.bookForPhone();
        if (!book) return { reply: { type: "done", ok: false, said: "Open a book on the desktop first." } };
        tell(`Sent “${book.name}” to the phone.`);
        return { reply: { type: "book", name: book.name }, file: book.bytes };
      }
      if (message.type !== "send") return { reply: { type: "done", ok: false, said: "The desktop didn't understand that. Update both apps." } };
      const came = new File([file], message.name);
      if (!/\.novelsurgeon$/i.test(message.name)) {
        await latest.current.importFiles([came]);
        tell("A chapter came in.");
        return { reply: { type: "done", ok: true, said: "The desktop has it." } };
      }
      const { ok, said } = await latest.current.importFromPhone(came);
      tell(said);
      return { reply: { type: "done", ok, said } };
    };
    const answer = async (sealed: Uint8Array, mine: Uint8Array): Promise<Uint8Array> => {
      let came;
      try {
        came = await unseal(key, "phone", mine, sealed);
      } catch {
        // Not from a phone that has this code: it gets nothing back.
        tell("Something tried to connect without this code. If it was your phone, scan the code again.");
        return new Uint8Array();
      }
      const { reply, file } = await act(came.message, came.file).catch(() => ({ reply: { type: "done", ok: false, said: "The desktop could not take that in." } as Message, file: undefined }));
      const { desk: chosen, customDesk, accent } = currentAppearance();
      const custom = chosen === CUSTOM_DESK ? customDesk : undefined;
      const theme = custom ? (customTheme(custom).mode === "light" ? "daylight" : "ember") : chosen;
      return seal(key, "desk", mine, reply.type === "done" || reply.type === "book" ? { ...reply, desk: { theme, accent, ...(custom ? { custom } : {}) } } : reply, file);
    };
    const off = link.onMessage(async (sealed) => {
      const [mine, next] = [hello, crypto.getRandomValues(new Uint8Array(16))];
      hello = next;
      await link.answer(await answer(new Uint8Array(sealed), mine).catch(() => new Uint8Array()), next);
    });
    void link.listen(LINK_PORT, hello).then((at) => {
      if (!live) return;
      if ("problem" in at) setProblem(at.problem);
      else setCode(pairingText({ key, ...at }));
    });
    return () => {
      live = false;
      off();
      void link.stop();
    };
  }, [link, key]);

  return (
    <Dialog title="Novel Surgeon Apprentice" className="phone-dialog" onClose={onClose}>
      {!link ? (
        <p>Pairing with the Apprentice phone app works in the installed Novel Surgeon. Here, share files from the phone and choose Import Files.</p>
      ) : problem ? (
        <p className="danger-text">{problem}</p>
      ) : (
        <>
          <p>In Apprentice on your phone, tap the desktop button at the top, choose to send or import over Wi-Fi, and scan this code. You only need to scan it once. After that, just open this window first.</p>
          {code && <div className="phone-code" role="img" aria-label="Pairing code for Apprentice" data-code={code} dangerouslySetInnerHTML={{ __html: renderSVG(code, { border: 2 }) }} />}
          <p className="muted small">Keep this window open while you send or import. Both need the same Wi-Fi. If your computer asks whether to allow Novel Surgeon on private networks, say yes.</p>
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
