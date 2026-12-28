import type { DateStatus } from '@types';

const DAY_MS = 86_400_000;

/** Formats a Date as YYYY-MM-DD using the user's local timezone (not UTC). */
export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Today's local date. The clock is a parameter so callers and tests control it. */
export function todayISO(now: Date): string {
  return toISODate(now);
}

/** True for real calendar dates in YYYY-MM-DD form (rejects 2026-02-30, 2026-13-01, ...). */
export function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
}

/** Parses YYYY-MM-DD as local midnight. Call isValidDate first. */
export function parseLocalDate(value: string): Date {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/**
 * The single place that decides what "today", "upcoming" and "overdue" mean.
 * It compares calendar days only: an item due today is "today" all day, even
 * after its time has passed, and is never "overdue" until the day rolls over.
 */
export function classifyDate(date: string, now: Date): DateStatus {
  const today = todayISO(now);
  if (date === today) return 'today';
  return date > today ? 'upcoming' : 'overdue';
}

/** Milliseconds from `now` until the next local midnight. */
export function msUntilNextDay(now: Date): number {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** Whole days from today to `date` (negative for the past). */
export function dayDiff(date: string, now: Date): number {
  const today = parseLocalDate(todayISO(now));
  return Math.round((parseLocalDate(date).getTime() - today.getTime()) / DAY_MS);
}

/** "Today", "Tomorrow", "Yesterday" or e.g. "Wed, Dec 17", plus a longer subtitle. */
export function formatDayLabel(date: string, now: Date): { title: string; sub: string } {
  const target = parseLocalDate(date);
  const diff = dayDiff(date, now);
  const long = target.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: target.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
  if (diff === 0) return { title: 'Today', sub: long };
  if (diff === 1) return { title: 'Tomorrow', sub: long };
  if (diff === -1) return { title: 'Yesterday', sub: long };
  return { title: long, sub: '' };
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}
