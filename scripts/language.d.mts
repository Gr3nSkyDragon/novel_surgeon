import type { Words } from "../src/i18n";

export function gather(): Promise<{ words: Words; unread: string[] }>;
export function written(words: Words): string;
export function updated(english: Words, had: Words, language: string): Words;
