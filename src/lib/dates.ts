/** All event times are shown in Vancouver time, regardless of the visitor's or build server's zone. */
export const TIME_ZONE = 'America/Vancouver';

const cache = new Map<string, Intl.DateTimeFormat>();
function formatter(options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options);
  let fmt = cache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, ...options });
    cache.set(key, fmt);
  }
  return fmt;
}

export interface DateParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number; // 0-23
  minute: number;
  weekday: string; // "Fri"
}

export function dateParts(date: Date): DateParts {
  const parts = formatter({
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    weekday: 'short',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    hour: Number(get('hour')),
    minute: Number(get('minute')),
    weekday: get('weekday'),
  };
}

/** "Friday, October 9, 2026" */
export const longDate = (d: Date) => formatter({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(d);

/** "Fri, Oct 9" */
export const shortDate = (d: Date) => formatter({ weekday: 'short', month: 'short', day: 'numeric' }).format(d);

/** "Oct 9, 2026" */
export const mediumDate = (d: Date) => formatter({ month: 'short', day: 'numeric', year: 'numeric' }).format(d);

/** "October 2026" */
export const monthYear = (d: Date) => formatter({ month: 'long', year: 'numeric' }).format(d);

/** "OCT" */
export const monthShort = (d: Date) => formatter({ month: 'short' }).format(d).toUpperCase();

/** "FRI" */
export const weekdayShort = (d: Date) => formatter({ weekday: 'short' }).format(d).toUpperCase();

/** "09" */
export const dayPadded = (d: Date) => String(dateParts(d).day).padStart(2, '0');

/** "7:00 PM" (ICU inserts a narrow no-break space before the meridiem; normalise it). */
export const time = (d: Date) =>
  formatter({ hour: 'numeric', minute: '2-digit' })
    .format(d)
    .replace(/[  ]/g, ' ');

/** "7:00 – 10:00 PM" (or with both meridiems when they differ) */
export function timeRange(start: Date, end?: Date) {
  if (!end) return time(start);
  const a = time(start);
  const b = time(end);
  const [aTime, aMer] = a.split(' ');
  const [bTime, bMer] = b.split(' ');
  return aMer === bMer ? `${aTime} – ${bTime} ${bMer}` : `${a} – ${b}`;
}

/** Camera date-back stamp: "'26 10 09" */
export function stamp(d: Date) {
  const p = dateParts(d);
  return `'${String(p.year).slice(-2)} ${String(p.month).padStart(2, '0')} ${String(p.day).padStart(2, '0')}`;
}

/** Machine-readable ISO string for <time datetime>. */
export const iso = (d: Date) => d.toISOString();

export function sameDay(a: Date, b: Date) {
  const x = dateParts(a);
  const y = dateParts(b);
  return x.year === y.year && x.month === y.month && x.day === y.day;
}

/** Key used to bucket events by calendar day in Vancouver: "2026-10-09" */
export function dayKey(d: Date) {
  const p = dateParts(d);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** How far the zone is from UTC at this instant, in milliseconds (negative in Vancouver). */
function zoneOffset(instant: number) {
  const p = dateParts(new Date(instant));
  const seconds = Number(formatter({ second: 'numeric' }).format(new Date(instant)));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, seconds) - instant;
}

/**
 * Reads a CMS date/time as Vancouver wall-clock time, ignoring any zone offset written with it.
 * The time picker stamps whatever offset the editor's device believes in, and that can be wrong
 * (a computer with outdated rules still puts the clocks back in November), so "4:30 PM" in the CMS
 * always means 4:30 PM here. Returns undefined for blank or unparseable values.
 */
export function vancouverDate(value: unknown): Date | undefined {
  if (value instanceof Date) return Number.isNaN(value.valueOf()) ? undefined : value;
  if (typeof value !== 'string') return undefined;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (!match) return undefined;
  const [, year, month, day, hour, minute, second] = match;
  // Noon for date-only values, matching how date fields are pinned elsewhere.
  const wall = Date.UTC(Number(year), Number(month) - 1, Number(day), hour === undefined ? 12 : Number(hour), Number(minute ?? 0), Number(second ?? 0));
  // Two passes, so times near a clock change land on the right side of it.
  const guess = wall - zoneOffset(wall);
  return new Date(wall - zoneOffset(guess));
}
