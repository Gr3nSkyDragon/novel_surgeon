import { expect, it } from "vitest";
import { flatSize, flatten, placeIn, sound, turned, wholeOf, type Corners } from "./shape";
import { findPage } from "./find";
import { joinLines } from "./lines";
import { applyFix, nameFixes, tidy } from "./tidy";

const tilted: Corners = [{ x: 10, y: 20 }, { x: 90, y: 5 }, { x: 100, y: 130 }, { x: 0, y: 110 }];

it("finds each corner of a tilted page, and knows its order", () => {
  const place = placeIn(tilted);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([across, down], index) => {
    expect(place(across, down).x).toBeCloseTo(tilted[index].x);
    expect(place(across, down).y).toBeCloseTo(tilted[index].y);
  });
  expect(sound(tilted)).toBe(true);
  expect(sound([tilted[1], tilted[0], tilted[2], tilted[3]])).toBe(false);
  expect(sound([{ x: 80, y: 100 }, tilted[1], tilted[2], tilted[3]])).toBe(false);
});

it("turns the corners with the photo, back to the start after four", () => {
  expect(turned(wholeOf(40, 30), 30)).toEqual(wholeOf(30, 40));
  expect([30, 40, 30, 40].reduce(turned, wholeOf(40, 30) as Corners)).toEqual(wholeOf(40, 30));
  expect(flatSize(wholeOf(4000, 3000), 1600)).toEqual({ width: 1600, height: 1200 });
  expect(flatSize(wholeOf(400, 300), 1600)).toEqual({ width: 400, height: 300 });
});

it("leaves a page that is already flat as it was, and cuts out a part", () => {
  const data = Uint8ClampedArray.from({ length: 4 * 4 * 4 }, (_, index) => (index % 4 === 3 ? 255 : index * 3));
  const photo = { data, width: 4, height: 4 };
  expect(flatten(photo, wholeOf(4, 4), photo).data).toEqual(data);
  const part = flatten(photo, [{ x: 2, y: 2 }, { x: 4, y: 2 }, { x: 4, y: 4 }, { x: 2, y: 4 }], { width: 2, height: 2 });
  expect([...part.data.slice(0, 4)]).toEqual([...data.slice(40, 44)]);
});

it("takes out what the notebook printed, and nothing written", () => {
  expect(tidy("DATE: Part. 2\n\n- The ship\n12\n1066\n\n\n- Sails\n\n14\n\n勇敢坚毅真正之才智乃刚毅之志向")).toBe("Part. 2\n\n- The ship\n12\n1066\n\n- Sails");
  expect(tidy("- Tattoo reads 勇敢\n- Meets 3 thieves")).toBe("- Tattoo reads 勇敢\n- Meets 3 thieves");
  expect(tidy("勇敢坚毅")).toBe("勇敢坚毅");
  expect(tidy('He wrote " My September Love " ( 1956 ), it \'s fine. "Go" he said "now" (so)')).toBe('He wrote "My September Love" (1956), it\'s fine. "Go" he said "now" (so)');
});

it("offers the book's names for words a letter off", () => {
  const names = ["Orsival", "ThaeLor", "Wicken Tarrow", "Tom"];
  expect(nameFixes("- Orsiwal her crew\nThaelur, Wicken and Tim. Orsiwal's\nrelax", names)).toEqual([{ from: "Orsiwal", to: "Orsival" }, { from: "Thaelur", to: "ThaeLor" }]);
  expect(nameFixes("Marin", ["Maren", "Marlin"])).toEqual([]);
  expect(applyFix("Orsiwal, Orsiwal's Orsiwala", { from: "Orsiwal", to: "Orsival" })).toBe("Orsival, Orsival's Orsiwala");
});

/** A photo with paper where `paper` says, and rows of writing. `shade` is how light it is there. */
function photo(paper: (x: number, y: number) => boolean, shade: (x: number) => number = () => 1) {
  const [width, height] = [240, 320];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const word = y % 12 === 0 && x > 50 && x < 190 && x % 9 < 6 && y > 100 && y < 280;
      const color = paper(x, y) ? (word ? [60, 60, 70] : [235, 232, 220]) : [150, 95, 60];
      data.set([...color.map((part) => part * shade(x)), 255], (y * width + x) * 4);
    }
  }
  return { data, width, height };
}
const near = (found: Corners | null, wanted: number[][]) => wanted.forEach(([x, y], index) => expect(Math.hypot(found![index].x - x, found![index].y - y)).toBeLessThan(7));

it("snaps to the page, not to the next one or to a shadow", () => {
  const page = (x: number, y: number) => x > 30 + y / 20 && x < 212 && y > 80 && y < 300;
  const wanted = [[34, 80], [212, 80], [212, 300], [45, 300]];
  near(findPage(photo(page)), wanted);
  near(findPage(photo((x, y) => page(x, y) || (y < 72 && x > 34 && x < 212))), wanted);
  near(findPage(photo(page, (x) => (x < 120 ? 0.6 : 1))), wanted);
  expect(findPage(photo(() => true))).toBeNull();
  expect(findPage(photo(() => false))).toBeNull();
});

it("joins lines the paper broke, and leaves points, headings and paragraphs alone", () => {
  expect(joinLines("Part 2\n\n- The ships and all their captains arrive\nin search of the old harbor\n\n- Orsival and her crew weakened by storms\ndriven back\n\n- Allied with former rivals?")).toBe(
    "Part 2\n\n- The ships and all their captains arrive in search of the old harbor\n- Orsival and her crew weakened by storms driven back\n- Allied with former rivals?",
  );
  expect(joinLines("The lamps went out one after another along\nthe quay. Nobody spoke. Maren had the brass\nkey in her glove, and it was cold.\n\nBy morning the tide had taken the last of the\npost-\nboxes with it.")).toBe(
    "The lamps went out one after another along the quay. Nobody spoke. Maren had the brass key in her glove, and it was cold.\n\nBy morning the tide had taken the last of the post-boxes with it.",
  );
  expect(joinLines("1. First thing to do\n2. Second thing to do")).toBe("1. First thing to do\n2. Second thing to do");
  expect(joinLines("- The ships and all their captains arrive\nIn search of the harbor and the Old\nQuarter beyond it, where the lamps are\nWho do they leave in charge?")).toBe(
    "- The ships and all their captains arrive\nIn search of the harbor and the Old Quarter beyond it, where the lamps are\nWho do they leave in charge?",
  );
  expect(joinLines(tidy("- Storms drive them back\n  \\ seeks a harbor for their\n    own safety\n\n- Allied with rivals?"))).toBe("- Storms drive them back\n  └ seeks a harbor for their own safety\n- Allied with rivals?");
  // A reader that puts a space between all lines.
  expect(joinLines("She counted the stairs in the dark and\n\nlost count at nine.")).toBe("She counted the stairs in the dark and lost count at nine.");
  expect(joinLines("")).toBe("");
});
