import { expect, it } from "vitest";
import { addEntry, bible, bookPictures, parseBible, updateEntry } from "./bible";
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
