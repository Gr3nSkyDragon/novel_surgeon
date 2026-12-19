import { wordCount } from "./markdown";

// Chapter texts are immutable strings that only change when the writer types,
// so the same string instance can be looked up cheaply (V8 caches its hash).
const cache = new Map<string, number>();
const LIMIT = 2000;

export function cachedWordCount(text: string): number {
  if (!text) return 0;
  const hit = cache.get(text);
  if (hit !== undefined) return hit;
  const count = wordCount(text);
  if (cache.size >= LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(text, count);
  return count;
}

export function formatCount(value: number): string {
  return value.toLocaleString();
}
