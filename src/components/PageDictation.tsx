import { useEffect, useRef } from "react";
import { aimPageDictation, stopPageDictation, usePageDictation } from "../state/pageDictation";
import { useStudio } from "../state/studio";
import { DictateButton, DictationStatus } from "./NotesPanelParts";

/**
 * While Tools > Dictate is on: a small bar at the foot of the writing page
 * that shows the microphone is listening, with the way to stop. Mounted once.
 */
export function PageDictation() {
  const studio = useStudio();
  const on = usePageDictation();
  const chapter = useRef(studio.activeChapterId);
  chapter.current = studio.activeChapterId;
  useEffect(() => aimPageDictation(() => chapter.current), []);
  // Dictation belongs to the writing page: leaving it, or closing the book, stops it.
  const writing = studio.view === "manuscript" && !!studio.project;
  useEffect(() => {
    if (on && !writing) stopPageDictation();
  }, [on, writing]);
  if (!on) return null;
  return (
    <div className="page-dictation" role="region" aria-label="Dictation">
      <DictateButton onToggle={stopPageDictation} what="into the chapter" />
      <DictationStatus />
    </div>
  );
}
