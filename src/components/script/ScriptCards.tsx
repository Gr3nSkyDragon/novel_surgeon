import { t } from "../../i18n";
import { useEffect, useRef, useState } from "react";
import type { ScriptScene } from "../../model/screenplay";
import { eighthsText } from "../../model/scriptPages";
import { lendTyping } from "../../state/caret";
import { PlusIcon, TrashIcon } from "../Icons";
import { useDragScroll } from "../dragScroll";
import { insertBefore, placeAt, useDragSlide } from "../dragSlide";
import type { ScriptSession } from "./session";

/** The script as index cards: move a card and its scene moves. */
export function ScriptCards({ session, scenes, lengths, omitted, onOpen, onMove, onRemove }: { session: ScriptSession; scenes: ScriptScene[]; lengths: number[]; omitted: string[]; onOpen: (index: number) => void; onMove: (from: number, before: number) => void; onRemove: (index: number) => void }) {
  const page = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const slide = useDragSlide<number>(list, (_, place, from) => onMove(from, insertBefore(place, from)));
  useDragScroll(page, !!slide.drag);
  const [fresh, setFresh] = useState<number | null>(null);
  return (
    <div ref={page} className="script-cards-page">
      <ol ref={list} className="script-cards" {...slide.area} onDragOver={(event) => slide.over(event, placeAt(event.currentTarget, ".script-card:not(.add)", event, "grid"))}>
        {slide.fill(scenes, (scene) => String(scenes.indexOf(scene)), slide.drag?.spot, (scene, index) => (
          <li key={index} className={`script-card${slide.away(String(index))}`} data-slide="" draggable onDragStart={(event) => (event.dataTransfer.setData("text/plain", scene.heading), slide.start(event, String(index), index))} onDragEnd={slide.cancel}>
            <header>
              <span className="scene-number">{index + 1}</span>
              <Field key={`h-${scene.heading}`} label={t("Heading of Scene {index}", { index: index + 1 })} value={scene.heading} focus={fresh === index} onDone={(heading) => session.setHeading(index, heading)} />
              <span className="scene-length" title={t("Eighths of a page")}>{eighthsText(lengths[index])}</span>
            </header>
            <Field key={`n-${scene.at}-${scene.note}`} label={t("Notes for Scene {index}", { index: index + 1 })} value={scene.note} placeholder={t("What happens here?")} tall onDone={(note) => session.setNote(index, note)} />
            <footer>
              <span className="card-cast" title={scene.cast.join(", ")}>{scene.cast.join(", ")}</span>
              <button type="button" className="link-button small" onClick={() => onOpen(index)}>{t("Write")}</button>
              <button type="button" className="icon-button" aria-label={t("Delete Scene {index}", { index: index + 1 })} onClick={() => onRemove(index)}><TrashIcon size={14} /></button>
            </footer>
          </li>
        ), "li")}
        <li className="script-card add" data-slide="">
          <button type="button" onClick={() => { setFresh(scenes.length); session.addScene(); }}>
            <PlusIcon /> {scenes.length ? t("Add a Card") : t("Start with a Card")}
          </button>
        </li>
      </ol>
      {omitted.length > 0 && (
        <details className="script-omitted">
          <summary>{t("Text the imported script had set aside")}</summary>
          {omitted.map((text, index) => <pre key={index}>{text}</pre>)}
        </details>
      )}
    </div>
  );
}

/** Typing here is one change to the script, made when the writer is done with the field. */
function Field({ label, value, placeholder, tall, focus, onDone }: { label: string; value: string; placeholder?: string; tall?: boolean; focus?: boolean; onDone: (value: string) => void }) {
  const [draft, setDraft] = useState(value);
  const now = useRef({ draft, value, onDone });
  now.current = { draft, value, onDone };
  const done = useRef(() => {
    const { draft: words, value: before, onDone: finish } = now.current;
    if (words.trim() !== before.trim()) finish(words.trim());
  });
  useEffect(() => {
    const back = lendTyping(done.current);
    return () => {
      back();
      done.current();
    };
  }, []);
  const box = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focus) box.current?.select();
  }, [focus]);
  // A card can't be dragged by its words: that is how they are selected.
  const shared = { ref: box, "aria-label": label, placeholder, value: draft, draggable: true, onDragStart: (event: React.DragEvent) => { event.preventDefault(); event.stopPropagation(); }, onChange: (event: { target: { value: string } }) => setDraft(event.target.value), onBlur: () => done.current() };
  return tall ? <textarea rows={5} {...shared} /> : <input {...shared} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />;
}
