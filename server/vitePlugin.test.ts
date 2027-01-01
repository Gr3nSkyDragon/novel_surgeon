import { expect, it } from "vitest";
import { fromAnotherSite } from "./vitePlugin.ts";

const host = "127.0.0.1:1420";

it("lets the desk change the books folder, and tools outside a browser", () => {
  expect(fromAnotherSite({ method: "POST", headers: { host, origin: `http://${host}`, "sec-fetch-site": "same-origin" } })).toBe(false);
  expect(fromAnotherSite({ method: "PUT", headers: { host } })).toBe(false);
  // Pictures in a saved page load from a frame that counts as another site.
  expect(fromAnotherSite({ method: "GET", headers: { host, "sec-fetch-site": "cross-site" } })).toBe(false);
});

it("refuses changes sent by another website", () => {
  for (const method of ["POST", "PUT", "DELETE"]) {
    expect(fromAnotherSite({ method, headers: { host, origin: "https://elsewhere.example" } })).toBe(true);
    expect(fromAnotherSite({ method, headers: { host, origin: "null" } })).toBe(true);
    expect(fromAnotherSite({ method, headers: { host, origin: "http://127.0.0.1:3000", "sec-fetch-site": "same-site" } })).toBe(true);
    expect(fromAnotherSite({ method, headers: { host, "sec-fetch-site": "cross-site" } })).toBe(true);
  }
});
