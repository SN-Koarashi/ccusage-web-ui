/**
 * Calendar-day helpers on `YYYY-MM-DD` strings. ccusage already grouped usage
 * into days in the configured timezone, so these never touch local time:
 * they parse as UTC midnight and step whole days.
 */

const DAY_MS = 86_400_000;

function toUtc(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** Whole days from `from` to `to`; 0 when equal, negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/** Every date from `from` to `to`, both included. */
export function eachDay(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = toUtc(from), end = toUtc(to); d <= end; d += DAY_MS) out.push(fromUtc(d));
  return out;
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

/** Today's date in an IANA timezone, as YYYY-MM-DD. */
export function todayIn(timeZone: string, now = new Date()): string {
  // en-CA formats dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDate(value: string | null | undefined): value is string {
  return !!value && DATE_RE.test(value) && !Number.isNaN(toUtc(value));
}

/** Short axis label in the UI locale, e.g. "12/19" or "Dec 19". */
export function formatShortDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    month: "numeric",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(toUtc(date)));
}

/** Long form for tooltips, e.g. "2026年12月19日 週六" / "Sat, Dec 19, 2026". */
export function formatLongDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(toUtc(date)));
}

export function weekdayName(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" }).format(
    new Date(toUtc(date)),
  );
}
