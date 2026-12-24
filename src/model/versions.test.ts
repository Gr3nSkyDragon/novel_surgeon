import { describe, expect, it } from "vitest";
import { createEmptyProject, parseProject } from "./project";
import { mergeProject } from "./splitChapter";
import { addVersion, pageWords, removeVersion, swapVersion, updateVersion, versionsOf } from "./versions";

const book = () => {
  const { project } = createEmptyProject("Book");
  const [chapter] = project.chapters;
  const beats = [{ id: "b1", text: "" }, { id: "b2", text: "" }];
  return { project: { ...project, chapters: [{ ...chapter, beats }] }, id: chapter.id };
};

describe("other versions", () => {
  it("swaps a chapter's words with the ones on the page, and back", () => {
    const { project, id } = book();
    const made = addVersion(project, { chapterId: id }, "Colder", "Cold words.");
    expect(versionsOf(made.project, { chapterId: id }).map((version) => [version.name, !!version.onPage])).toEqual([["First version", true], ["Colder", false]]);
    const swapped = swapVersion(made.project, { [id]: "Warm words." }, made.id)!;
    expect(swapped.prose).toBe("Cold words.");
    const [onPage, other] = versionsOf(swapped.project, { chapterId: id });
    expect([onPage.name, onPage.prose, other.name, other.prose]).toEqual(["Colder", "", "First version", "Warm words."]);
    expect(swapVersion(swapped.project, { [id]: swapped.prose }, other.id)!.prose).toBe("Warm words.");
  });

  it("swaps one scene and leaves the others alone", () => {
    const { project, id } = book();
    const spot = { chapterId: id, beatId: "b2" };
    const texts = { [id]: "One.\n\n---\n\nTwo.\n\n---\n\nThree." };
    expect(pageWords(project, texts, spot)).toBe("Two.");
    const made = addVersion(project, spot, "", "Deux.\n\n---\n\nEncore.");
    expect(swapVersion(made.project, texts, made.id)!.prose).toBe("One.\n\n---\n\nDeux.\n\nEncore.\n\n---\n\nThree.");
    // A scene planned but not written yet.
    expect(swapVersion(made.project, { [id]: "One." }, made.id)!.prose).toBe("One.\n\n---\n\nDeux.\n\nEncore.");
  });

  it("forgets the group with its last other version, and never removes the page's own", () => {
    const { project, id } = book();
    const made = addVersion(project, { chapterId: id }, "", "");
    const [page] = versionsOf(made.project, { chapterId: id });
    expect(removeVersion(made.project, page.id)).toBe(made.project);
    expect(removeVersion(made.project, made.id).versions).toBeUndefined();
  });

  it("keeps the versions of a chapter that is joined to another, and is saved with the book", () => {
    const { project, id } = book();
    const two = { ...project, chapters: [...project.chapters, { ...project.chapters[0], id: "ch2", beats: [] }], acts: [{ ...project.acts[0], chapterIds: [id, "ch2"] }] };
    const made = addVersion(addVersion(two, { chapterId: id }, "A", "a").project, { chapterId: "ch2" }, "B", "b");
    const joined = mergeProject(made.project, [id, "ch2"], { [id]: "x", ch2: "y" }, true).project;
    expect(versionsOf(joined, { chapterId: id }).map((version) => version.name)).toEqual(["First version", "A", "B"]);
    const edited = updateVersion(joined, made.id, { prose: "bb" });
    expect(parseProject(JSON.stringify(edited)).versions).toEqual(edited.versions);
  });
});
