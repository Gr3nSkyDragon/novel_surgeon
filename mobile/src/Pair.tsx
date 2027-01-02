import { t } from "../../src/i18n";
import { useEffect, useRef, useState } from "react";
import { findDesks, hangUp, meetDesk, pairWith } from "./desk";
import { Scanner } from "./Scanner";

type Desk = { host: string; name: string | null };
type Step = { at: "looking" } | { at: "choosing"; desks: Desk[] } | { at: "number"; name: string; number: string; code?: string; same?: boolean } | { at: "stuck"; why: string } | { at: "scanning" };

/** Finds the desktop on the home network and pairs with it, once the person has seen the same number on both. */
export function Pair({ onPaired }: { onPaired: () => void }) {
  const [step, setStep] = useState<Step>({ at: "looking" });
  /** Counts tries, so an old one that ends late is ignored. */
  const turn = useRef(0);
  const done = useRef(false);
  const paired = useRef(onPaired);
  paired.current = onPaired;

  const attempt = async (act: (current: () => boolean) => Promise<void>) => {
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    try {
      await act(current);
    } catch (reason) {
      if (current()) setStep({ at: "stuck", why: reason instanceof Error ? reason.message : t("That didn't work.") });
    }
  };
  const start = ({ host, name }: Desk) =>
    attempt(async (current) => {
      if (name === null) return setStep({ at: "stuck", why: t("Found your computer, but its Novel Surgeon is an older version. Update it, or scan its code.") });
      const code = await meetDesk(host, (number) => current() && setStep({ at: "number", name, number }));
      if (!current()) return;
      if (code === null) setStep({ at: "stuck", why: t("The desktop didn't allow it.") });
      else setStep((now) => (now.at === "number" ? { ...now, code } : now));
    });
  const look = () =>
    attempt(async (current) => {
      setStep({ at: "looking" });
      const desks = await findDesks();
      if (!current()) return;
      if (desks.length === 1) return start(desks[0]);
      setStep(desks.length ? { at: "choosing", desks } : { at: "stuck", why: t("No desktop found. Click the phone button at the top there, on the same home network. If it is open, allow Novel Surgeon through the computer's firewall.") });
    });
  const stop = () => {
    turn.current++;
    hangUp();
  };
  useEffect(() => {
    void look();
    // Once paired, the line is already being used to send or receive.
    return () => {
      if (!done.current) stop();
    };
  }, []);
  // Both have to agree: the desktop by its answer, and the person here.
  useEffect(() => {
    if (step.at !== "number" || !step.code || !step.same) return;
    if (pairWith(step.code)) {
      done.current = true;
      paired.current();
    } else setStep({ at: "stuck", why: t("That didn't work.") });
  }, [step]);

  if (step.at === "scanning") return <Scanner onPaired={onPaired} />;
  return (
    <>
      {step.at === "looking" && <p role="status">{t("Looking for your desktop… Click the phone button at the top of Novel Surgeon there.")}</p>}
      {step.at === "choosing" && (
        <div className="actions">
          {step.desks.map((desk) => <button key={desk.host} type="button" onClick={() => void start(desk)}>{desk.name ?? desk.host}</button>)}
        </div>
      )}
      {step.at === "number" && (
        <>
          <p>{step.same ? t("Now click Allow on {name}.", { name: step.name }) : t("Does {name} show this number?", { name: step.name })}</p>
          <strong className="pair-number">{step.number}</strong>
          {!step.same && (
            <div className="actions">
              <button type="button" className="primary" onClick={() => setStep({ ...step, same: true })}>{t("Yes, same number")}</button>
              <button type="button" onClick={() => (stop(), setStep({ at: "stuck", why: t("Not paired. If the numbers differ, something else on this network may have answered.") }))}>{t("No")}</button>
            </div>
          )}
        </>
      )}
      {step.at === "stuck" && (
        <>
          <p role="alert">{step.why}</p>
          <div className="actions"><button type="button" className="primary" onClick={() => void look()}>{t("Look again")}</button></div>
        </>
      )}
      <button type="button" className="link" onClick={() => (stop(), setStep({ at: "scanning" }))}>{t("Scan a code instead")}</button>
    </>
  );
}
