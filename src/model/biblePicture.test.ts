import { expect, it } from "vitest";
import { addEntry, addImages, bible, biblePictures, bookPictures, parseBible, removeImage, updateEntry } from "./bible";
import { bringHome, marksOf } from "./phone";
import { createSample } from "./sample";

const [one, two] = ["1", "2"].map((digit) => `assets/${digit.repeat(24)}.jpg`);
const { project, texts } = createSample();
const { project: book, id } = addEntry(project, "character", "Mara");
const picture = (copy: typeof book) => bible(copy).entries.find((entry) => entry.id === id)!.picture;
const home = (desk: typeof book, phone: typeof book, seen: typeof book) => bringHome({ project: desk, texts }, { project: { ...phone, phone: { base: marksOf({ project: seen, texts }) } }, texts }).project;

it("is kept with a character, and only if it names a picture in the book", () => {
  const pictured = updateEntry(book, id, { picture: one });
  expect(parseBible(JSON.parse(JSON.stringify(pictured.bible)), [])!.entries.find((entry) => entry.id === id)!.picture).toBe(one);
  expect(parseBible({ entries: [{ id: "a", kind: "character", picture: "../../x.jpg" }] }, [])!.entries[0].picture).toBeUndefined();
  expect(bookPictures(pictured)).toContain(one);
  expect(picture(updateEntry(pictured, id, { picture: undefined }))).toBeUndefined();
});

it("comes home from the phone, and is not lost to a phone that knows nothing of it", () => {
  const pictured = updateEntry(book, id, { picture: one });
  expect(picture(home(book, pictured, book))).toBe(one);
  expect(picture(home(pictured, updateEntry(book, id, { picture: two }), pictured))).toBe(two);
  expect(picture(home(pictured, book, pictured))).toBeUndefined();
  // Changed in both places: this one stands.
  expect(picture(home(pictured, updateEntry(book, id, { picture: two }), book))).toBe(one);
  // An older phone app drops the field, from its marks too.
  expect(picture(home(pictured, book, book))).toBe(one);
});

it("keeps a picture on any kind of entry, and when the kind changes", () => {
  const pictured = updateEntry(updateEntry(book, id, { picture: one }), id, { kind: "place" });
  expect(picture(pictured)).toBe(one);
  expect(parseBible(JSON.parse(JSON.stringify(pictured.bible)), [])!.entries.find((entry) => entry.id === id)!.picture).toBe(one);
});

it("keeps reference images on entries and the Overview, each once", () => {
  const full = addImages(addImages(book, id, [one, two, one]), null, [two]);
  const read = parseBible(JSON.parse(JSON.stringify(full.bible)), [])!;
  expect(read.entries.find((entry) => entry.id === id)!.images).toEqual([one, two]);
  expect(read.images).toEqual([two]);
  expect(biblePictures(read)).toEqual({ main: [], references: [two, one] });
  expect(parseBible({ images: [one, "https://x/y.jpg", 4] }, [])!.images).toEqual([one]);
  expect(removeImage(full, null, two).bible!.images).toBeUndefined();
});

it("brings reference images home one by one", () => {
  const images = (copy: typeof book, at: string | null = id) => (at ? bible(copy).entries.find((entry) => entry.id === at)! : bible(copy)).images ?? [];
  const three = `assets/${"3".repeat(24)}.jpg`;
  const seen = addImages(addImages(book, id, [one]), null, [one]);
  // One taken off and one put on over there, another put on here.
  const phone = addImages(removeImage(seen, id, one), id, [two]);
  expect(images(home(addImages(seen, id, [three]), phone, seen))).toEqual([three, two]);
  expect(images(home(seen, addImages(seen, null, [two]), seen), null)).toEqual([one, two]);
  // A phone that knows nothing of them takes none away.
  expect(images(home(seen, book, book))).toEqual([one]);
});
