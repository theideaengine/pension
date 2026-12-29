/** The dates a recurring entry repeats on, counted from its own (anchor) date, in UTC like the stored dates. */

const DAY_MS = 86_400_000;
const DAY_STEPS: Record<string, number> = { DAILY: 1, WEEKLY: 7, BIWEEKLY: 14 };
const MONTH_STEPS: Record<string, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

/** At most this many repeats of one entry, whatever range is asked for. */
const MAX_REPEATS = 1000;

/** The anchor's day of the month `months` later, or that month's last day when it is shorter. */
function addMonths(anchor: Date, months: number): Date {
  const date = new Date(anchor);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(anchor.getUTCDate(), last));
  return date;
}

/** Repeats after the anchor that fall in [from, to]. The anchor itself is the stored entry and is not included. */
export function repeatsBetween(anchor: Date, frequency: string, from: Date, to: Date): Date[] {
  const days = DAY_STEPS[frequency];
  const months = MONTH_STEPS[frequency];
  if (!days && !months) return [];
  const at = (k: number) => (days ? new Date(anchor.getTime() + k * days * DAY_MS) : addMonths(anchor, k * months));
  // Jump to the start of the range instead of walking there from an old anchor.
  const behind = days
    ? (from.getTime() - anchor.getTime()) / (days * DAY_MS)
    : ((from.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + from.getUTCMonth() - anchor.getUTCMonth()) / months;
  const dates: Date[] = [];
  for (let k = Math.max(1, Math.floor(behind)); dates.length < MAX_REPEATS; k++) {
    const date = at(k);
    if (date > to) break;
    if (date >= from) dates.push(date);
  }
  return dates;
}
