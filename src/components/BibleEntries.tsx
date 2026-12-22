/** The Story Bible's Characters and World tabs (step 3 of docs/story-bible-plan.md). */
export function BibleEntries({ group }: { group: "characters" | "world" }) {
  return <p className="muted bible-column">{group === "characters" ? "Characters" : "The world"} will be here.</p>;
}
