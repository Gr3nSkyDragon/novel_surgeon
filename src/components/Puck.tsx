import { useEffect, useRef, useState } from "react";
import { PRACTICE } from "../model/practiceDraft";
import { STEPS, atHome, enter, hasChapter, isLast, isSpoiled, linesOf, marksOf, partOf, skipTo, splitPair, type Answer, type Here, type Now, type Run, type SceneId, type Start } from "../model/tutorial";
import { ANSWERS, BADGE, CLOSE, LEAVING, OFFER, QUESTION, SCRIPT, WHOSE } from "../model/tutorialScript";
import { useAppearance } from "../state/appearance";
import { requestEntry, bibleAtTab } from "../state/bibleNav";
import { useHasCover } from "../state/coverPicture";
import { useInsightsTab } from "../state/insightsNav";
import { useStudio } from "../state/studio";
import { setTutorial, tutorial, useTutorial } from "../state/tutorial";
import { saveSnapshot } from "../storage/snapshots";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "./Icons";
import { findClose, findLit, press, topWindow, type Lit } from "./tour";
import "./puck.css";

/** How long the book has to be left alone before going on, so that someone still typing isn't interrupted. */
const SETTLED = 2500;
const DONE = 700;
/** How often to look again for what to light, and for a window to have closed. */
const LOOK_MS = 120;
/** A way through that isn't there yet may only be loading. */
const LOST_MS = 2000;
/** Without getting anywhere, the light calls louder, and then there is an offer to be shown. */
const STUCK = 10_000;
const LOST = 30_000;
/** Between one press and the next when showing. */
const SHOW_MS = 900;
const LETTER_MS = 14;
/** The panel to the edge of the window, as in puck.css. */
const EDGE = 24;
const SNAPSHOT_NAME = "Before the monkey";

/** Puck: the offer on the projects page, and the tutorial in its own book. */
export function Puck() {
  const studio = useStudio();
  const { offered, runs } = useTutorial();
  const { project } = studio;
  if (!project) {
    const ending = Object.values(runs).find((item) => item.status === "going" && atHome(item.scene));
    if (ending) return <Ending key={ending.scene} run={ending} />;
    // Offered once, to someone with nothing here yet.
    if (offered || !studio.projectsLoaded || studio.projects.length || studio.error) return null;
    return <Offer />;
  }
  const run = Object.values(runs).find((item) => item.status === "going" && item.made === project.createdAt && !atHome(item.scene));
  return run ? <Scene key={`${run.made}:${run.scene}`} run={run} /> : null;
}

/** Puck's name, and what he is here for. */
function Name({ badge }: { badge: string }) {
  return (
    <span className="puck-name">
      <strong>Puck</strong> <span className="muted">{badge}</span>
    </span>
  );
}

/** The last of it, on the projects page. */
function Ending({ run }: { run: Run }) {
  const studio = useStudio();
  const { scene } = run;
  /** The reader's own book: the one they edited, or the draft from Create. */
  const mine = run.start === "own" ? run.book : tutorial().runs.create?.book;
  const hasMine = studio.projects.some((item) => item.id === mine);
  const latest = useRef(null);
  const { spot, corner } = useSpotlight(latest, false, scene);
  const keep = (next: Run) => setTutorial({ ...tutorial(), runs: { ...tutorial().runs, [partOf(next.start)]: next } });
  const pick = ({ to, does }: Answer) => {
    if (to) return keep({ ...run, scene: to });
    keep({ ...run, status: "done" });
    if (does === "ownWriting") void studio.openTutorial("own");
    if (does === "keepWriting" && mine) void studio.openLibraryProject(mine);
  };
  return (
    <>
      <div ref={spot} className="puck-light" aria-hidden="true" hidden />
      <section className={["puck", corner].filter(Boolean).join(" ")} aria-label="Puck">
        <header>
          <Name badge={isLast(scene) ? BADGE.end : BADGE.polish} />
        </header>
        <Said line={SCRIPT[scene].say} />
        <Answers answers={STEPS[scene].answers!({ run }).filter(({ does }) => does !== "keepWriting" || hasMine).map((answer) => ({ label: answer.label, run: () => pick(answer) }))} />
      </section>
    </>
  );
}

function Offer() {
  const studio = useStudio();
  const [at, setAt] = useState<"offer" | "question" | "whose">("offer");
  const [busy, setBusy] = useState(false);
  const start = (label: string, how: Start) => ({
    label,
    run: () => {
      setBusy(true);
      void studio.openTutorial(how).finally(() => setBusy(false));
    },
  });
  const answers = {
    offer: [{ label: ANSWERS.help, run: () => setAt("question") }],
    question: [start(ANSWERS.plan, "plan"), start(ANSWERS.write, "write"), { label: ANSWERS.edit, run: () => setAt("whose") }],
    whose: [start(ANSWERS.practice, "practice"), start(ANSWERS.own, "own")],
  }[at];
  return (
    <section className="puck" aria-label="Puck">
      <header>
        <Name badge={BADGE.offer} />
      </header>
      <Said key={at} line={{ offer: OFFER, question: QUESTION, whose: WHOSE }[at]} />
      <Answers answers={answers} busy={busy} />
      <footer>
        <button type="button" className="ghost small" disabled={busy} onClick={() => setTutorial({ ...tutorial(), offered: true })}>
          {ANSWERS.notNow}
        </button>
      </footer>
    </section>
  );
}

const NOTHING_SEEN = { snapshots: 0, nothingFound: false, formats: false, turned: false };

function Scene({ run }: { run: Run }) {
  const studio = useStudio();
  const project = studio.project!;
  const step = STEPS[run.scene];
  const { minimal } = useAppearance();
  const tab = useInsightsTab();
  const covered = !!useHasCover(run.scene === "cover" ? studio.store : null);
  const seen = useSeen();
  const { spotlight } = studio;
  const marked = !spotlight ? [] : spotlight.origin === "insight" ? spotlight.terms : spotlight.query ? [spotlight.query.trim().toLowerCase()] : [];
  const here: Here = { view: studio.view, minimal, tab, marked, covered, chapter: studio.activeChapterId, ...seen };
  const now: Now = { project, texts: studio.texts, marks: marksOf(project, studio.texts), run, here };
  const latest = useRef(now);
  latest.current = now;
  const alive = useRef(true);
  const [showing, setShowing] = useState(false);
  const [folded, setFolded] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const keep = (next: Run) => setTutorial({ ...tutorial(), runs: { ...tutorial().runs, [partOf(next.start)]: next } });
  const go = (scene: SceneId, patch: Partial<Run> = {}) => {
    keep(enter(latest.current, scene, patch));
    if (atHome(scene)) void studio.closeProject();
  };
  /** What was done to the page for a lesson never outlasts it. */
  const putBack = () => {
    const { spoiled } = run;
    if (spoiled && isSpoiled(run, studio.texts)) studio.reviseWords((current) => ({ project: { ...current }, texts: { [spoiled.id]: spoiled.before } }), "putting a page back");
  };

  /** The monkey gets at a page, once it is safe in a snapshot. */
  const spoil = async (id: string) => {
    const { store } = studio;
    const before = studio.texts[id] ?? "";
    if (!store || !hasChapter(project, id) || !before.trim()) return go(skipTo(latest.current)!);
    try {
      await saveSnapshot(store, id, SNAPSHOT_NAME, before);
    } catch {
      studio.notify("The snapshot could not be saved, so nothing was changed.");
      if (alive.current) go(skipTo(latest.current)!);
      return;
    }
    // The book was closed, or this was skipped, while that was being written.
    if (!alive.current) return;
    let changed = false;
    studio.reviseWords((current, texts) => {
      // Anything typed since then isn't in the snapshot.
      changed = texts[id] === before;
      // A new object, so that it is a step that can be undone.
      return { project: { ...current }, texts: changed ? { [id]: PRACTICE.ruined } : {} };
    }, "a monkey");
    if (!changed) return go(skipTo(latest.current)!);
    keep({ ...latest.current.run, spoiled: { id, before, after: PRACTICE.ruined } });
    studio.selectChapter(id, { scroll: true });
  };

  const opened = useRef(false);
  useEffect(() => {
    alive.current = true;
    if (!opened.current) {
      opened.current = true;
      const { chapter, entry, spoil: page, unmark } = step.opens?.(latest.current) ?? {};
      if (unmark) studio.setSpotlight(null);
      if (chapter && !(here.view === "manuscript" && here.chapter === chapter)) studio.selectChapter(chapter, { scroll: true });
      if (entry) {
        bibleAtTab("characters");
        requestEntry(entry);
        studio.setView("bible");
      }
      if (page && run.spoiled) studio.selectChapter(page, { scroll: true });
      else if (page) void spoil(page);
    }
    return () => void (alive.current = false);
    // Only as the scene begins.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const done = !!step.done?.(now);
  const onward = useRef(() => undefined as void);
  onward.current = () => go(step.next(latest.current));
  // Every change to the book starts the wait again.
  useEffect(() => {
    if (!done) return;
    const goOn = () => {
      // What it asks for next is behind the window.
      if (topWindow() || document.activeElement?.classList.contains("chapter-rename")) timer = window.setTimeout(goOn, LOOK_MS);
      else onward.current();
    };
    let timer = window.setTimeout(goOn, step.typed ? SETTLED : DONE);
    return () => window.clearTimeout(timer);
  }, [done, step, project, studio.texts]);

  const doing = {
    unrename: () => {
      const old = run.before?.people.find(({ id }) => id === run.person)?.name;
      if (studio.undoLabel?.startsWith("renaming")) studio.undo();
      else if (run.person && old) studio.renameEntry(run.person, [{ from: marksOf(project, studio.texts).people.find(({ id }) => id === run.person)?.name ?? "", to: old }], new Set());
    },
    join: () => {
      const pair = splitPair(latest.current);
      if (pair) studio.mergeChapters(pair, true);
    },
    stop: () => keep({ ...run, status: "done" }),
    toPolish: () => {
      keep({ ...run, status: "done" });
      void studio.openTutorial("practice");
    },
  };
  const [title, setTitle] = useState("");
  const naming = run.scene === "createEnd";
  const pick = async ({ to, run: patch, does }: Answer) => {
    if (naming && title.trim()) await studio.renameProject(title.trim());
    if (does && does in doing) doing[does as keyof typeof doing]();
    if (to) go(to, patch);
  };

  const { spot, lit, stuck, corner } = useSpotlight(latest, done, folded ? null : run.scene);
  const show = async () => {
    setShowing(true);
    if (step.shows === "cutWords") {
      let left = 2;
      const text = studio.texts[PRACTICE.wordy] ?? "";
      const after = text.replace(new RegExp(`\\s*\\b${PRACTICE.word}\\b,?`, "gi"), (word) => (left-- > 0 ? "" : word));
      studio.reviseWords((current) => ({ project: { ...current }, texts: { [PRACTICE.wordy]: after } }), "cutting two words");
      return;
    }
    for (let turn = 0; turn < 16 && alive.current; turn += 1) {
      const next = lit.current;
      if (next?.light.theirs || (STEPS[latest.current.run.scene].done?.(latest.current) && !topWindow())) break;
      if (next) press(next);
      await new Promise((resolve) => window.setTimeout(resolve, SHOW_MS));
    }
    if (alive.current) setShowing(false);
  };

  const lines = linesOf(now);
  const skip = skipTo(now);
  const closing = done && !!topWindow();
  const goal = lines.goal && (
    <p className={done ? "puck-goal done" : "puck-goal"} aria-live="polite">
      <CheckIcon size={15} />
      <strong>{closing ? CLOSE : lines.goal}</strong>
    </p>
  );
  const light = <div ref={spot} className={["puck-light", stuck >= STUCK && "calling"].filter(Boolean).join(" ")} aria-hidden="true" />;
  // Kept from the page underneath: a press here doesn't close the menu that is lit.
  const quiet = (event: { stopPropagation: () => void }) => event.stopPropagation();
  if (minimal || folded) {
    return (
      <>
        {light}
        <section className={minimal ? "puck slim bare" : "puck slim"} aria-label="Puck" onPointerDown={quiet} onMouseDown={quiet}>
          {goal || <strong>Puck</strong>}
          {folded && !minimal && (
            <button type="button" className="icon-button" aria-label="Open Puck" aria-expanded={false} onClick={() => setFolded(false)}>
              <ChevronUpIcon />
            </button>
          )}
        </section>
      </>
    );
  }
  return (
    <>
      {light}
      <section className={["puck", lines.goal && "task", corner].filter(Boolean).join(" ")} aria-label="Puck" onPointerDown={quiet} onMouseDown={quiet}>
        <header>
          <Name badge={naming ? BADGE.createEnd : BADGE[partOf(run.start)]} />
          <button type="button" className="icon-button" aria-label="Fold Puck away" aria-expanded={true} onClick={() => setFolded(true)}>
            <ChevronDownIcon />
          </button>
        </header>
        <Said key={String(leaving)} line={leaving ? LEAVING : lines.say} />
        {leaving ? (
          <footer>
            <button
              type="button"
              className="ghost small"
              onClick={() => {
                putBack();
                keep({ ...run, status: "left", ...(run.scene === "ruined" && { spoiled: undefined }) });
              }}
            >
              Leave
            </button>
            <button type="button" className="primary small" onClick={() => setLeaving(false)}>
              Stay
            </button>
          </footer>
        ) : (
          <>
            {goal}
            {naming && <input aria-label="Book title" placeholder={project.title} value={title} onChange={(event) => setTitle(event.target.value)} />}
            {step.answers && <Answers answers={step.answers(now).map((answer) => ({ label: answer.label, run: () => void pick(answer) }))} />}
            <footer>
              {skip && (
                <>
                  <button type="button" className="ghost small" onClick={() => setLeaving(true)}>
                    Leave
                  </button>
                  {!step.answers && (
                    <button type="button" className={run.scene === "cover" ? "small" : "ghost small"} onClick={() => (putBack(), go(skip))}>
                      Skip
                    </button>
                  )}
                </>
              )}
              {!done && stuck >= LOST && (step.shows || (lit.current && !lit.current.light.theirs)) && (
                <button type="button" className="small" disabled={showing} onClick={() => void show()}>
                  {showing ? "Showing…" : "Show me"}
                </button>
              )}
              {done && !closing && (
                <button type="button" className="primary small" onClick={() => onward.current()}>
                  Next
                </button>
              )}
            </footer>
          </>
        )}
      </section>
    </>
  );
}

/** What has been on the screen since the scene began, that the book itself doesn't know. */
function useSeen(): typeof NOTHING_SEEN {
  const [seen, setSeen] = useState(NOTHING_SEEN);
  useEffect(() => {
    let page: string | null = null;
    const timer = window.setInterval(() => {
      const place = document.querySelector<HTMLInputElement>(".book-turner input")?.value ?? null;
      const turned = page !== null && place !== null && place !== page;
      page ??= place;
      setSeen((old) => {
        const next = {
          snapshots: Math.max(old.snapshots, document.querySelectorAll('.snapshots-dialog ul[aria-label="Snapshots"] li').length),
          nothingFound: old.nothingFound || !!document.querySelector('[data-tour="nothing-found"]'),
          formats: old.formats || !!document.querySelector(".tools-menu .export-flyout:not(.history-menu)"),
          turned: old.turned || turned,
        };
        return Object.keys(next).every((key) => next[key as keyof typeof next] === old[key as keyof typeof old]) ? old : next;
      });
    }, LOOK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return seen;
}

/** Keeps the light on what to press next, wherever it goes, and counts how long there has been no progress. */
function useSpotlight(latest: { current: Now | null }, done: boolean, scene: SceneId | null) {
  const spot = useRef<HTMLDivElement>(null);
  const lit = useRef<Lit | null>(null);
  const [stuck, setStuck] = useState(0);
  const [corner, setCorner] = useState("");
  const isDone = useRef(done);
  isDone.current = done;
  useEffect(() => {
    if (!scene) return;
    const step = STEPS[scene];
    const began = performance.now();
    let since = began;
    let looked = -Infinity;
    let lostAt = 0;
    let frame = 0;
    const look = (time: number) => {
      let found: Lit | null = null;
      if (isDone.current) found = findClose();
      else if (step.lights && !(step.unlit && time - began < STUCK && !topWindow() && !document.querySelector(".tools-menu"))) {
        const { lit: next, blocked } = findLit(step.lights(latest.current!));
        found = next;
        lostAt = next || !blocked ? 0 : lostAt || time;
        // The wrong window is open, or it has nothing left to do in it.
        if (!next && lostAt && time - lostAt > LOST_MS) found = findClose();
      }
      if (found?.element !== lit.current?.element) {
        since = time;
        // The page scrolls itself.
        if (found && !found.element.classList.contains("ProseMirror")) found.element.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
      lit.current = found;
      const waited = time - since;
      setStuck(waited >= LOST ? LOST : waited >= STUCK ? STUCK : 0);
    };
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      if (time - looked >= LOOK_MS) {
        looked = time;
        look(time);
      }
      const box = spot.current;
      const element = lit.current?.element;
      if (!box) return;
      if (!element?.isConnected) {
        box.hidden = true;
        return;
      }
      const rect = element.getBoundingClientRect();
      const writing = element.classList.contains("ProseMirror") || element.closest(".ProseMirror") !== null;
      const room = 5;
      const top = Math.max(2, rect.top - room);
      const left = Math.max(2, rect.left - room);
      const bottom = Math.min(innerHeight - 2, rect.bottom + room);
      const right = Math.min(innerWidth - 2, rect.right + room);
      box.hidden = bottom <= top || right <= left;
      box.classList.toggle("open", writing);
      Object.assign(box.style, { top: `${top}px`, left: `${left}px`, width: `${right - left}px`, height: `${bottom - top}px` });
      if (time === looked && !writing) {
        // Puck moves out of the way of what he is pointing at, and of the menu it is in.
        const panel = document.querySelector(".puck")?.getBoundingClientRect();
        if (!panel) return;
        const kept = [{ top, left, right, bottom }, ...[...document.querySelectorAll(".popover-menu")].map((menu) => menu.getBoundingClientRect())];
        const free = (x: number, y: number) => kept.every((item) => item.right < x || item.left > x + panel.width || item.bottom < y || item.top > y + panel.height);
        const low = innerHeight - panel.height - EDGE;
        setCorner(free(innerWidth - panel.width - EDGE, low) ? "" : free(EDGE, low) ? "left" : "top");
      }
    };
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      lit.current = null;
    };
  }, [scene, latest]);
  return { spot, lit, stuck, corner };
}

function Answers({ answers, busy }: { answers: { label: string; run: () => void }[]; busy?: boolean }) {
  return (
    <div className="puck-answers">
      {answers.map(({ label, run }) => (
        <button key={label} type="button" disabled={busy} onClick={run}>
          {label}
        </button>
      ))}
    </div>
  );
}

/** A line typed out letter by letter. A click shows the rest at once. */
function Said({ line }: { line: string }) {
  const [shown, setShown] = useState(() => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? line.length : 0));
  useEffect(() => {
    if (shown >= line.length) return;
    const timer = window.setTimeout(() => setShown(shown + 1), LETTER_MS);
    return () => window.clearTimeout(timer);
  }, [line, shown]);
  return (
    <p className="puck-line" onClick={() => setShown(line.length)}>
      <span className="puck-said" aria-live="polite">{line}</span>
      <span aria-hidden="true">
        {line.slice(0, shown)}
        <span className="puck-unsaid">{line.slice(shown)}</span>
      </span>
    </p>
  );
}
