import { t } from "../i18n";
import { useEffect, useRef } from "react";
import { aimPageDictation, stopPageDictation, usePageDictation } from "../state/pageDictation";
import { padBeside } from "../state/reference";
import { useStudio } from "../state/studio";
import { DictateButton, DictationStatus } from "./NotesPanelParts";

/**
 * While Tools > Dictate is on: a small bar at the foot of the writing page
 * that shows the microphone is listening, with the way to stop. Mounted once.
 */
export function PageDictation() {
  const studio = useStudio();
  const on = usePageDictation();
  const open = studio.view === "scratchpad" ? studio.padPageId : studio.activeChapterId;
  const chapter = useRef(open);
  chapter.current = open;
  useEffect(() => aimPageDictation(() => chapter.current), []);
  // Dictation belongs to the writing page: leaving it, or closing the book, stops it.
  const writing = (studio.view === "manuscript" || studio.view === "scratchpad" || padBeside()) && !!studio.project;
  useEffect(() => {
    if (on && !writing) stopPageDictation();
  }, [on, writing]);
  if (!on) return null;
  return (
    <div className="page-dictation" role="region" aria-label={t("Dictation")}>
      <DictateButton onToggle={stopPageDictation} what={open === studio.padPageId ? t("to this page") : t("into the chapter")} />
      <DictationStatus />
    </div>
  );
}
