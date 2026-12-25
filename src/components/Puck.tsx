import { useEffect, useRef, useState } from "react";
import { writingDay } from "../model/goals";
import { STEPS, enter, finishTask, isBack, isTidied, linesOf, marksOf, pageId, puckWords, reachWaypoint, skipTo, taskDone, tidyUp, type Answer, type SceneId, type Tutorial } from "../model/tutorial";
import { ANSWERS, FORGERY, SCRIPT, TIDYING } from "../model/tutorialScript";
import { useBooksMade } from "../state/bookMade";
import { useHasCover } from "../state/coverPicture";
import { useDeskGoals } from "../state/deskGoals";
import { readMoods, today, useMood } from "../state/mood";
import { useReading } from "../state/readAloud";
import { spentOf, useSprint } from "../state/sprint";
import { useStudio } from "../state/studio";
import { setTutorial, tutorial, useTutorial } from "../state/tutorial";
import { saveSnapshot } from "../storage/snapshots";
import { ChevronDownIcon, ChevronUpIcon } from "./Icons";
import "./puck.css";

/** How long the book has to be left alone before Puck says it is done: someone still sorting, or writing, isn't interrupted. */
const SETTLED = 2500;
const WRITTEN = 10_000;
const waitFor = { outline: 0, race: 0, room: WRITTEN, scrap: WRITTEN, sort: SETTLED, fill: SETTLED, clue: SETTLED, landlord: SETTLED, rent: SETTLED, suspect: 0, voice: SETTLED, tidy: SETTLED, dress: SETTLED, cover: SETTLED, guestbook: SETTLED, book: SETTLED };
/** How soon to look again when a dialog is open over the book. */
const DIALOG_MS = 500;
const LETTER_MS = 18;

/** Puck: the offer on the projects page, and the tutorial in its own book. */
export function Puck() {
  const studio = useStudio();
  const state = useTutorial();
  const [busy, setBusy] = useState(false);
  const { project } = studio;
  if (!project) {
    // Offered once, to someone with nothing here yet.
    if (state.status !== "new" || !studio.projectsLoaded || studio.projects.length || studio.error) return null;
    return (
      <Box
        key="offer"
        lines={SCRIPT.offer}
        next={ANSWERS.start}
        busy={busy}
        onNext={() => {
          setBusy(true);
          void studio.openTutorial().finally(() => setBusy(false));
        }}
        onLeave={() => setTutorial({ ...state, status: "left" })}
      />
    );
  }
  if (state.status !== "going" || project.createdAt !== state.made) return null;
  return <Scene key={state.scene} />;
}

function Scene() {
  const studio = useStudio();
  const state = useTutorial();
  const { dailyGoal, dayEndsAt } = useDeskGoals();
  const project = studio.project!;
  const step = STEPS[state.scene];
  const { task, next } = step;
  const now = marksOf(project, studio.texts, dailyGoal);
  const tally = useRace(task === "race", now.words);
  const { phase, error } = useReading();
  const reading = phase === "playing";
  const [heard, setHeard] = useState(false);
  useEffect(() => {
    // A voice that never answered wasn't heard.
    if (error) setHeard(false);
    else if (reading) setHeard(true);
  }, [reading, error]);
  const atCounter = state.scene === "counter";
  const covered = !!useHasCover(atCounter || task === "cover" ? studio.store : null);
  const { log } = useMood();
  const signed = !!log?.[today()];
  useEffect(() => {
    if (atCounter || task === "guestbook") void readMoods();
  }, [atCounter, task]);
  const books = useBooksMade();
  const [booksBefore] = useState(books);
  const [previewed, setPreviewed] = useState(false);
  const preview = studio.print?.kind === "book";
  useEffect(() => {
    if (preview) setPreviewed(true);
  }, [preview]);
  const done = !!task && taskDone(task, state.before, now, { view: studio.view, heard, back: isBack(state, studio.texts), covered, signed, made: previewed || books > booksBefore });
  const [busy, setBusy] = useState(false);
  /** On to a scene, checking off the waypoint this one reached. */
  const go = (scene: SceneId, patch: Partial<Tutorial> = {}) => {
    if (step.reach) studio.changeProject((current) => reachWaypoint(current, step.reach!, writingDay(new Date(), dayEndsAt)), { label: "reaching a milestone" });
    setTutorial(enter({ ...state, ...patch }, scene, now));
  };
  /** Puck's own changes to a page never outlast the errand they were for. */
  const putBack = () => {
    const { tidied } = state;
    if (task === "tidy" && tidied && isTidied(state, studio.texts)) studio.reviseWords((current) => ({ project: { ...current }, texts: { [tidied.id]: tidied.before } }), "putting a page back");
  };
  const tidy = async () => {
    const plan = tidyUp(project, studio.texts);
    if (!plan || !studio.store) return go("bench");
    setBusy(true);
    try {
      await saveSnapshot(studio.store, plan.id, TIDYING.snapshot, plan.before);
    } catch {
      studio.notify("The snapshot could not be saved, so nothing was changed.");
      return;
    } finally {
      setBusy(false);
    }
    // The book was closed, or the scene left, while that was being written.
    if (!here.current || tutorial().scene !== state.scene) return;
    let changed = false;
    studio.reviseWords((current, texts) => {
      // Anything typed since then isn't in the snapshot.
      changed = texts[plan.id] === plan.before;
      // A new object, so that it is a step that can be undone.
      return { project: { ...current }, texts: changed ? { [plan.id]: plan.after } : {} };
    }, "Puck’s tidying");
    if (!changed) return;
    studio.selectChapter(plan.id, { scroll: true });
    go("tidy", { tidied: plan });
  };
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  const pick = ({ to, writesFirst, accused, cut }: Answer) => {
    if (to === "tidy") return void tidy();
    // Nothing to ask for: it was done before Puck thought of it.
    if ((to === "cover" && covered) || (to === "guestbook" && signed)) return setTutorial(finishTask({ ...state, scene: to }, now));
    const forgery = pageId(project, FORGERY);
    if (cut && forgery) studio.cutChapter(forgery);
    go(to, { writesFirst: writesFirst ?? state.writesFirst, accused: accused ?? state.accused });
  };
  const onDone = () => {
    const { words } = project.sprints?.at(-1) ?? { words: 0 };
    setTutorial(finishTask(state, now, { you: Math.max(0, words), puck: tally.current }));
  };
  const latest = useRef(onDone);
  latest.current = onDone;
  // Every change to the book starts the wait again.
  useEffect(() => {
    // Nor does he talk over a page being read.
    if (!done || !task || reading) return;
    // Or behind a dialog, where he can't be seen.
    const goOn = () => {
      if (document.querySelector(".modal-back")) timer = window.setTimeout(goOn, DIALOG_MS);
      else latest.current();
    };
    let timer = window.setTimeout(goOn, waitFor[task]);
    return () => window.clearTimeout(timer);
  }, [done, task, reading, project, studio.texts, dailyGoal]);

  if (state.scene === "end")
    return (
      <Box
        lines={linesOf(state, project)}
        onNext={() => undefined}
        onName={async (title) => {
          await studio.closeProject();
          setTutorial({ ...state, status: "done" });
          await studio.newProject(title);
        }}
        onLater={() => setTutorial({ ...state, status: "done" })}
      />
    );
  const skip = skipTo(state);
  return (
    <Box
      lines={linesOf(state, project)}
      task={!!task}
      ready={done ? onDone : undefined}
      score={tally.score}
      look={step.look}
      busy={busy}
      answers={step.answers?.(state, project).map((answer) => ({ label: answer.label, run: () => pick(answer) }))}
      onNext={() => next && go(next(state))}
      onSkip={skip ? () => (putBack(), go(skip)) : undefined}
      onLeave={skip ? () => (putBack(), setTutorial({ ...state, status: "left" })) : undefined}
    />
  );
}

/** Puck's side of the race while a sprint runs, and the score to show. */
function useRace(on: boolean, words: number): { current: number; score?: string } {
  const { running, now } = useSprint();
  const race = useRef({ id: "", puck: 0 });
  if (!on || !running) return { current: race.current.puck };
  if (race.current.id !== running.id) race.current = { id: running.id, puck: 0 };
  const you = Math.max(0, words - running.startWords);
  race.current.puck = puckWords(race.current.puck, you, spentOf(running, now) / 1000);
  return { current: race.current.puck, score: `${race.current.puck.toLocaleString()} words, you ${you.toLocaleString()}` };
}

/**
 * The dialogue box. With a task, Next on the last line folds it away, and the
 * arrow brings that line back.
 */
function Box({
  lines,
  task,
  look,
  ready,
  score,
  answers,
  next = "Next",
  busy,
  onNext,
  onSkip,
  onLeave,
  onName,
  onLater,
}: {
  lines: string[];
  task?: boolean;
  /** Folds away before the last line, which asks about what was looked at. */
  look?: boolean;
  /** The task is done: opening the box goes on at once. */
  ready?: () => void;
  /** Shown on the box while it is folded. */
  score?: string;
  answers?: { label: string; run: () => void }[];
  /** What the button on the last line says. */
  next?: string;
  busy?: boolean;
  onNext: () => void;
  onSkip?: () => void;
  onLeave?: () => void;
  /** The last line asks for the name of a new book. */
  onName?: (title: string) => Promise<void>;
  onLater?: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [at, setAt] = useState(0);
  const [leaving, setLeaving] = useState(false);
  /** The task was read, and the box folded away for it. */
  const [begun, setBegun] = useState(false);
  const line = leaving ? SCRIPT.leave[0] : lines[at];
  const [shown, finishLine] = useTyped(line);
  const last = at === lines.length - 1;
  const [title, setTitle] = useState("");
  const [starting, setStarting] = useState(false);
  if (!open) {
    return (
      <button type="button" className={ready ? "puck folded ready" : "puck folded"} aria-expanded={false} onClick={ready ?? (() => setOpen(true))}>
        <strong>Puck</strong>
        {score && <span>{score}</span>}
        <ChevronUpIcon />
      </button>
    );
  }
  const onward = () => {
    if (shown < line.length) finishLine();
    else if (!last) {
      setAt(at + 1);
      if (look && at === lines.length - 2) setOpen(false);
    }
    else if (task) {
      setBegun(true);
      setOpen(false);
    } else onNext();
  };
  return (
    <section className="puck" aria-label="Puck">
      <header>
        <strong>Puck</strong>
        <button type="button" className="icon-button" aria-label="Fold Puck away" aria-expanded={true} onClick={() => setOpen(false)}>
          <ChevronDownIcon />
        </button>
      </header>
      <p className={!leaving && last && (answers || onName) ? "puck-line short" : "puck-line"} onClick={finishLine}>
        <span className="puck-said" aria-live="polite">{line}</span>
        <span aria-hidden="true">
          {line.slice(0, shown)}
          <span className="puck-unsaid">{line.slice(shown)}</span>
        </span>
      </p>
      {!leaving && last && answers && (
        <div className="puck-answers">
          {answers.map(({ label, run }) => <button key={label} type="button" disabled={busy} onClick={run}>{label}</button>)}
        </div>
      )}
      {onName ? (
        <form
          className="puck-name"
          onSubmit={(event) => {
            event.preventDefault();
            setStarting(true);
            void onName(title);
          }}
        >
          <input aria-label="Book title" placeholder="Untitled" value={title} onChange={(event) => setTitle(event.target.value)} />
          <button type="button" className="ghost" disabled={starting} onClick={onLater}>{ANSWERS.later}</button>
          <button type="submit" className="primary" disabled={starting}>{ANSWERS.begin}</button>
        </form>
      ) : leaving ? (
        <footer>
          <button type="button" className="ghost" onClick={onLeave}>Leave the tutorial</button>
          {onSkip && <button type="button" className="ghost" onClick={onSkip}>Skip this part</button>}
          <button type="button" className="primary" onClick={() => setLeaving(false)}>Stay</button>
        </footer>
      ) : (
        <footer>
          {onLeave && <button type="button" className="ghost puck-skip" disabled={busy} onClick={() => setLeaving(true)}>Skip</button>}
          {!(last && (answers || begun)) && <button type="button" className="primary" disabled={busy} onClick={onward}>{last ? next : "Next"}</button>}
        </footer>
      )}
    </section>
  );
}

/** A line typed out letter by letter: how much of it shows, and a way to show the rest at once. */
function useTyped(line: string): [number, () => void] {
  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [typed, setTyped] = useState({ line, count: still() ? line.length : 0 });
  const count = typed.line === line ? typed.count : still() ? line.length : 0;
  useEffect(() => {
    if (count >= line.length) return;
    const timer = window.setTimeout(() => setTyped({ line, count: count + 1 }), LETTER_MS);
    return () => window.clearTimeout(timer);
  }, [line, count]);
  return [count, () => setTyped({ line, count: line.length })];
}
