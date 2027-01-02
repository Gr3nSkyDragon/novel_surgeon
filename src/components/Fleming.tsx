import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { PRACTICE } from "../model/practiceDraft";
import { STEPS, atHome, enter, hasChapter, isSpoiled, linesOf, marksOf, partOf, skipTo, splitPair, type Answer, type Here, type Now, type Run, type SceneId, type Start } from "../model/tutorial";
import { ANSWERS, BADGE, CLOSE, LEAVING, OFFER, QUESTION, SCRIPT, WHOSE } from "../model/tutorialScript";
import { useAppearance } from "../state/appearance";
import { requestEntry, bibleAtTab } from "../state/bibleNav";
import { useHasCover } from "../state/coverPicture";
import { useInsightsTab } from "../state/insightsNav";
import { useStudio } from "../state/studio";
import { setTutorial, tutorial, useTutorial } from "../state/tutorial";
import { saveSnapshot } from "../storage/snapshots";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "./Icons";
import { press, topWindow } from "./tour";
import { Answers, DONE, LOOK_MS, LOST, Name, SETTLED, SHOW_MS, STUCK, Said, useSpotlight } from "./FlemingParts";
import { lessonById } from "../model/lessons";
import { LessonPanel, TryNext } from "./Lessons";
import { closeLesson, useLesson } from "../state/lesson";

const SNAPSHOT_NAME = "The full chapter";

/** Fleming: the offer on the projects page, and the tutorial in its own book. */
export function Fleming() {
  const studio = useStudio();
  const { offered, runs } = useTutorial();
  const { project } = studio;
  const lesson = useLesson();
  const atShelves = !!lesson && !!lessonById(lesson.id)?.home;
  // A lesson ends with the book it was in, and one on the projects page when a novel opens.
  const over = !!lesson && (project ? atShelves && project.kind !== "screenplay" : !atShelves);
  useEffect(() => void (over && closeLesson()), [over]);
  if (lesson && !over) return <LessonPanel key={lesson.id} open={lesson} />;
  if (!project) {
    const ending = Object.values(runs).find((item) => item.status === "going" && atHome(item.scene));
    if (ending) return <Ending key={ending.scene} run={ending} />;
    // Offered once, to someone with nothing here yet.
    if (offered || !studio.projectsLoaded || studio.projects.length || studio.error) return null;
    return <Offer />;
  }
  const run = Object.values(runs).find((item) => item.status === "going" && item.made === project.createdAt && !atHome(item.scene));
  if (run?.scene === "ownEnd") return <Ending key="ownEnd" run={run} />;
  return run ? <Scene key={`${run.made}:${run.scene}`} run={run} /> : null;
}

/** The last of it: on the projects page, or in the reader’s own book. */
function Ending({ run }: { run: Run }) {
  const studio = useStudio();
  const { scene } = run;
  /** The reader's own book: the one they edited, or the draft from Create. */
  const mine = run.start === "own" ? run.book : tutorial().runs.create?.book;
  const hasMine = studio.projects.some((item) => item.id === mine);
  const { spot, corner } = useSpotlight(() => undefined, false, scene);
  const keep = (next: Run) => setTutorial({ ...tutorial(), runs: { ...tutorial().runs, [partOf(next.start)]: next } });
  const pick = ({ does }: Answer) => {
    keep({ ...run, status: "done" });
    if (does === "ownWriting") void studio.openTutorial("own");
    if (does === "keepWriting" && mine) void studio.openLibraryProject(mine);
  };
  return (
    <>
      <div ref={spot} className="fleming-light" aria-hidden="true" hidden />
      <section className={["fleming", corner].filter(Boolean).join(" ")} aria-label={t("Fleming")}>
        <header>
          <Name badge={BADGE.end} />
        </header>
        <Said line={SCRIPT[scene].say} />
        <Answers answers={STEPS[scene].answers!({ run }).filter(({ does }) => does !== "keepWriting" || hasMine).map((answer) => ({ label: answer.label, run: () => pick(answer) }))} />
        <TryNext part="polish" book={hasMine ? mine : undefined} onPick={() => keep({ ...run, status: "done" })} />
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
    <section className="fleming offer" aria-label={t("Fleming")}>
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
    if (spoiled && isSpoiled(run, studio.texts)) studio.reviseWords((current) => ({ project: { ...current }, texts: { [spoiled.id]: spoiled.before } }), t("putting a page back"));
  };

  /** Most of a page is deleted, once it is safe in a snapshot. */
  const spoil = async (id: string) => {
    const { store } = studio;
    const before = studio.texts[id] ?? "";
    if (!store || !hasChapter(project, id) || !before.trim()) return go(skipTo(latest.current)!);
    try {
      await saveSnapshot(store, id, SNAPSHOT_NAME, before);
    } catch {
      studio.notify(t("The snapshot could not be saved, so nothing was changed."));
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
    }, t("the tutorial’s damage"));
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

  const { spot, lit, stuck, corner } = useSpotlight(() => step.lights?.(latest.current), done, folded ? null : run.scene, !!step.unlit);
  const show = async () => {
    setShowing(true);
    if (step.shows === "cutWords") {
      let left = 2;
      const text = studio.texts[PRACTICE.wordy] ?? "";
      const after = text.replace(new RegExp(`\\s*\\b${PRACTICE.word}\\b,?`, "gi"), (word) => (left-- > 0 ? "" : word));
      studio.reviseWords((current) => ({ project: { ...current }, texts: { [PRACTICE.wordy]: after } }), t("cutting two words"));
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
    <p className={done ? "fleming-goal done" : "fleming-goal"} aria-live="polite">
      <CheckIcon size={15} />
      <strong>{closing ? CLOSE : lines.goal}</strong>
    </p>
  );
  const light = <div ref={spot} className={["fleming-light", stuck >= STUCK && "calling"].filter(Boolean).join(" ")} aria-hidden="true" />;
  // Kept from the page underneath: a press here doesn't close the menu that is lit.
  const quiet = (event: { stopPropagation: () => void }) => event.stopPropagation();
  if (minimal || folded) {
    return (
      <>
        {light}
        <section className={minimal ? "fleming slim bare" : "fleming slim"} aria-label={t("Fleming")} onPointerDown={quiet} onMouseDown={quiet}>
          {goal || <strong>{t("Fleming")}</strong>}
          {folded && !minimal && (
            <button type="button" className="icon-button" aria-label={t("Open Fleming")} aria-expanded={false} onClick={() => setFolded(false)}>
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
      <section className={["fleming", lines.goal && "task", corner].filter(Boolean).join(" ")} aria-label={t("Fleming")} onPointerDown={quiet} onMouseDown={quiet}>
        <header>
          <Name badge={naming ? BADGE.createEnd : BADGE[partOf(run.start)]} />
          <button type="button" className="icon-button" aria-label={t("Fold Fleming Away")} aria-expanded={true} onClick={() => setFolded(true)}>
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
              {t("Leave")}
            </button>
            <button type="button" className="primary small" onClick={() => setLeaving(false)}>
              {t("Stay")}
            </button>
          </footer>
        ) : (
          <>
            {goal}
            {naming && <input aria-label={t("Book Title")} placeholder={project.title} value={title} onChange={(event) => setTitle(event.target.value)} />}
            {step.answers && <Answers answers={step.answers(now).map((answer) => ({ label: answer.label, run: () => void pick(answer) }))} />}
            {naming && <TryNext part="create" onPick={() => void (title.trim() && studio.renameProject(title.trim()), keep({ ...run, status: "done" }))} />}
            <footer>
              {skip && (
                <>
                  <button type="button" className="ghost small" onClick={() => setLeaving(true)}>
                    {t("Leave")}
                  </button>
                  {!step.answers && (
                    <button type="button" className={run.scene === "cover" ? "small" : "ghost small"} onClick={() => (putBack(), go(skip))}>
                      {t("Skip")}
                    </button>
                  )}
                </>
              )}
              {!done && stuck >= LOST && (step.shows || (lit.current && !lit.current.light.theirs)) && (
                <button type="button" className="small" disabled={showing} onClick={() => void show()}>
                  {showing ? t("Showing…") : t("Show Me")}
                </button>
              )}
              {done && !closing && (
                <button type="button" className="primary small" onClick={() => onward.current()}>
                  {t("Next")}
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
          snapshots: Math.max(old.snapshots, document.querySelectorAll(`.snapshots-dialog ul[aria-label="${t("Snapshots")}"] li`).length),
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
