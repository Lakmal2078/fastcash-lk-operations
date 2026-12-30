/**
 * Shared Asia/Colombo (UTC+05:30, no DST) calendar period helpers
 * for Overview KPIs and Financial Trend reports.
 *
 * All timestamps stored in D1 are UTC (`YYYY-MM-DD HH:MM:SS` or ISO-8601).
 * Half-open bounds `[startUtcSql, endUtcSql)` ensure exact day boundaries:
 *   - 2026-12-29T18:29:59Z -> 2026-12-29 (SL)
 *   - 2026-12-29T18:30:00Z -> 2026-12-30 (SL)
 */

export const SL_TIMEZONE = "Asia/Colombo";
export const SL_OFFSET_MINUTES = 330; // +05:30 (no DST)
const SL_OFFSET_MS = SL_OFFSET_MINUTES * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export interface SlDayRange {
  /** YYYY-MM-DD in Asia/Colombo */
  dateStr: string;
  /** Short display label, e.g. "Dec 30" */
  label: string;
  /** Inclusive UTC SQLite timestamp: YYYY-MM-DD HH:MM:SS */
  startUtcSql: string;
  /** Exclusive UTC SQLite timestamp: YYYY-MM-DD HH:MM:SS */
  endUtcSql: string;
}

export interface SlPeriodWindow {
  timezone: typeof SL_TIMEZONE;
  days: number;
  /** Earliest SL calendar day in window (YYYY-MM-DD) */
  fromDate: string;
  /** Latest SL calendar day in window (YYYY-MM-DD) */
  toDate: string;
  /** Inclusive UTC SQLite timestamp for start of fromDate */
  startUtcSql: string;
  /** Exclusive UTC SQLite timestamp for end of toDate */
  endUtcSql: string;
  /** Ordered oldest -> newest calendar days */
  buckets: SlDayRange[];
}

export function clampPeriodDays(days: number, defaultDays = 7): number {
  if (!Number.isFinite(days)) return defaultDays;
  return Math.max(1, Math.min(90, Math.floor(days)));
}

/** Formats a Date as SQLite UTC timestamp `YYYY-MM-DD HH:MM:SS`. */
export function toUtcSqlTimestamp(date: Date): string {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

/** Returns the Asia/Colombo YYYY-MM-DD date string for a given UTC instant. */
export function toSlDateString(now: Date = new Date()): string {
  const shifted = new Date(now.getTime() + SL_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/** Returns the half-open UTC bounds `[start, end)` for a single SL calendar day. */
export function getSlDayRange(dateStr: string): SlDayRange {
  const [y, m, d] = dateStr.split("-").map(Number);
  const startUtcMs = Date.UTC(y, m - 1, d, 0, 0, 0) - SL_OFFSET_MS;
  const endUtcMs = startUtcMs + DAY_MS;
  const label = `${MONTH_NAMES[m - 1]} ${d}`;
  return {
    dateStr,
    label,
    startUtcSql: toUtcSqlTimestamp(new Date(startUtcMs)),
    endUtcSql: toUtcSqlTimestamp(new Date(endUtcMs)),
  };
}

/** Returns the half-open UTC bounds for "today" in Asia/Colombo. */
export function getSlTodayRange(now: Date = new Date()): SlDayRange {
  return getSlDayRange(toSlDateString(now));
}

/** Builds a bounded 1–90 day calendar window ending on SL "today". */
export function getSlPeriodWindow(days: number = 7, now: Date = new Date()): SlPeriodWindow {
  const safeDays = clampPeriodDays(days);
  const todayStr = toSlDateString(now);
  const [y, m, d] = todayStr.split("-").map(Number);
  const todayUtcMidnight = Date.UTC(y, m - 1, d, 0, 0, 0);

  const buckets: SlDayRange[] = [];
  for (let i = safeDays - 1; i >= 0; i--) {
    const dayDate = new Date(todayUtcMidnight - i * DAY_MS);
    const dateStr = dayDate.toISOString().slice(0, 10);
    buckets.push(getSlDayRange(dateStr));
  }

  return {
    timezone: SL_TIMEZONE,
    days: safeDays,
    fromDate: buckets[0].dateStr,
    toDate: buckets[buckets.length - 1].dateStr,
    startUtcSql: buckets[0].startUtcSql,
    endUtcSql: buckets[buckets.length - 1].endUtcSql,
    buckets,
  };
}
