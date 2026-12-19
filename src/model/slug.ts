export function slugify(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return slug || "chapter";
}

export function chapterFilename(sortIndex: number, title: string): string {
  const width = Math.max(3, String(Math.max(0, sortIndex)).length);
  return `${String(sortIndex).padStart(width, "0")}-${slugify(title)}.md`;
}
