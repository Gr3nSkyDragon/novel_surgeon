import { describe, expect, it } from "vitest";
import { chooseSettings } from "./keptSettings";

const KEY = "novel-surgeon.appearance";

describe("settings kept beside the books", () => {
  it("brings them back when an update emptied the window", () => {
    expect(chooseSettings({ savedAt: 5, values: { [KEY]: '{"desk":"ink"}' } }, {}, 0)).toEqual({ put: { [KEY]: '{"desk":"ink"}' }, push: false });
  });

  it("copies the window's settings out the first time", () => {
    expect(chooseSettings({}, { [KEY]: "{}" }, 0)).toEqual({ put: {}, push: true });
  });

  it("keeps changes the copy never got", () => {
    expect(chooseSettings({ savedAt: 5, values: { [KEY]: "old" } }, { [KEY]: "new" }, 9)).toEqual({ put: {}, push: true });
  });

  it("ignores keys it does not keep", () => {
    expect(chooseSettings({ savedAt: 5, values: { "novel-surgeon.dictation-ready": "yes" } }, {}, 0)).toEqual({ put: {}, push: false });
  });
});
