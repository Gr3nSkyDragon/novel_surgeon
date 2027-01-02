const PATHS = {
  /** [1], the way a note is marked in print and online. */
  footnote: "M8.500 5H5v14h3.500M15.500 5H19v14h-3.500M10.300 9.700 12.300 8.200v7.600",
  pages: "M5 6h14M5 12h14M5 18h9",
  grip: "M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01",
  plus: "M12 5v14M5 12h14",
  undo: "M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6",
  send: "M12 15V4M7 9l5-5 5 5M5 15v4h14v-4",
  desk: "M4 5h16v11H4zM9 20h6M12 16v4",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1",
  close: "M6 6l12 12M18 6 6 18",
  trash: "M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13",
  out: "M20 6H10M20 18H10M20 12h-9M7 9l-3 3 3 3",
  in: "M20 6H10M20 18H10M20 12h-9M4 9l3 3-3 3",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  next: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5M11 6l-6 6 6 6",
  speaker: "M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11",
  edit: "M4 20l1-4L16 5l3 3L8 19l-4 1z",
  picture: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.500 8.500h.01",
  camera: "M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10a3.300 3.300 0 1 0 0 6.600 3.300 3.300 0 0 0 0-6.600z",
  group: "M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M9 9h6v6H9z",
  spread: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  fit: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  book: "M12 7c-2-1.7-5-2-8-2v13c3 0 6 .3 8 2 2-1.7 5-2 8-2V5c-3 0-6 .3-8 2zM12 7v13",
  note: "M5 5h14v9l-5 5H5zM19 14h-5v5",
  chapter: "M6 3.500h12v17H6zM9 8h6M9 12h6M9 16h3",
  outline: "M4 6h.01M8 6h12M8 12h.01M12 12h8M8 18h.01M12 18h8",
  ideas: "M4 4h7v6H4zM13 14h7v6h-7zM7.500 10v7H13",
  bible: "M6 20.500V5a2 2 0 0 1 2-2h10v14H8a1.800 1.800 0 0 0 0 3.500h10V17M11 3v7l2-1.500 2 1.500V3",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM9 14.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z",
  mic: "M12 15a3.5 3.5 0 0 0 3.5-3.5v-5a3.5 3.5 0 0 0-7 0v5A3.5 3.5 0 0 0 12 15zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3",
  stop: "M7 7h10v10H7z",
  play: "M8 5l11 7-11 7z",
  pause: "M8 5v14M16 5v14",
} as const;

/** These point along the line, so they point the other way in a language read from right to left. */
const TURNS = new Set<string>(["pages", "out", "in", "next", "back", "outline"]);

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" data-turns={TURNS.has(name) || undefined}>
      <path d={PATHS[name]} />
    </svg>
  );
}
