import { describe, expect, it } from "vitest";
import { isPrologueTitle, prologueSubtitle } from "./prologue";

describe("prologues told apart", () => {
  it("finds prologues however they are named", () => {
    for (const title of ["Prologue", "Prologue: The Night", "First Prologue", "Second Prologue", "Prologue II", "Prologue 2", "The Ferryman Prologue", "Book Two Prologue: Ash", "Second Prologue — Ash", "Preface"]) {
      expect(isPrologueTitle(title), title).toBe(true);
    }
  });

  it("leaves chapters that only mention one", () => {
    for (const title of ["The Prologue Problem", "Chapter 3: The Prologue", "Chapter 1", "A Prologue of Sorts in the Rain", "Epilogue"]) {
      expect(isPrologueTitle(title), title).toBe(false);
    }
  });

  it("keeps what the title says besides", () => {
    expect(prologueSubtitle("Second Prologue: Ash")).toBe("Ash");
    expect(prologueSubtitle("Prologue: The Night")).toBe("The Night");
    expect(prologueSubtitle("First Prologue")).toBe("");
  });
});
