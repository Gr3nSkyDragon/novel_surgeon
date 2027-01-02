import { t, tn, tx } from "../../src/i18n";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { byName, type Entry, type EntryKind } from "../../src/model/bible";
import { bookBeats, sceneName, type SceneCard } from "../../src/model/corkboard";
import { SCENE_LINKS, SCENE_MARKS, SCENE_STATUSES, STATUS_HEX, sceneEntries, sceneLine, setScene } from "../../src/model/scenes";
import { SETUP_KINDS, TWIST, addSetup, placedSetups, removeSetup, setupKind, setupName, twistsFor, updateSetup, type PlacedSetup, type SetupKind } from "../../src/model/setups";
import { TIME_LABELS, customLabels, timeLabelColor, timeLabelName } from "../../src/model/timeLabels";
import type { Project, SceneDetails } from "../../src/model/types";
import { Fill, type Ear } from "./BibleScreen";
import { Icon } from "./Icon";
import { addScene, cardsOf, changeScene, introduce, people, places, setBeatText, shiftScene, withCast, type Spot } from "./model/scenes";
import type { Doc, WriteDoc } from "./store";
import type { Voice } from "./VoiceBar";
import { usePartial } from "./voice/dictation";

type Change = (doc: Doc, key?: string) => void;
type Props = { doc: WriteDoc; docs: Doc[]; change: Change; voice: Voice; /** Opens a scene's words. */ onWrite: (spot: Spot) => void; onClose: () => void };

/** The book as cards, one to a scene: what happens, who is there, and how far along it is. The desktop's own code does the changing. */
export function ScenesScreen({ doc, docs, change, voice, onWrite, onClose }: Props) {
  const [part, setPart] = useState<"scenes" | "setups">("scenes");
  const [open, setOpen] = useState<Spot | null>(null);
  const [status, setStatus] = useState("");
  const [tapped, setTapped] = useState("");
  const page = useRef<HTMLDivElement>(null);
  const partial = usePartial();
  const book = withCast(doc, docs);
  const list = cardsOf(doc);
  const card = open && (list.find((chapter) => chapter.id === open.chapterId)?.cards.find((item) => item.index === open.index) ?? null);
  const setups = placedSetups(doc.project);
  const show = (spot: Spot | null) => {
    setOpen(spot);
    setTapped("");
    page.current?.scrollTo(0, 0);
  };
  const add = (chapterId: string, text = "") => {
    const made = addScene(doc, chapterId, text);
    change(made.book);
    return made.spot;
  };
  const listing = !card && part === "scenes";
  const quiet = !card && part === "setups" && !setups.length;

  useLayoutEffect(() => {
    // On the cards there is no field to write in, so words said there are a new scene in the open chapter.
    if (listing) voice.current = { hear: (text) => void (text.trim() && list.some((chapter) => chapter.id === doc.at) && add(doc.at, text.replace(/\s+/g, " ").trim())) };
    if (quiet) voice.current = { hear: () => {} };
    if (tapped && !document.getElementById(tapped)) setTapped("");
  });

  // The phone's Back button, which arrives as Escape, goes back a step.
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("[role=dialog]")) return;
      event.preventDefault();
      if (card) show(null);
      else onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [!card, onClose]);

  const ear = (first: string): Ear => ({ voice, at: tapped || first, tap: setTapped });
  const heading = (setup: PlacedSetup) => setup.setup.kind === "twist" && !setup.setup.to ? t("Revealed here") : ({ open: setupKind(setup.setup).waiting, elsewhere: t("Paid off in another book"), gone: t("Its payoff was cut"), early: t("Paid off before it is set up"), paid: t("Paid off") })[setup.state];
  return (
    <div className="bible scenes" ref={page}>
      {card ? (
        <ScenePage key={`${card.chapterId} ${card.beat?.id ?? card.index}`} card={card} doc={doc} docs={docs} book={book} setups={setups} change={change} ear={ear("scene-text")} onShow={show} onWrite={onWrite} />
      ) : (
        <>
          <div className="entry-head">
            <button type="button" className="back" onClick={onClose}><Icon name="back" />{" "}{t("Write")}</button>
          </div>
          <div className="choice" role="group" aria-label={t("Scenes or Setups")}>
            <button type="button" aria-pressed={part === "scenes"} onClick={() => setPart("scenes")}>{t("Scenes")}</button>
            <button type="button" aria-pressed={part === "setups"} onClick={() => setPart("setups")}>{t("Setups and Payoffs")}</button>
          </div>
          {part === "scenes" ? (
            <>
              <label className="fill">
                <span>{t("Show")}</span>
                <select value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">{t("Every Scene")}</option>
                  {SCENE_STATUSES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  <option value="none">{t("No status yet")}</option>
                </select>
              </label>
              {list.map((chapter) => {
                const cards = chapter.cards.filter((item) => !status || (item.beat?.scene?.status ?? "none") === status);
                if (status && !cards.length) return null;
                return (
                  <section key={chapter.id}>
                    <h3>{chapter.title || t("Untitled Chapter")}</h3>
                    <ul className="cards">
                      {cards.map((item) => (
                        <li key={item.beat?.id ?? item.index}>
                          <button type="button" style={{ borderLeftColor: item.beat?.scene?.status && STATUS_HEX[item.beat.scene.status] }} onClick={() => show(item)}>
                            {titleOf(item)}
                            {item.beat?.scene?.label && <small className="time-label" style={{ color: timeLabelColor(item.beat.scene.label) }}>{timeLabelName(item.beat.scene.label)}</small>}
                            {item.beat && sceneLine(book, item.beat) && <small>{sceneLine(book, item.beat)}</small>}
                            <small>{item.words ? tn(item.words, "{words} word", "{words} words", { words: item.words.toLocaleString() }) : t("Not written yet")}</small>
                          </button>
                        </li>
                      ))}
                      {partial && chapter.id === doc.at && !status && <li className="hearing">{partial}</li>}
                    </ul>
                    {!status && <button type="button" className="add" onClick={() => show(add(chapter.id))}><Icon name="plus" />{" "}{t("Add a Scene")}</button>}
                  </section>
                );
              })}
            </>
          ) : setups.length ? (
            setups.map((item, index) => (
              <section key={item.setup.id}>
                <h3>{sceneName(doc.project, item.from)}</h3>
                <p className="away">{heading(item)}</p>
                <SetupFields item={item} doc={doc} change={change} ear={ear(`setup-${setups[0].setup.id}`)} label={t("Setup {index}", { index: index + 1 })} />
              </section>
            ))
          ) : (
            <p className="away">{t("Add one from a scene’s page.")}</p>
          )}
        </>
      )}
    </div>
  );
}

const titleOf = (card: SceneCard) => card.beat?.text.trim() || card.opening || t("Scene {index}", { index: card.index + 1 });

type PageProps = { card: SceneCard; doc: WriteDoc; docs: Doc[]; book: Project; setups: PlacedSetup[]; change: Change; ear: Ear; onShow: (spot: Spot | null) => void; onWrite: (spot: Spot) => void };

function ScenePage({ card, doc, docs, book, setups, change, ear, onShow, onWrite }: PageProps) {
  const { beat } = card;
  const spot = { chapterId: card.chapterId, index: card.index };
  const id = beat?.id ?? "";
  const { pov, place, cast } = beat ? sceneEntries(book, beat) : { pov: undefined, place: undefined, cast: [] };
  const patch = (part: Partial<SceneDetails>, key = "") => change(changeScene(doc, spot, (project, beatId) => setScene(project, spot.chapterId, beatId, part)), key && `${key}:${id}`);
  const marks = beat?.scene?.marks ?? [];
  const planted = setups.filter((item) => item.setup.from === id);
  const paid = setups.filter((item) => item.to?.beat.id === id && item.setup.from !== id);
  const waiting = setups.filter((item) => item.state === "open" && item.setup.from !== id);
  const move = (by: -1 | 1) => {
    const moved = shiftScene(doc, spot, by);
    if (!moved) return;
    change(moved.book);
    onShow(moved.spot);
  };
  return (
    <>
      <div className="entry-head">
        <button type="button" className="back" onClick={() => onShow(null)}><Icon name="back" />{" "}{t("Scenes")}</button>
        <span>
          <button type="button" className="icon" aria-label={t("Move This Scene Up")} disabled={!shiftScene(doc, spot, -1)} onClick={() => move(-1)}><Icon name="up" /></button>
          <button type="button" className="icon" aria-label={t("Move This Scene Down")} disabled={!shiftScene(doc, spot, 1)} onClick={() => move(1)}><Icon name="down" /></button>
        </span>
      </div>
      <p className="away">{doc.project.chapters.find((chapter) => chapter.id === spot.chapterId)?.title || t("Untitled Chapter")}{tx(", scene {index}", { index: spot.index + 1 })}</p>
      <Fill id="scene-text" big label={t("What happens")} value={beat?.text ?? ""} ear={ear} onWrite={(text) => change(changeScene(doc, spot, (project, beatId) => setBeatText(project, beatId, text.replace(/\s*\n\s*/g, " "))), `beat:${id}`)} />
      {card.opening && <p className="opening">“{card.opening}”</p>}
      <button type="button" className="add" onClick={() => onWrite(spot)}><Icon name="edit" /> {card.words ? t("Go to Its Words") : t("Go to Its Chapter")}</button>
      <div className="fill">
        <span className="fill-label">{t("How Far Along")}</span>
        <div className="choice" role="group" aria-label={t("How Far Along")}>
          {SCENE_STATUSES.map((item) => <button key={item.id} type="button" aria-pressed={beat?.scene?.status === item.id} onClick={() => patch({ status: beat?.scene?.status === item.id ? undefined : item.id })}>{item.label}</button>)}
        </div>
      </div>
      <Pick label={t("Point of View")} none={t("No one yet")} kind="character" chosen={pov} options={people(book)} doc={doc} docs={docs} change={change} onPick={(entry) => patch({ pov: entry })} />
      <Pick label={t("Place")} none={t("Nowhere yet")} kind="place" chosen={place} options={places(book)} doc={doc} docs={docs} change={change} onPick={(entry) => patch({ place: entry })} />
      <div className="fill">
        <span className="fill-label">{t("Who Else Is There")}</span>
        <div className="chips" role="group" aria-label={t("Who Else Is There")}>
          {people(book).filter((entry) => entry.id !== pov?.id).map((entry) => {
            const here = cast.some((item) => item.id === entry.id);
            return <button key={entry.id} type="button" aria-pressed={here} onClick={() => patch({ cast: here ? cast.filter((item) => item.id !== entry.id).map((item) => item.id) : [...cast.map((item) => item.id), entry.id] })}>{nameOf(entry)}</button>;
          })}
          {!people(book).some((entry) => entry.id !== pov?.id) && <p className="away">{t("Characters from the Story Bible show here.")}</p>}
        </div>
      </div>
      <Fill id="scene-when" label={t("When")} placeholder={t("Day 3, dawn")} value={beat?.scene?.when ?? ""} ear={ear} onWrite={(when) => patch({ when }, "when")} />
      <label className="fill">
        <span>{t("Out of Order")}</span>
        <select value={beat?.scene?.label ?? ""} onChange={(event) => patch({ label: event.target.value || undefined })}>
          <option value="">{t("No")}</option>
          {[...TIME_LABELS.map((item) => item.id), ...customLabels(doc.project)].map((label) => <option key={label} value={label}>{timeLabelName(label)}</option>)}
        </select>
      </label>
      {bookBeats(doc.project)[0]?.beat.id !== id && (
        <div className="fill">
          <span className="fill-label">{t("Follows the Last Scene With")}</span>
          <div className="choice" role="group" aria-label={t("Follows the Last Scene With")}>
            {SCENE_LINKS.map((item) => <button key={item.id} type="button" aria-pressed={beat?.scene?.link === item.id} onClick={() => patch({ link: beat?.scene?.link === item.id ? undefined : item.id })}>{item.label}</button>)}
          </div>
        </div>
      )}
      <div className="fill">
        <span className="fill-label">{t("Marks")}</span>
        <div className="chips" role="group" aria-label={t("Marks")}>
          {SCENE_MARKS.map((item) => {
            const on = marks.includes(item.id);
            return <button key={item.id} type="button" aria-pressed={on} onClick={() => patch({ marks: on ? marks.filter((mark) => mark !== item.id) : [...marks, item.id] })}>{item.label}</button>;
          })}
        </div>
      </div>
      {marks.includes("irony") && <Fill id="scene-irony" label={t("What the reader knows and a character doesn’t")} value={beat?.scene?.irony ?? ""} ear={ear} onWrite={(irony) => patch({ irony }, "irony")} />}
      <h3>{t("Setups and Payoffs")}</h3>
      {planted.map((item) => <SetupFields key={item.setup.id} item={item} doc={doc} change={change} ear={ear} label={t("Set Up Here")} />)}
      {paid.map(({ setup }) => (
        <div key={setup.id} className="setup">
          <p className="paid">
            <span>{setupKind(setup).paid} “{setupName(setup)}”</span>
            <button type="button" className="icon" aria-label={t("Not in This Scene")} onClick={() => change({ ...doc, project: updateSetup(doc.project, setup.id, { to: null }) })}><Icon name="close" /></button>
          </p>
          {!setup.twist && <Changes setup={setup} doc={doc} change={change} ear={ear} />}
        </div>
      ))}
      <button type="button" className="add" onClick={() => change(changeScene(doc, spot, (project, beatId) => addSetup(project, beatId).project))}><Icon name="plus" />{" "}{t("Set Something Up Here")}</button>
      {waiting.length > 0 && (
        <label className="fill">
          <span>{t("Pay Something Off Here")}</span>
          <select value="" onChange={(event) => event.target.value && change(changeScene(doc, spot, (project, beatId) => updateSetup(project, event.target.value, { to: beatId })))}>
            <option value="">{t("Choose a Setup")}</option>
            {waiting.map(({ setup }) => <option key={setup.id} value={setup.id}>{setupName(setup)}</option>)}
          </select>
        </label>
      )}
    </>
  );
}

const nameOf = (entry: Entry) => entry.name.trim() || t("Unnamed");

/** One Story Bible entry, or a new one by name. */
function Pick({ label, none, kind, chosen, options, doc, docs, change, onPick }: { label: string; none: string; kind: EntryKind; chosen?: Entry; options: Entry[]; doc: WriteDoc; docs: Doc[]; change: Change; onPick: (id: string | undefined) => void }) {
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  /** Made, and waiting to be chosen once the page has it. */
  const [made, setMade] = useState("");
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!made) return;
    pick.current(made);
    setMade("");
  }, [made]);
  if (naming) {
    return (
      <form className="new-field" onSubmit={(event) => {
        event.preventDefault();
        setNaming(false);
        if (!name.trim()) return;
        const { doc: next, id } = introduce(doc, docs, kind, name.trim());
        change(next);
        setMade(id);
        setName("");
      }}>
        <input autoFocus aria-label={t("New {kind}", { kind })} placeholder={kind === "place" ? t("Name the place") : t("Name the character")} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} />
        <button type="submit">{t("Add")}</button>
      </form>
    );
  }
  return (
    <label className="fill">
      <span>{label}</span>
      <select value={chosen?.id ?? ""} onChange={(event) => (event.target.value === "+" ? setNaming(true) : onPick(event.target.value || undefined))}>
        <option value="">{none}</option>
        {[...options, ...(chosen && !options.includes(chosen) ? [chosen] : [])].sort(byName).map((entry) => <option key={entry.id} value={entry.id}>{nameOf(entry)}</option>)}
        <option value="+">{kind === "place" ? t("A new place…") : t("A new character…")}</option>
      </select>
    </label>
  );
}

function Changes({ setup, doc, change, ear }: { setup: PlacedSetup["setup"]; doc: WriteDoc; change: Change; ear: Ear }) {
  return <Fill id={`setup-changes-${setup.id}`} label={t("What changes because of this?")} value={setup.changes ?? ""} ear={ear} onWrite={(changes) => change({ ...doc, project: updateSetup(doc.project, setup.id, { changes }) }, `setup-changes:${setup.id}`)} />;
}

function SetupFields({ item: { setup, state }, doc, change, ear, label }: { item: PlacedSetup; doc: WriteDoc; change: Change; ear: Ear; label: string }) {
  const kind = setupKind(setup);
  const twists = twistsFor(doc.project, setup);
  return (
    <div className="setup">
      <div className="theme">
        <Fill id={`setup-${setup.id}`} label={label} placeholder={kind.example} value={setup.text} ear={ear} onWrite={(text) => change({ ...doc, project: updateSetup(doc.project, setup.id, { text }) }, `setup:${setup.id}`)} />
        <button type="button" className="icon" aria-label={t("Remove the setup {text}", { text: setup.text })} onClick={() => change({ ...doc, project: removeSetup(doc.project, setup.id) })}><Icon name="trash" /></button>
      </div>
      <label className="fill">
        <span>{t("Type")}</span>
        <select value={kind.id} onChange={(event) => change({ ...doc, project: updateSetup(doc.project, setup.id, { kind: event.target.value as SetupKind | "setup" }) })}>
          {SETUP_KINDS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>
      <label className="fill">
        <span>{kind.id === "twist" ? t("Revealed In") : t("Pays Off In")}</span>
        <select value={setup.twist ? `${TWIST}${setup.twist}` : state === "gone" || state === "elsewhere" ? "" : (setup.to ?? "")} onChange={({ target: { value } }) => change({ ...doc, project: updateSetup(doc.project, setup.id, value.startsWith(TWIST) ? { twist: value.slice(TWIST.length) } : { to: value || null }) })}>
          <option value="">{state === "gone" ? t("A Scene That Was Cut") : state === "elsewhere" ? t("Another Book") : kind.id === "twist" ? t("This Scene") : t("Not Yet")}</option>
          {twists.length > 0 && <optgroup label={t("Twists")}>{twists.map((twist) => <option key={twist.id} value={`${TWIST}${twist.id}`}>{setupName(twist)}</option>)}</optgroup>}
          {bookBeats(doc.project).filter((scene) => scene.beat.id !== setup.from).map((scene) => <option key={scene.beat.id} value={scene.beat.id}>{sceneName(doc.project, scene)}</option>)}
        </select>
      </label>
      {(state === "paid" || state === "elsewhere") && !setup.twist && <Changes setup={setup} doc={doc} change={change} ear={ear} />}
    </div>
  );
}
