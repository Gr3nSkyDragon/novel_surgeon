import { describe, expect, it } from "vitest";
import { addEntry, entryById, setValue, updateEntry } from "./bible";
import { addChange, addRelationChange, entryAt, relationAt, relationTurns, updateChange, updateRelationChange } from "./changes";
import { addMap, addPin, maps } from "./maps";
import { placeInStory } from "./plotting";
import { addChapter, createEmptyProject, manuscriptOrder, parseProject } from "./project";
import { addRelation, relationsOf } from "./relations";
import { legPath, routeOn, scenesAt, travellers } from "./routes";
import { setScene } from "./scenes";

function book(count = 4) {
  let { project } = createEmptyProject("Test");
  for (let index = 1; index < count; index += 1) project = addChapter(project, `Chapter ${index + 1}`).project;
  const order = manuscriptOrder(project);
  project = { ...project, chapters: project.chapters.map((chapter) => ({ ...chapter, beats: [{ id: `s${order.indexOf(chapter.id)}`, text: "" }] })) };
  const mara = addEntry(project, "character", "Mara");
  const julian = addEntry(mara.project, "character", "Julian");
  return { project: julian.project, order, mara: mara.id, julian: julian.id };
}

describe("entries that change", () => {
  it("says how things are by a chapter, in the order they happen", () => {
    const { project, order, mara } = book();
    let next = updateEntry(setValue(project, mara, "want", "To go home"), mara, { summary: "A ferryman" });
    const first = addChange(next, mara, order[1]);
    next = updateChange(first.project, mara, first.id, { value: "A captain" });
    const second = addChange(next, mara, order[2], "value:want");
    // A new change starts from what is so by then.
    expect(entryById(second.project, mara)!.changes![1].value).toBe("To go home");
    next = updateChange(second.project, mara, second.id, { value: "Revenge" });
    const at = (chapter: string | null) => entryAt(next, entryById(next, mara)!, chapter);
    expect(at(order[0]).entry.summary).toBe("A ferryman");
    expect(at(order[1]).entry.summary).toBe("A captain");
    expect([...at(order[3]).changed]).toEqual(["summary", "value:want"]);
    expect(at(null).entry.values.want).toBe("To go home");
    // The last chapter happens first: a flashback, before any of it.
    next = placeInStory(next, order[3], 0);
    expect(at(order[3]).entry.summary).toBe("A ferryman");
    expect(entryById(parseProject(JSON.stringify(next)), mara)!.changes).toHaveLength(2);
  });

  it("turns relationships", () => {
    const { project, order, mara, julian } = book();
    const tie = addRelation(project, mara, julian, "ally");
    let next = addRelationChange(tie.project, tie.id, order[2]);
    next = updateRelationChange(next, tie.id, relationsOf(next)[0].changes![0].id, { kind: "enemy", note: "The letter" });
    const [relation] = relationsOf(next);
    expect(relationAt(next, relation, order[1]).kind).toBe("ally");
    expect(relationAt(next, relation, order[2])).toMatchObject({ kind: "enemy", note: "The letter" });
    expect(relationTurns(next)).toEqual([order[2]]);
  });
});

describe("routes on a map", () => {
  it("follows someone from place to place", () => {
    const { project, order, mara, julian } = book();
    const harbor = addEntry(project, "place", "Harbor");
    const house = addEntry(harbor.project, "place", "House");
    const moor = addEntry(house.project, "place", "Moor");
    const map = addMap(moor.project, { name: "Coast", image: `assets/${"a".repeat(24)}.png`, w: 1000, h: 500 });
    let next = addPin(addPin(map.project, map.id, { x: 0, y: 0, entryId: harbor.id }).project, map.id, { x: 1, y: 0, entryId: house.id }).project;
    const scene = (index: number, place: string, cast: string[]) => (next = setScene(next, order[index], `s${index}`, { place, cast }));
    scene(0, harbor.id, [mara, julian]);
    scene(1, moor.id, [mara]);
    scene(2, house.id, [mara]);
    scene(3, harbor.id, [mara]);
    const route = routeOn(next, maps(next)[0], { kind: "entry", id: mara });
    expect(route.stops.map((stop) => stop.entryId)).toEqual([harbor.id, house.id, harbor.id]);
    expect(route.missing).toEqual([moor.id]);
    expect(scenesAt(next, harbor.id).map((item) => item.beat.id)).toEqual(["s0", "s3"]);
    expect(travellers(next, maps(next)[0])).toEqual([{ kind: "entry", id: mara }]);
    // There and back bow to different sides.
    expect(legPath(route.stops, 0, 1000, 500)).toBe("M 0 0 Q 500 -140 1000 0");
    expect(legPath(route.stops, 1, 1000, 500)).toBe("M 1000 0 Q 500 140 0 0");
  });
});
