import { describe, expect, it } from "vitest";
import { addEntry, bible, parseBible, updateEntry } from "./bible";
import { CARD, familyTree, generations, printTree, setTreeLook, treePlace, treeSvg } from "./familyTree";
import { backPages } from "./backPages";
import { frontPages, parseFront } from "./frontPages";
import { createEmptyProject } from "./project";
import { addRelation, choiceOf, chooseRelation, relationsOf, type RelationKind } from "./relations";
import type { Project } from "./types";

/** People by name, and links such as "Ana parent Cy". */
function family(names: string, links: string, groups = ""): { project: Project; id: (name: string) => string } {
  let project = createEmptyProject("Tree").project;
  const ids = new Map<string, string>();
  for (const [kind, list] of [["character", names], ["group", groups]] as const) {
    for (const name of list.split(" ").filter(Boolean)) {
      const added = addEntry(project, kind, name);
      project = added.project;
      ids.set(name, added.id);
    }
  }
  for (const link of links.split(", ").filter(Boolean)) {
    const [from, kind, to] = link.split(" ");
    project = addRelation(project, ids.get(from)!, ids.get(to)!, kind as RelationKind).project;
  }
  return { project, id: (name) => ids.get(name)! };
}

const THREE = family("Ana Bo Cy Di Ed Fay Gil", "Ana spouse Bo, Ana parent Cy, Bo parent Cy, Ana parent Di, Bo parent Di, Cy spouse Ed, Cy parent Fay, Ed parent Fay, Gil parent Ed");

describe("the family tree", () => {
  it("puts each generation on its own row, and an in-law's parents over them", () => {
    const { rank } = generations(bible(THREE.project).entries.map((entry) => entry.id), relationsOf(THREE.project));
    expect(["Ana", "Bo", "Cy", "Di", "Ed", "Fay", "Gil"].map((name) => rank.get(THREE.id(name)))).toEqual([0, 0, 1, 1, 1, 2, 0]);
  });

  const apart = (project: Project) => {
    const { cards, width, height } = familyTree(project);
    for (const a of cards) {
      expect(a.x >= 0 && a.y >= 0 && a.x + CARD.w <= width && a.y + CARD.h <= height).toBe(true);
      for (const b of cards) if (a !== b) expect(Math.abs(a.x - b.x) >= CARD.w || Math.abs(a.y - b.y) >= CARD.h).toBe(true);
    }
    return cards.length;
  };

  it("never lays one card over another", () => {
    expect(apart(THREE.project)).toBe(7);
    expect(apart(setTreeLook(THREE.project, { by: "houses" }))).toBe(7);
    const wed = family("A B C D E F G H", "A spouse B, A spouse C, A spouse D, B parent E, A parent E, C parent F, D parent G, G spouse H, H parent F");
    expect(apart(wed.project)).toBe(8);
  });

  it("survives a loop of parents", () => {
    expect(apart(family("A B C", "A parent B, B parent C, C parent A").project)).toBe(3);
    expect(apart(family("A B", "A parent B, A spouse B").project)).toBe(2);
  });

  it("hangs a child from the line between its parents", () => {
    const { lines } = familyTree(family("Ana Bo Cy", "Ana spouse Bo, Ana parent Cy, Bo parent Cy").project);
    expect(lines.map((line) => line.kind).sort()).toEqual(["parent", "spouse"]);
  });

  it("shows loves and rivals only when asked", () => {
    const { project } = family("Ana Bo Cy", "Ana parent Cy, Bo parent Cy, Ana rival Bo");
    expect(familyTree(project).lines.some((line) => line.kind === "rival")).toBe(false);
    expect(familyTree(setTreeLook(project, { ties: true })).lines.some((line) => line.kind === "rival")).toBe(true);
  });

  it("finds a house by membership, then by subgroup", () => {
    const { project, id } = family("Ana Bo Cy", "Ana member Vey, Ana parent Bo", "Vey");
    const housed = updateEntry(project, id("Cy"), { folder: "House Orr/Servants" });
    const tree = familyTree(setTreeLook(housed, { by: "houses" }));
    expect(tree.boxes.map((box) => box.name)).toEqual(["House Orr", "Vey", "No House"]);
  });

  it("makes an SVG with names made safe", () => {
    const { project, id } = family("Ana Bo", "Ana parent Bo");
    const svg = treeSvg(familyTree(updateEntry(project, id("Ana"), { name: `<b>"A" & co` })));
    expect(svg).toContain("&lt;b&gt;&quot;A&quot; &amp; co");
    expect(svg).not.toContain("<b>");
  });

  it("prints at the front, at the back, or not at all", () => {
    const front = printTree(THREE.project, "front");
    expect([treePlace(front), frontPages(front).map((page) => page.id), backPages(front)]).toEqual(["front", ["maps"], []]);
    expect(parseFront(JSON.parse(JSON.stringify(front.front)))!.maps!.tree).toBe(true);
    const back = printTree(front, "back");
    expect([treePlace(back), frontPages(back), backPages(back).map((page) => page.maps?.[0].name)]).toEqual(["back", [], ["Family Tree"]]);
    const none = printTree(back, "no");
    expect([treePlace(none), frontPages(none), backPages(none)]).toEqual(["no", [], []]);
  });

  it("keeps how it is shown", () => {
    const look = setTreeLook(THREE.project, { by: "houses", ties: true });
    expect(parseBible(JSON.parse(JSON.stringify(look.bible)), [])!.tree).toEqual({ by: "houses", ties: true });
  });
});

describe("a parent link", () => {
  it("has a direction that can be turned round", () => {
    const { project, id } = family("Ana Bo", "Ana parent Bo");
    const [link] = relationsOf(project);
    expect([choiceOf(link, id("Ana")), choiceOf(link, id("Bo"))]).toEqual(["child", "parent"]);
    const [turned] = relationsOf(chooseRelation(project, link, id("Ana"), "parent"));
    expect(turned).toMatchObject({ from: id("Bo"), to: id("Ana"), kind: "parent" });
  });
});
