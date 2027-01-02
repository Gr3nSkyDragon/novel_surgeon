import { t, tn, tx } from "../i18n";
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

type Shown = "apprentice" | "scribe";
let open: Shown | null = null;
const listeners = new Set<() => void>();
const show = (next: Shown | null) => {
  open = next;
  for (const listener of listeners) listener();
};
/** The Apprentice button in the top bar, and on the projects page: the line to the phone app. */
export const openPhone = () => show("apprentice");
/** The missives, in a window of their own. */
export const openScribe = () => show("scribe");

export function PhoneDialog() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => open,
  );
  /** An outline from a missive, on its way into the book. */
  const [outline, setOutline] = useState("");
  const studio = useStudio();
  const [auto, setAuto] = useState(savedAuto);
  const line = useLine(studio, shown, auto);
  if (outline) return <OutlineDialog text={outline} onClose={() => setOutline("")} />;
  if (shown === "scribe")
    return (
      <Dialog title={t("Scribe")} className="scribe" onClose={() => show(null)}>
        <Scribe onOutline={(text) => (show(null), setOutline(text))} onLeave={() => show(null)} />
      </Dialog>
    );
  return shown ? <Waiting line={line} auto={auto} onAuto={(on) => (keepAuto(on), setAuto(on))} onClose={() => show(null)} /> : null;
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

type Line = { code: string; problem: string; news: string[]; /** Missives that came while the window was open. */ missives: number; asking: { number: string; answer: (yes: boolean) => void } | null; forget: () => void };

/** The line to the phone. The desktop listens while this window or Scribe is open, or all the time once phones keep in step by themselves. */
function useLine(studio: ReturnType<typeof useStudio>, shownNow: Shown | null, auto: boolean): Line {
  const shown = shownNow === "apprentice";
  const latest = useRef(studio);
  latest.current = studio;
  const here = useRef(shownNow);
  here.current = shownNow;
  const wanted = useRef(auto);
  wanted.current = auto;
  const [key, setKey] = useState(savedKey);
  const [code, setCode] = useState("");
  const [problem, setProblem] = useState("");
  const [news, setNews] = useState<string[]>([]);
  const [missives, setMissives] = useState(0);
  /** A phone that wants to pair, with the number it should be showing. */
  const [asking, setAsking] = useState<Line["asking"]>(null);
  const link = phoneLink();
  const on = !!shownNow || auto;
  const asked = useRef(asking);
  asked.current = asking;
  useEffect(() => {
    if (!shown) return;
    return () => {
      asked.current?.answer(false);
      setNews([]);
      setMissives(0);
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
        if (!book) return { reply: { type: "done", ok: false, said: t("Open a book on the desktop first.") } };
        tell(t("Sent the whole project “{name}” to the phone.", { name: book.name }));
        return { reply: { type: "book", name: book.name }, file: book.bytes };
      }
      if (message.type === "page") {
        await keepPage(message.id, file, message.at, message.stack);
        if (here.current === "apprentice") setMissives((count) => count + 1);
        else if (!here.current) latest.current.notify(t("A missive from the phone is in Scribe."), { action: { label: t("Open"), run: openScribe } });
        return { reply: { type: "done", ok: true, said: t("It's in Scribe.") } };
      }
      if (message.type !== "send") return { reply: { type: "done", ok: false, said: t("Update both apps, then try again.") } };
      const came = new File([file], message.name);
      if (!/\.novelsurgeon$/i.test(message.name)) {
        await latest.current.importFiles([came]);
        tell(t("A chapter came in."));
        return { reply: { type: "done", ok: true, said: t("The desktop has it.") } };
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
        tell(t("Something tried to connect without being paired. If it was your phone, tap Forget this desktop on it and pair again."));
        return new Uint8Array();
      }
      const { reply, file } = await act(came.message, came.file).catch(() => ({ reply: { type: "done", ok: false, said: t("Couldn't import that.") } as Message, file: undefined }));
      const { desk: chosen, customDesk, accent } = currentAppearance();
      const custom = chosen === CUSTOM_DESK ? customDesk : undefined;
      const theme = custom ? (customTheme(custom).mode === "light" ? "daylight" : "ember") : chosen;
      return seal(key, "desk", mine, reply.type === "done" || reply.type === "book" || reply.type === "synced" ? { ...reply, desk: { theme, accent, ...(custom ? { custom } : {}) } } : reply, file);
    };
    let decide = (_yes: boolean) => {};
    let at: { port: number; hosts: string[]; name?: string } | null = null;
    const approve = (number: string) =>
      new Promise<boolean>((resolve) => {
        if (!live || here.current !== "apprentice") return resolve(false);
        // The phone waits a minute and a half at most.
        const late = window.setTimeout(() => decide(false), 80_000);
        decide = (yes) => {
          clearTimeout(late);
          decide = () => {};
          setAsking(null);
          if (yes) tell(t("Phone paired."));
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
      const reply = !isMeeting(came) ? answer(came, mine) : meeting && here.current === "apprentice" ? meeting(came, mine) : Promise.resolve(new Uint8Array());
      await link.answer(await reply.catch(() => new Uint8Array()), next);
    });
    void link.listen(LINK_PORT, hello).then((found) => {
      if (!live) return;
      if ("problem" in found) return setProblem(found.problem);
      at = found;
      const pairing = pairingText({ key, ...at });
      meeting = createMeeting({ name: at.name || t("Desktop"), approve, code: () => pairing });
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
  return { code, problem, news, missives, asking, forget: () => (setCode(""), setKey(savedKey(true))) };
}

function Waiting({ line: { code, problem, news, missives, asking, forget }, auto, onAuto, onClose }: { line: Line; auto: boolean; onAuto: (on: boolean) => void; onClose: () => void }) {
  const link = phoneLink();
  return (
    <Dialog title={t("Novel Surgeon Apprentice")} className="phone-dialog" onClose={onClose}>
      {asking && (
        <div className="phone-asking" role="alertdialog" aria-label={t("A phone wants to pair")}>
          <p>{t("A phone wants to pair. Allow it if it shows this number:")}</p>
          <strong>{asking.number}</strong>
          <div className="dialog-actions">
            <button type="button" onClick={() => asking.answer(false)}>{t("Don't allow")}</button>
            <button type="button" className="primary" onClick={() => asking.answer(true)}>{t("Allow")}</button>
          </div>
        </div>
      )}
      {!link ? (
        <p>{t("Pairing needs the installed app. Here, share files from the phone and import them.")}</p>
      ) : problem ? (
        <p className="danger-text">{problem}</p>
      ) : (
        <>
          {!asking && <p>{auto ? t("In Apprentice, tap the desktop button to pair, send or receive.") : t("In Apprentice, tap the desktop button, then send or receive.")}</p>}
          <details>
            <summary>{t("Phone can't find it?")}</summary>
            <p className="muted small">{t("Use the same home network, and allow Novel Surgeon through the firewall. Or scan this.")}</p>
            {code && <div className="phone-code" role="img" aria-label={t("Pairing code for Apprentice")} data-code={code} dangerouslySetInnerHTML={{ __html: renderSVG(code, { border: 2 }) }} />}
          </details>
          <label className="phone-auto">
            <input type="checkbox" checked={auto} onChange={(event) => onAuto(event.target.checked)} />{" "}{t("Sync paired phones automatically")}
          </label>
          <ul className="phone-news" aria-live="polite">
            {missives > 0 && <li>{tx("{x} came in.", { x: tn(missives, "A missive", "{missives} missives", { missives }) })}{" "}<button type="button" className="small" onClick={openScribe}>{t("Open Scribe")}</button></li>}
            {news.map((item, index) => <li key={news.length - index}>{item}</li>)}
            {!news.length && !missives && <li className="muted">{t("Waiting for the phone…")}</li>}
          </ul>
          <button type="button" className="ghost" onClick={forget} title={t("Each phone has to pair again")}>
            {t("Forget paired phones")}
          </button>
        </>
      )}
    </Dialog>
  );
}
