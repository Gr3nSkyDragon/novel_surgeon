import { expect, it } from "vitest";
import { askName, createMeeting, isMeeting, meet, type Exchange } from "./meet";
import { newKey, seal } from "./link";

const greet = () => crypto.getRandomValues(new Uint8Array(16));
const to = (answer: ReturnType<typeof createMeeting>): Exchange => async (message) => {
  const hello = greet();
  return { hello, data: await answer(message, hello) };
};

it("gives the phone the code once the person allows it, with one number on both screens", async () => {
  const seen: string[] = [];
  const desk = to(createMeeting({ name: "STUDY-PC", approve: async (number) => (seen.push(number), true), code: () => "the code" }));
  expect(await askName(desk)).toBe("STUDY-PC");
  expect(await meet(desk, (number) => seen.push(number))).toBe("the code");
  expect(seen[0]).toMatch(/^\d{3} \d{3}$/);
  expect(seen[1]).toBe(seen[0]);
});

it("gives nothing when the person says no", async () => {
  expect(await meet(to(createMeeting({ name: "", approve: async () => false, code: () => "secret" })), () => {})).toBeNull();
});

it("shows two different numbers when someone sits in the middle", async () => {
  let onDesk = "";
  let onPhone = "";
  const real = to(createMeeting({ name: "", approve: async (number) => ((onDesk = number), false), code: () => "secret" }));
  const middle = createMeeting({ name: "", approve: async () => (await meet(real, () => {}), true), code: () => "a trap" });
  await meet(to(middle), (number) => (onPhone = number));
  expect(onDesk).toMatch(/\d/);
  expect(onPhone).not.toBe(onDesk);
});

it("asks nobody when the phone's key is not the one it promised, or comes twice", async () => {
  let asked = 0;
  const answer = createMeeting({ name: "", approve: async () => (asked++, true), code: () => "secret" });
  const sent: Uint8Array[] = [];
  await meet(async (message) => (sent.push(message), to(answer)(message)), () => {});
  expect(asked).toBe(1);
  expect(await answer(sent[1], greet())).toHaveLength(0);
  await meet(async (message) => to(answer)(message), () => {});
  await answer(sent[0].map((byte, at) => (at === sent[0].length - 5 ? (byte === 65 ? 66 : 65) : byte)), greet());
  expect(await answer(sent[1], greet())).toHaveLength(0);
  expect(asked).toBe(2);
});

it("knows an introduction from a locked message", async () => {
  expect(isMeeting(await seal(newKey(), "phone", greet(), { type: "fetch" }))).toBe(false);
});
