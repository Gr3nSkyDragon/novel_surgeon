import { CUSTOM_DESK, customTheme } from "../model/deskThemes";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { renderSVG } from "uqr";
import { createMeeting, isMeeting } from "../model/meet";
import { LINK_PORT, newKey, pairingText, seal, unseal, type Message } from "../model/link";
import { currentAppearance } from "../state/appearance";
import { phoneLink } from "../state/phoneLink";
import { useStudio } from "../state/studio";
import { keepPage } from "../scribe/reader";
import { Dialog } from "./Dialog";
import { OutlineDialog } from "./OutlineDialog";
import { Scribe } from "./Scribe";

type Tab = "projects" | "scribe";
let open: Tab | null = null;
const listeners = new Set<() => void>();
const show = (next: Tab | null) => {
  open = next;
  for (const listener of listeners) listener();
};
/** The Apprentice button in the top bar, and on the projects page: the line to the phone app, and the missives. */
export const openPhone = () => show("projects");
/** The same window, at the missives. */
export const openScribe = () => show("scribe");

export function PhoneDialog() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
  /** An outline from a handwritten page, on its way into the book. */
  const [outline, setOutline] = useState("");
  const studio = useStudio();
  const [auto, setAuto] = useState(savedAuto);
  const line = useLine(studio, !!shown, auto);
  if (outline) return <OutlineDialog text={outline} onClose={() => setOutline("")} />;
  return shown ? <Waiting first={shown} line={line} auto={auto} onAuto={(on) => (keepAuto(on), setAuto(on))} onClose={() => show(null)} onOutline={(text) => (show(null), setOutline(text))} /> : null;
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

/** Whether paired phones keep in step by themselves. Of this computer, like the pairing. */
const AUTO = "novel-surgeon.phone-sync";
const savedAuto = () => localStorage.getItem(AUTO) === "on";
const keepAuto = (on: boolean) => localStorage.setItem(AUTO, on ? "on" : "off");

type Line = { code: string; problem: string; news: string[]; asking: { number: string; answer: (yes: boolean) => void } | null; forget: () => void };

/** The line to the phone. The desktop listens while this window is open, or all the time once phones keep in step by themselves. */
function useLine(studio: ReturnType<typeof useStudio>, shown: boolean, auto: boolean): Line {
  const latest = useRef(studio);
  latest.current = studio;
  const here = useRef(shown);
  here.current = shown;
  const wanted = useRef(auto);
  wanted.current = auto;
  const [key, setKey] = useState(savedKey);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [news, setNews] = useState<string[]>([]);
  /** A phone that wants to pair, with the number it should be showing. */
  const [asking, setAsking] = useState<Line["asking"]>(null);
  const link = phoneLink();
  const on = shown || auto;
  const asked = useRef(asking);
  asked.current = asking;
  useEffect(() => {
    if (!shown) return;
    return () => {
      asked.current?.answer(false);
      setNews([]);
    };
  }, [shown]);

  useEffect(() => {
    if (!link || !on) return;
    let live = true;
    let hello = crypto.getRandomValues(new Uint8Array(16));
    const tell = (said: string) => live && setNews((list) => [said, ...list]);
    const act = async (message: Message, file: Uint8Array<ArrayBuffer>): Promise<{ reply: Message; file?: Uint8Array }> => {
      if (message.type === "sync") return wanted.current ? latest.current.syncPhone(message, file) : { reply: { type: "wait", why: "off" } };
      if (message.type === "fetch") {
        const book = await latest.current.bookForPhone();
        if (!book) return { reply: { type: "done", ok: false, said: "Open a book on the desktop first." } };
        tell(`Sent the whole project “${book.name}” to the phone.`);
        return { reply: { type: "book", name: book.name }, file: book.bytes };
      }
      if (message.type === "page") {
        await keepPage(message.id, file, message.at, message.stack);
        if (live && here.current) openScribe();
        else latest.current.notify("A page from the phone is in Scribe.", { action: { label: "Open", run: openScribe } });
        return { reply: { type: "done", ok: true, said: "It's in Scribe." } };
      }
      if (message.type !== "send") return { reply: { type: "done", ok: false, said: "Update both apps, then try again." } };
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
        tell("Something tried to connect without being paired. If it was your phone, tap Forget this desktop on it and pair again.");
        return new Uint8Array();
      }
      const { reply, file } = await act(came.message, came.file).catch(() => ({ reply: { type: "done", ok: false, said: "Couldn't import that." } as Message, file: undefined }));
      const { desk: chosen, customDesk, accent } = currentAppearance();
      const custom = chosen === CUSTOM_DESK ? customDesk : undefined;
      const theme = custom ? (customTheme(custom).mode === "light" ? "daylight" : "ember") : chosen;
      return seal(key, "desk", mine, reply.type === "done" || reply.type === "book" || reply.type === "synced" ? { ...reply, desk: { theme, accent, ...(custom ? { custom } : {}) } } : reply, file);
    };
    let decide = (_yes: boolean) => {};
    let at: { port: number; hosts: string[]; name?: string } | null = null;
    const approve = (number: string) =>
      new Promise<boolean>((resolve) => {
        if (!live || !here.current) return resolve(false);
        // The phone waits a minute and a half at most.
        const late = window.setTimeout(() => decide(false), 80_000);
        decide = (yes) => {
          clearTimeout(late);
          decide = () => {};
          setAsking(null);
          if (yes) tell("Phone paired.");
          resolve(yes);
        };
        setAsking({ number, answer: (yes) => decide(yes) });
      });
    let meeting: ReturnType<typeof createMeeting> | null = null;
    const offGone = link.onGone(() => decide(false));
    const off = link.onMessage(async (sealed) => {
      const [mine, next] = [hello, crypto.getRandomValues(new Uint8Array(16))];
      hello = next;
      const came = new Uint8Array(sealed);
      // A phone can only introduce itself while the window is open.
      const reply = !isMeeting(came) ? answer(came, mine) : meeting && here.current ? meeting(came, mine) : Promise.resolve(new Uint8Array());
      await link.answer(await reply.catch(() => new Uint8Array()), next);
    });
    void link.listen(LINK_PORT, hello).then((found) => {
      if (!live) return;
      if ("problem" in found) return setProblem(found.problem);
      at = found;
      const pairing = pairingText({ key, ...at });
      meeting = createMeeting({ name: at.name || "Desktop", approve, code: () => pairing });
      setCode(pairing);
    });
    return () => {
      live = false;
      decide(false);
      off();
      offGone();
      void link.stop();
    };
  }, [link, key, on]);
  return { code, problem, news, asking, forget: () => (setCode(""), setKey(savedKey(true))) };
}

function Waiting({ first, line: { code, problem, news, asking, forget }, auto, onAuto, onClose, onOutline }: { first: Tab; line: Line; auto: boolean; onAuto: (on: boolean) => void; onClose: () => void; onOutline: (text: string) => void }) {
  const [tab, setTab] = useState(first);
  /** Once opened, Scribe stays while the other tab is looked at, so a page being read or cut out isn't lost. */
  const [scribe, setScribe] = useState(first === "scribe");
  const turnTo = (next: Tab) => {
    if (next === "scribe") setScribe(true);
    setTab(next);
  };
  useEffect(() => turnTo(first), [first]);
  const link = phoneLink();
  return (
    <Dialog title="Novel Surgeon Apprentice" className={tab === "scribe" ? "scribe" : "phone-dialog"} onClose={onClose}>
      <div className="segmented apprentice-tabs" role="tablist" aria-label="Apprentice">
        <button type="button" role="tab" aria-selected={tab === "projects"} className={tab === "projects" ? "on" : ""} onClick={() => turnTo("projects")}>Projects</button>
        <button type="button" role="tab" aria-selected={tab === "scribe"} className={tab === "scribe" ? "on" : ""} onClick={() => turnTo("scribe")}>Scribe</button>
      </div>
      {asking && (
        <div className="phone-asking" role="alertdialog" aria-label="A phone wants to pair">
          <p>A phone wants to pair. Allow it if it shows this number:</p>
          <strong>{asking.number}</strong>
          <div className="dialog-actions">
            <button type="button" onClick={() => asking.answer(false)}>Don't allow</button>
            <button type="button" className="primary" onClick={() => asking.answer(true)}>Allow</button>
          </div>
        </div>
      )}
      {scribe && (
        <div className="scribe-tab" role="tabpanel" aria-label="Scribe" hidden={tab !== "scribe"}>
          <Scribe onOutline={onOutline} onLeave={onClose} />
        </div>
      )}
      {tab === "projects" && (
        <div role="tabpanel" aria-label="Projects">
          {!link ? (
            <p>Pairing needs the installed app. Here, share files from the phone and import them.</p>
          ) : problem ? (
            <p className="danger-text">{problem}</p>
          ) : (
            <>
              {!asking && <p>In Apprentice, tap the desktop button{auto ? " to pair, send or receive" : ", then send or receive"}.</p>}
              <details>
                <summary>Phone can't find it?</summary>
                <p className="muted small">Use the same home network, and allow Novel Surgeon through the firewall. Or scan this.</p>
                {code && <div className="phone-code" role="img" aria-label="Pairing code for Apprentice" data-code={code} dangerouslySetInnerHTML={{ __html: renderSVG(code, { border: 2 }) }} />}
              </details>
              <label className="phone-auto">
                <input type="checkbox" checked={auto} onChange={(event) => onAuto(event.target.checked)} /> Sync paired phones automatically
              </label>
              <ul className="phone-news" aria-live="polite">
                {news.length ? news.map((item, index) => <li key={news.length - index}>{item}</li>) : <li className="muted">Waiting for the phone…</li>}
              </ul>
              <button type="button" className="ghost" onClick={forget} title="Each phone has to pair again">
                Forget paired phones
              </button>
            </>
          )}
        </div>
      )}
    </Dialog>
  );
}
