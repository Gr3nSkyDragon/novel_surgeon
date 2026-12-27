import { expect, it } from "vitest";
import { outlineOf } from "./points";
import { findRows } from "./rows";
import { tidy } from "./tidy";

const nested = (...rows: [number, string][]) => rows.map(([depth, text]) => `${"    ".repeat(depth)}- ${text}`).join("\n");

it("nests by numbers and letters, whatever the indents", () => {
  expect(outlineOf("1. The harbor\na. Maren counts the boats\nb. Tobin lies\ni. he was seen\nii. his coat is wet\n2. The storm\na. Rope breaks")).toBe(
    nested([0, "The harbor"], [1, "Maren counts the boats"], [1, "Tobin lies"], [2, "he was seen"], [2, "his coat is wet"], [0, "The storm"], [1, "Rope breaks"]),
  );
  // The ninth letter is not a Roman one.
  expect(outlineOf("1. A\nh. eight\ni. nine\nj. ten")).toBe(nested([0, "A"], [1, "eight"], [1, "nine"], [1, "ten"]));
});

it("nests by the reader's own indents, corners and arrows", () => {
  expect(outlineOf(tidy("- Orsival sails at first light\n  L nobody waves\n  \\ the crew know what he did to\n    the last captain\n- Maren follows\n  └ who taught her to sail?\n  →Tobin\n- Fog"))).toBe(
    nested([0, "Orsival sails at first light"], [1, "nobody waves"], [1, "the crew know what he did to the last captain"], [0, "Maren follows"], [1, "who taught her to sail?"], [2, "Tobin"], [0, "Fog"]),
  );
});

it("nests by where the lines start on the page when the reader doesn't say", () => {
  const words = ["The Lantern Keepers meet under the customs house", "who called them there?", "Orsival arrives late", "Maren finds the brass key in the wall", "it opens nothing in the house", "try the lamp house"];
  const depths = [0, 1, 1, 0, 1, 2];
  // A page of blots in place of letters, with a shadow, ruled lines between the rows, and a slight tilt.
  const [width, height] = [640, 500];
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const level = y - 40 + (x - width / 2) * 0.02;
      const row = Math.floor(level / 60);
      const down = level - row * 60;
      const left = 40 + (depths[row] ?? 0) * 45;
      const wide = (words[row]?.length ?? 0) * 9;
      const inked = down > 10 && down < 32 && x > left && x < left + wide && Math.floor(x / 3) % 3 === 0;
      const ruled = down >= 46 && down < 47.5;
      const shade = (inked ? 0.35 : ruled ? 0.7 : 1) * (x > 400 ? 150 : 225);
      data.set([shade, shade, shade, 255], (y * width + x) * 4);
    }
  }
  const rows = findRows({ data, width, height } as Parameters<typeof findRows>[0]);
  expect(rows).toHaveLength(6);
  expect(outlineOf(words.map((line) => `- ${line}`).join("\n"), rows)).toBe(nested(...words.map((text, index): [number, string] => [depths[index], text])));
});

it("leaves prose at one level", () => {
  expect(outlineOf("The lamps went out along the quay.\n\nNobody spoke.")).toBe(nested([0, "The lamps went out along the quay."], [0, "Nobody spoke."]));
  expect(outlineOf("")).toBe("");
});
