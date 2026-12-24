/** Which automatic backups stay, on the desktop and on the phone. */
const DAY = 24 * 60 * 60 * 1000;

/** The newest few are always kept, then one a day for some days and one a week for some weeks. */
export type KeepRule = { newest: number; days: number; weeks: number };
const DESKTOP: KeepRule = { newest: 5, days: 7, weeks: 8 };

export const dayOf = (at: number) => new Date(at).toDateString();

/** `backups` are newest first. */
export function keptBackups(backups: { stamp: string; at: number }[], now: number, rule = DESKTOP): Set<string> {
  const kept = new Set(backups.slice(0, rule.newest).map((backup) => backup.stamp));
  const days = new Set<string>();
  const weeks = new Set<number>();
  for (const { stamp, at } of backups) {
    const age = now - at;
    const week = Math.floor(at / (7 * DAY));
    // The last copy of each day, then the last of each week.
    if (age < rule.days * DAY && !days.has(dayOf(at))) kept.add(stamp);
    if (age < rule.weeks * 7 * DAY && !weeks.has(week)) kept.add(stamp);
    days.add(dayOf(at));
    weeks.add(week);
  }
  return kept;
}
