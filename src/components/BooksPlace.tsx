import { useEffect, useState } from "react";
import { folderChooser } from "../state/pdfSave";
import { useStudio } from "../state/studio";
import { booksFolder, moveBooks, planBooks, useBooks as openBooks, type BooksFolder, type BooksPlan } from "../storage/library";
import { Group } from "./controls";

const count = (books: number) => (books === 1 ? "1 book" : `${books} books`);

/** Settings > Books and backups: the folder every book is in, and moving them to another. */
export function BooksPlace() {
  const studio = useStudio();
  const [place, setPlace] = useState<BooksFolder | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  /** The folder picked, before anything is done with it. */
  const [plan, setPlan] = useState<(BooksPlan & { picked: string | null }) | null>(null);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(false);
  useEffect(() => {
    booksFolder().then(setPlace, () => setProblem("The books folder could not be read."));
  }, []);
  const tell = (reason: unknown) => setProblem(reason instanceof Error ? reason.message : "That folder could not be used.");
  const look = async (picked: string | null) => {
    setProblem("");
    setNote("");
    setPlan(null);
    try {
      setPlan({ ...(await planBooks(picked)), picked });
      setTyped(null);
    } catch (reason) {
      tell(reason);
    }
  };
  const pick = async () => {
    const ask = folderChooser();
    // A browser never says where a folder is, so there it has to be typed.
    if (!ask) return setTyped("");
    const folder = await ask("Choose where your books are kept");
    if (folder) await look(folder);
  };
  const moves = !!plan && !plan.library && !!place?.found;
  const go = async () => {
    if (!plan) return;
    setProblem("");
    setWorking(true);
    try {
      if (!(await studio.saveAll())) return;
      if (moves) {
        const { left, ...now } = await moveBooks(plan.picked);
        setPlace(now);
        setNote(left ? `Moved. A spare copy is still in ${left}, because a file there is in use.` : "Moved.");
        studio.refreshProjects();
      } else {
        await openBooks(plan.picked);
        // Other books, with settings of their own: start again with them.
        window.location.reload();
      }
      setPlan(null);
    } catch (reason) {
      tell(reason);
    } finally {
      setWorking(false);
    }
  };
  return (
    <Group title="Where your books are kept">
      <p className="place">{place?.folder ?? ""}</p>
      {place && !place.found && (
        <p className="danger-text small" role="alert">
          Can’t reach that folder. Connect the drive, or choose the folder again.
        </p>
      )}
      {typed !== null && (
        <form
          className="row"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim()) void look(typed.trim());
          }}
        >
          <input autoFocus aria-label="Folder" placeholder="The folder’s full path" value={typed} onChange={(event) => setTyped(event.target.value)} />
          <button type="submit">Use this folder</button>
        </form>
      )}
      {plan ? (
        <>
          <p>
            {moves ? `Move ${plan.here ? count(plan.here) : "your books folder"} to ` : plan.library ? `Open the ${count(plan.there)} already in ` : "Start a new books folder in "}
            <span className="place">{plan.folder}</span>?
            {!moves && !!plan.here && ` The ${count(plan.here)} here will stay where ${plan.here === 1 ? "it is" : "they are"}.`}
          </p>
          <div className="row">
            <button type="button" className="primary" disabled={working} onClick={() => void go()}>
              {moves ? "Move" : plan.library ? "Open" : "Start"}
            </button>
            <button type="button" className="ghost" disabled={working} onClick={() => setPlan(null)}>
              Cancel
            </button>
          </div>
        </>
      ) : (
        <div className="row">
          <button type="button" onClick={() => void pick()}>
            Choose a folder
          </button>
          {place && !place.usual && (
            <button type="button" className="ghost" onClick={() => void look(null)}>
              Use Documents
            </button>
          )}
        </div>
      )}
      {problem && (
        <p className="danger-text small" role="alert">
          {problem}
        </p>
      )}
      <p className="muted small" role="status">
        {working ? "Moving your books. Keep the app open." : note}
      </p>
    </Group>
  );
}
