import { t, tn } from "../../src/i18n";
import { biblePictures } from "../../src/model/bible";
import { unpackBook } from "../../src/storage/bookFile";
import { Sheet } from "./App";
import { ownPictures } from "./pictures";

/** What a desktop book's Story Bible has that this phone does not: how many pictures, and how big. `main` is the one at the top of each page. */
export type Offer = { main: Pile; references: Pile };
type Pile = { paths: string[]; bytes: number };
export type Choice = "all" | "main" | "none";

/** Null when there is nothing to ask about. A file that is no book says so when it is opened. */
export async function picturesOffered(file: Blob): Promise<Offer | null> {
  const book = await unpackBook(await file.arrayBuffer()).catch(() => null);
  if (!book) return null;
  const { main, references } = biblePictures(book.project.bible);
  // A picture on a board comes with the board whatever is said here.
  const here = new Set([...book.project.boards.flatMap((board) => board.nodes.flatMap((node) => node.image ?? [])), ...(await ownPictures([...main, ...references])).map(({ path }) => path)]);
  const sizes = new Map(book.files.map(({ path, bytes }) => [path, bytes.length]));
  const pile = (paths: string[]): Pile => {
    const found = paths.filter((path) => !here.has(path) && sizes.has(path));
    return { paths: found, bytes: found.reduce((sum, path) => sum + sizes.get(path)!, 0) };
  };
  const offer = { main: pile(main), references: pile(references.filter((path) => !main.includes(path))) };
  return offer.main.paths.length || offer.references.paths.length ? offer : null;
}

/** The file without the pictures turned down. Its pages still name them, so the desktop keeps them. */
export async function withChoice(file: File, offer: Offer, choice: Choice): Promise<File> {
  const drop = [...(choice === "none" ? offer.main.paths : []), ...(choice === "all" ? [] : offer.references.paths)];
  if (!drop.length) return file;
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const names = Object.keys(zip.files).filter((name) => drop.some((path) => name === path || name.endsWith(`/${path}`)));
  for (const name of names) zip.remove(name);
  return new File([await zip.generateAsync({ type: "blob", compression: "DEFLATE" })], file.name, { type: file.type });
}

const size = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(1)} MB`);
const many = ({ paths: { length }, bytes }: Pile) => tn(length, "{length} picture, {size}", "{length} pictures, {size}", { length, size: size(bytes) });

/** Only offers what the book has. */
export function PicturesSheet({ offer: { main, references }, onChoose, onClose }: { offer: Offer; onChoose: (choice: Choice) => void; onClose: () => void }) {
  const both = main.paths.length > 0 && references.paths.length > 0;
  const total = { paths: [...main.paths, ...references.paths], bytes: main.bytes + references.bytes };
  return (
    <Sheet title={t("Bring in Story Bible pictures?")} onClose={onClose}>
      <div className="options">
        <button type="button" onClick={() => onChoose("all")}>
          {both ? t("All Pictures") : main.paths.length ? t("Main Pictures") : t("Reference Images")}
          <small>{many(total)}</small>
        </button>
        {both && (
          <button type="button" onClick={() => onChoose("main")}>
            {t("Main Pictures Only")}
            <small>{t("The one at the top of each page. {many}", { many: many(main) })}</small>
          </button>
        )}
        <button type="button" onClick={() => onChoose("none")}>
          {t("No Pictures")}
          <small>{t("They stay on the desktop.")}</small>
        </button>
      </div>
    </Sheet>
  );
}
