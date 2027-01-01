import { useEffect, useRef, useState } from "react";
import { LESSONS, LESSON_GROUPS, SUGGESTED, lessonAfter, lessonById, lessonsFor, lightsOf, pagesOf, watched, type Ask, type Lesson } from "../model/lessons";
import { nameScore } from "../model/searchAll";
import type { Part } from "../model/tutorial";
import { useAppearance } from "../state/appearance";
import { closeLesson, type OpenLesson } from "../state/lesson";
import { useStudio } from "../state/studio";
import { setTutorial, tutorial, useTutorial } from "../state/tutorial";
import { CheckIcon } from "./Icons";
import { DONE, LOOK_MS, LOST, Name, SETTLED, SHOW_MS, STUCK, Said, useSpotlight } from "./FlemingParts";
import { findOne, press } from "./tour";

/** More to try: a lesson as it runs, and the lists to choose one from. */

// Kept from the page underneath: a press here doesn't close the menu that is lit.
const quiet = { onPointerDown: (event: { stopPropagation: () => void }) => event.stopPropagation(), onMouseDown: (event: { stopPropagation: () => void }) => event.stopPropagation() };

export function LessonPanel({ open }: { open: OpenLesson }) {
  const studio = useStudio();
  const lesson = lessonById(open.id);
  const [at, setAt] = useState(0);
  const { project } = studio;
  if (!lesson) return null;
  const go = (id: string, then?: string) => () => void studio.openLesson(id, { then });
  const ask = lesson.asks[at];
  const missing = at === 0 && lesson.needs && project && !lesson.needs.has(project, pagesOf(project, studio.texts)) ? lesson.needs : null;
  const first = missing?.first ? lessonById(missing.first) : undefined;
  const next = open.then ? lessonById(open.then) : lessonAfter(lesson.id);

  if (!missing && ask) {
    const onward = () => {
      const { learned = [] } = tutorial();
      if (at === lesson.asks.length - 1 && !learned.includes(lesson.id)) setTutorial({ ...tutorial(), learned: [...learned, lesson.id] });
      setAt(at + 1);
    };
    return <Step key={at} lesson={lesson} ask={ask} onDone={onward} onSkip={at < lesson.asks.length - 1 ? () => setAt(at + 1) : undefined} />;
  }
  return (
    <section className="fleming task" aria-label="Fleming" {...quiet}>
      <header>
        <Name badge={lesson.title} />
      </header>
      <Said line={missing ? missing.say : "That’s it."} />
      <footer>
        <button type="button" className="ghost small" onClick={closeLesson}>
          Close
        </button>
        {missing
          ? first && (
              <button type="button" className="primary small" onClick={go(first.id, lesson.id)}>
                {first.title} first
              </button>
            )
          : next && (
              <button type="button" className="small" onClick={go(next.id)}>
                Next: {next.title}
              </button>
            )}
      </footer>
    </section>
  );
}

function Step({ lesson, ask, onDone, onSkip }: { lesson: Lesson; ask: Ask; onDone: () => void; onSkip?: () => void }) {
  const studio = useStudio();
  const { minimal } = useAppearance();
  const { view } = studio;
  const { project } = studio;
  const now = ask.changes && project ? watched(ask, project, pagesOf(project, studio.texts)) : "";
  const [before] = useState(now);
  const [seen, setSeen] = useState(false);
  const [showing, setShowing] = useState(false);
  const done = seen || now !== before;
  const latest = useRef({ done, onDone });
  latest.current = { done, onDone };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);
  useEffect(() => {
    if (!ask.sees) return;
    const timer = window.setInterval(() => findOne(ask.sees!, null) && setSeen(true), LOOK_MS);
    return () => window.clearInterval(timer);
  }, [ask]);
  // Every change to the book starts the wait again.
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => latest.current.onDone(), ask.typed ? SETTLED : DONE);
    return () => window.clearTimeout(timer);
  }, [done, ask, project, studio.texts]);

  const { spot, lit, stuck, corner } = useSpotlight(() => lightsOf(ask, view), done, done ? null : ask.goal);
  const show = async () => {
    setShowing(true);
    for (let turn = 0; turn < 12 && alive.current && !latest.current.done; turn += 1) {
      const next = lit.current;
      if (next?.light.theirs) break;
      if (next) press(next);
      await new Promise((resolve) => window.setTimeout(resolve, SHOW_MS));
    }
    if (alive.current) setShowing(false);
  };
  const goal = (
    <p className={done ? "fleming-goal done" : "fleming-goal"} aria-live="polite">
      <CheckIcon size={15} />
      <strong>{ask.goal}</strong>
    </p>
  );
  return (
    <>
      <div ref={spot} className={stuck >= STUCK ? "fleming-light calling" : "fleming-light"} aria-hidden="true" />
      <section className={["fleming", minimal ? "slim bare" : "task", !minimal && corner].filter(Boolean).join(" ")} aria-label="Fleming" {...quiet}>
        {minimal ? (
          goal
        ) : (
          <>
            <header>
              <Name badge={lesson.title} />
            </header>
            {ask.say && <Said line={ask.say} />}
            {goal}
            <footer>
              <button type="button" className="ghost small" onClick={closeLesson}>
                Leave
              </button>
              {onSkip && !done && (
                <button type="button" className="ghost small" onClick={onSkip}>
                  Skip
                </button>
              )}
              {!done && stuck >= LOST && lit.current && !lit.current.light.theirs && (
                <button type="button" className="small" disabled={showing} onClick={() => void show()}>
                  {showing ? "Showing…" : "Show me"}
                </button>
              )}
              {done && (
                <button type="button" className="primary small" onClick={onDone}>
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

function Chips({ lessons, book, onPick }: { lessons: Lesson[]; /** Where they open from the projects page. */ book?: string; onPick: () => void }) {
  const studio = useStudio();
  const { learned = [] } = useTutorial();
  return (
    <div className="lesson-chips">
      {lessons.map(({ id, title, home }) => (
        <button
          key={id}
          type="button"
          className="small"
          title={home && studio.project ? "Closes this book, and opens on the projects page" : undefined}
          aria-label={learned.includes(id) ? `${title}, done` : undefined}
          onClick={() => {
            onPick();
            void studio.openLesson(id, { book });
          }}
        >
          {learned.includes(id) && <CheckIcon size={13} />}
          {title}
        </button>
      ))}
    </div>
  );
}

/** Every lesson, in Settings > Tutorial. */
export function LessonList({ onPick }: { onPick: () => void }) {
  const [query, setQuery] = useState("");
  const sought = query.trim();
  const found = sought ? LESSONS.filter((lesson) => Math.max(nameScore(lesson.title, sought), nameScore(`${lesson.title} ${lesson.find}`, sought)) > 30) : LESSONS;
  return (
    <div className="lesson-list">
      <input type="search" value={query} placeholder="Find a lesson" aria-label="Find a lesson" onChange={(event) => setQuery(event.target.value)} />
      {LESSON_GROUPS.map((group) => {
        const lessons = found.filter((lesson) => lesson.group === group);
        return (
          lessons.length > 0 && (
            <div key={group}>
              <h4>{group}</h4>
              <Chips lessons={lessons} onPick={onPick} />
            </div>
          )
        );
      })}
      {!found.length && <p className="muted">Nothing for “{sought}”.</p>}
    </div>
  );
}

/** The lessons for the page that is open, with the keyboard shortcuts. */
export function LessonsHere({ onPick }: { onPick: () => void }) {
  const studio = useStudio();
  const lessons = lessonsFor(studio.view);
  if (!studio.project || studio.project.kind === "screenplay" || !lessons.length) return null;
  return (
    <>
      <h3>Lessons for this page</h3>
      <Chips lessons={lessons} onPick={onPick} />
    </>
  );
}

/** Three to go on with, as a part of the tutorial ends. */
export function TryNext({ part, book, onPick }: { part: Part; book?: string; onPick: () => void }) {
  return (
    <div className="lesson-next">
      <span className="muted small">More to try</span>
      <Chips lessons={SUGGESTED[part].map((id) => lessonById(id)!)} book={book} onPick={onPick} />
    </div>
  );
}
