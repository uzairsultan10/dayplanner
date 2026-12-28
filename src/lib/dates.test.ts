import { describe, expect, it } from 'vitest';
import { classifyDate, dayDiff, isValidDate, msUntilNextDay, todayISO, toISODate } from './dates';

// Dates are built with the local-time constructor so these pass in any timezone.
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe('todayISO', () => {
  it('uses the local calendar date', () => {
    expect(todayISO(at(2026, 12, 14, 9, 30))).toBe('2026-12-14');
  });

  it('is still the same day at 23:59 and rolls over at 00:01', () => {
    expect(todayISO(at(2026, 12, 14, 23, 59))).toBe('2026-12-14');
    expect(todayISO(at(2026, 12, 15, 0, 1))).toBe('2026-12-15');
  });

  it('handles month and year boundaries', () => {
    expect(todayISO(at(2026, 12, 31, 23, 59))).toBe('2026-12-31');
    expect(todayISO(at(2027, 1, 1, 0, 1))).toBe('2027-01-01');
    expect(toISODate(new Date(2028, 1, 29))).toBe('2028-02-29');
  });
});

describe('classifyDate', () => {
  const now = at(2026, 12, 14, 12);

  it('classifies today, upcoming and overdue', () => {
    expect(classifyDate('2026-12-14', now)).toBe('today');
    expect(classifyDate('2026-12-15', now)).toBe('upcoming');
    expect(classifyDate('2027-01-01', now)).toBe('upcoming');
    expect(classifyDate('2026-12-13', now)).toBe('overdue');
    expect(classifyDate('2025-01-01', now)).toBe('overdue');
  });

  it('never calls something due today overdue, at any time of day', () => {
    for (const [h, m] of [
      [0, 0],
      [0, 1],
      [12, 0],
      [23, 59],
    ]) {
      expect(classifyDate('2026-12-14', at(2026, 12, 14, h, m))).toBe('today');
    }
  });

  it('flips yesterday-due items to overdue exactly when the day rolls over', () => {
    expect(classifyDate('2026-12-14', at(2026, 12, 14, 23, 59))).toBe('today');
    expect(classifyDate('2026-12-14', at(2026, 12, 15, 0, 1))).toBe('overdue');
    expect(classifyDate('2026-12-15', at(2026, 12, 14, 23, 59))).toBe('upcoming');
    expect(classifyDate('2026-12-15', at(2026, 12, 15, 0, 1))).toBe('today');
  });
});

describe('isValidDate', () => {
  it('accepts real dates, including leap days', () => {
    expect(isValidDate('2026-12-14')).toBe(true);
    expect(isValidDate('2028-02-29')).toBe(true);
  });

  it('rejects impossible or malformed dates', () => {
    for (const bad of [
      '2026-02-30',
      '2026-13-01',
      '2026-00-10',
      '2027-02-29',
      '2026-1-1',
      '',
      'tomorrow',
      null,
      20261214,
    ]) {
      expect(isValidDate(bad)).toBe(false);
    }
  });
});

describe('dayDiff and msUntilNextDay', () => {
  it('counts whole days regardless of time of day', () => {
    expect(dayDiff('2026-12-15', at(2026, 12, 14, 23, 59))).toBe(1);
    expect(dayDiff('2026-12-13', at(2026, 12, 14, 0, 1))).toBe(-1);
    expect(dayDiff('2026-12-14', at(2026, 12, 14, 18))).toBe(0);
  });

  it('measures time to the next local midnight', () => {
    expect(msUntilNextDay(at(2026, 12, 14, 23, 59))).toBe(60_000);
    expect(msUntilNextDay(at(2026, 12, 14, 0, 0))).toBeGreaterThan(23 * 3_600_000);
  });
});
