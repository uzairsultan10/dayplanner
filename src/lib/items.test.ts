import { describe, expect, it } from 'vitest';
import type { Filters, ItemDraft } from '@types';
import {
  compareItems,
  createItem,
  emptyState,
  filterItems,
  generateId,
  groupByDate,
  groupLabel,
  isOverdue,
  removeItem,
  restoreItem,
  setDone,
  sortItems,
  summarize,
  updateItem,
} from './items';
import { makeItem } from './fixtures';

const now = new Date(2026, 11, 14, 12, 0); // Mon 14 Dec 2026, local noon
const f = (view: Filters['view'], category: Filters['category'] = 'all'): Filters => ({
  view,
  category,
});

describe('filterItems', () => {
  const todayWork = makeItem({ date: '2026-12-14', category: 'work' });
  const todayHome = makeItem({ date: '2026-12-14', category: 'personal' });
  const tomorrowWork = makeItem({ date: '2026-12-15', category: 'work' });
  const tomorrowHome = makeItem({ date: '2026-12-15', category: 'personal' });
  const lateWork = makeItem({ date: '2026-12-10', category: 'work' });
  const lateDone = makeItem({ date: '2026-12-10', category: 'personal', done: true });
  const todayDone = makeItem({ date: '2026-12-14', category: 'work', done: true });
  const all = [todayWork, todayHome, tomorrowWork, tomorrowHome, lateWork, lateDone, todayDone];
  const ids = (items: typeof all) => items.map((i) => i.id).sort();
  const expectIds = (filters: Filters, expected: typeof all) =>
    expect(ids(filterItems(all, filters, now))).toEqual(ids(expected));

  it('Today shows only items dated today, done or not', () => {
    expectIds(f('today'), [todayWork, todayHome, todayDone]);
  });
  it('Upcoming shows only later dates', () => {
    expectIds(f('upcoming'), [tomorrowWork, tomorrowHome]);
  });
  it('Overdue shows open past items only', () => {
    expectIds(f('overdue'), [lateWork]);
  });
  it('Done shows completed items on any date', () => {
    expectIds(f('done'), [lateDone, todayDone]);
  });
  it('All shows everything', () => {
    expectIds(f('all'), all);
  });

  it('combines view and category', () => {
    expectIds(f('today', 'work'), [todayWork, todayDone]);
    expectIds(f('today', 'personal'), [todayHome]);
    expectIds(f('upcoming', 'personal'), [tomorrowHome]);
    expectIds(f('overdue', 'personal'), []);
    expectIds(f('done', 'personal'), [lateDone]);
    expectIds(f('done', 'work'), [todayDone]);
    expectIds(f('all', 'work'), [todayWork, tomorrowWork, lateWork, todayDone]);
  });

  it('does not mutate its input', () => {
    const copy = [...all];
    filterItems(all, f('today'), now);
    expect(all).toEqual(copy);
  });
});

describe('sorting', () => {
  it('puts timed items before untimed, ordered by time', () => {
    const untimed = makeItem({ title: 'untimed' });
    const late = makeItem({ title: 'late', time: '15:00' });
    const early = makeItem({ title: 'early', time: '08:30' });
    expect(sortItems([untimed, late, early]).map((i) => i.title)).toEqual([
      'early',
      'late',
      'untimed',
    ]);
  });

  it('puts done items last, even if they are earlier', () => {
    const doneEarly = makeItem({ title: 'doneEarly', time: '07:00', done: true });
    const openLate = makeItem({ title: 'openLate', time: '20:00' });
    const openUntimed = makeItem({ title: 'openUntimed' });
    expect(sortItems([doneEarly, openLate, openUntimed]).map((i) => i.title)).toEqual([
      'openLate',
      'openUntimed',
      'doneEarly',
    ]);
  });

  it('keeps timed-before-untimed inside the done block too', () => {
    const doneUntimed = makeItem({ title: 'a', done: true });
    const doneTimed = makeItem({ title: 'b', done: true, time: '09:00' });
    expect(sortItems([doneUntimed, doneTimed]).map((i) => i.title)).toEqual(['b', 'a']);
  });

  it('breaks ties by creation time and is stable for equal items', () => {
    const first = makeItem({ title: 'first', createdAt: '2026-01-01T00:00:00.000Z' });
    const second = makeItem({ title: 'second', createdAt: '2026-01-02T00:00:00.000Z' });
    expect(sortItems([second, first]).map((i) => i.title)).toEqual(['first', 'second']);
    expect(compareItems(first, { ...first })).toBe(0);
  });

  it('does not mutate its input', () => {
    const items = [makeItem({ time: '10:00' }), makeItem({ time: '09:00' })];
    const before = [...items];
    sortItems(items);
    expect(items).toEqual(before);
  });
});

describe('groupByDate', () => {
  it('orders today, then upcoming ascending, then past most-recent-first', () => {
    const items = [
      makeItem({ date: '2026-12-01' }),
      makeItem({ date: '2026-12-20' }),
      makeItem({ date: '2026-12-14' }),
      makeItem({ date: '2026-12-10' }),
      makeItem({ date: '2026-12-15' }),
    ];
    expect(groupByDate(items, now).map((g) => g.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-20',
      '2026-12-10',
      '2026-12-01',
    ]);
  });

  it('sorts items inside each group', () => {
    const a = makeItem({ date: '2026-12-14', title: 'done', done: true, time: '06:00' });
    const b = makeItem({ date: '2026-12-14', title: 'untimed' });
    const c = makeItem({ date: '2026-12-14', title: 'timed', time: '10:00' });
    const [group] = groupByDate([a, b, c], now);
    expect(group.items.map((i) => i.title)).toEqual(['timed', 'untimed', 'done']);
  });

  it('puts 23:59 and 00:01 items on their own calendar days', () => {
    const lateTonight = makeItem({ title: 'late', date: '2026-12-14', time: '23:59' });
    const earlyTomorrow = makeItem({ title: 'early', date: '2026-12-15', time: '00:01' });
    const groups = groupByDate([earlyTomorrow, lateTonight], new Date(2026, 11, 14, 23, 59));
    expect(groups.map((g) => [g.date, g.items.map((i) => i.title)])).toEqual([
      ['2026-12-14', ['late']],
      ['2026-12-15', ['early']],
    ]);
  });

  it('re-groups correctly just after midnight', () => {
    const items = [makeItem({ date: '2026-12-14' }), makeItem({ date: '2026-12-15' })];
    const groups = groupByDate(items, new Date(2026, 11, 15, 0, 1));
    expect(groups.map((g) => g.date)).toEqual(['2026-12-15', '2026-12-14']);
  });

  it('returns no groups for no items', () => {
    expect(groupByDate([], now)).toEqual([]);
  });

  it('labels past groups Overdue only while something is open', () => {
    const open = groupByDate([makeItem({ date: '2026-12-10' })], now)[0];
    const done = groupByDate([makeItem({ date: '2026-12-10', done: true })], now)[0];
    expect(groupLabel(open, now).sub).toBe('Overdue');
    expect(groupLabel(done, now).sub).toBe('Past');
    expect(groupLabel(groupByDate([makeItem()], now)[0], now).title).toBe('Today');
  });
});

describe('isOverdue', () => {
  it('is true only for open items before today', () => {
    expect(isOverdue(makeItem({ date: '2026-12-13' }), now)).toBe(true);
    expect(isOverdue(makeItem({ date: '2026-12-13', done: true }), now)).toBe(false);
    expect(isOverdue(makeItem({ date: '2026-12-14' }), now)).toBe(false);
    expect(isOverdue(makeItem({ date: '2026-12-15' }), now)).toBe(false);
  });

  it('does not flag a today item whose time has already passed', () => {
    const item = makeItem({ date: '2026-12-14', time: '00:01' });
    expect(isOverdue(item, new Date(2026, 11, 14, 23, 59))).toBe(false);
  });

  it('flags it once the day has rolled over', () => {
    const item = makeItem({ date: '2026-12-14', time: '23:59' });
    expect(isOverdue(item, new Date(2026, 11, 15, 0, 1))).toBe(true);
  });
});

describe('summarize', () => {
  it('counts due today, meetings today and open items', () => {
    const items = [
      makeItem({ date: '2026-12-14', kind: 'meeting', time: '09:00' }),
      makeItem({ date: '2026-12-14', done: true }),
      makeItem({ date: '2026-12-15' }),
      makeItem({ date: '2026-12-14', category: 'personal', kind: 'meeting', time: '12:00' }),
    ];
    expect(summarize(items, 'all', now)).toEqual({ dueToday: 3, meetingsToday: 2, open: 3 });
    expect(summarize(items, 'personal', now)).toEqual({ dueToday: 1, meetingsToday: 1, open: 1 });
  });
});

describe('emptyState', () => {
  it('welcomes the user when there are no items at all', () => {
    const s = emptyState(f('today'), 0);
    expect(s.message).toMatch(/nothing planned/i);
    expect(s.canReset).toBe(false);
  });

  it('explains each view and offers a reset when filters narrow the list', () => {
    expect(emptyState(f('today'), 5).message).toBe('No items for today.');
    expect(emptyState(f('upcoming', 'work'), 5).message).toBe('No upcoming work items.');
    expect(emptyState(f('overdue', 'personal'), 5).message).toMatch(/caught up/);
    expect(emptyState(f('done'), 5).message).toBe('No completed items yet.');
    expect(emptyState(f('today'), 5).canReset).toBe(true);
    expect(emptyState(f('all', 'work'), 5).canReset).toBe(true);
  });

  it('does not offer a reset when nothing is filtered', () => {
    expect(emptyState(f('all'), 5).canReset).toBe(false);
  });
});

describe('creating, editing and ids', () => {
  const draft: ItemDraft = {
    title: '  Plan trip  ',
    kind: 'reminder',
    category: 'personal',
    date: '2026-12-20',
    time: '',
    notes: '',
  };

  it('creates an open, trimmed item stamped with the clock', () => {
    const item = createItem(draft, 'abc', now);
    expect(item).toMatchObject({
      id: 'abc',
      title: 'Plan trip',
      done: false,
      createdAt: now.toISOString(),
    });
    expect(item.time).toBeUndefined();
    expect(item.notes).toBeUndefined();
  });

  it('generates real UUIDs and never reuses an existing id', () => {
    expect(generateId([])).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const queue = ['dup', 'dup', 'fresh'];
    expect(generateId(['dup'], () => queue.shift()!)).toBe('fresh');
  });

  it('editing keeps ids, order, count, done flag and createdAt', () => {
    const items = [makeItem({ id: 'a', done: true }), makeItem({ id: 'b' }), makeItem({ id: 'c' })];
    const edited = updateItem(items, 'a', draft);
    expect(edited.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(new Set(edited.map((i) => i.id)).size).toBe(3);
    expect(edited[0]).toMatchObject({
      title: 'Plan trip',
      done: true,
      createdAt: items[0].createdAt,
    });
    expect(edited[1]).toBe(items[1]);
  });

  it('editing an unknown id changes nothing', () => {
    const items = [makeItem({ id: 'a' })];
    expect(updateItem(items, 'zzz', draft)).toEqual(items);
  });

  it('toggles done without touching other items', () => {
    const items = [makeItem({ id: 'a' }), makeItem({ id: 'b' })];
    const next = setDone(items, 'a', true);
    expect(next[0].done).toBe(true);
    expect(next[1]).toBe(items[1]);
    expect(items[0].done).toBe(false);
  });
});

describe('delete and undo', () => {
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((id) => makeItem({ id }));
  const ids = (items: (typeof a)[]) => items.map((i) => i.id);

  it('removes the item and remembers the original order', () => {
    const r = removeItem([a, b, c], 'b');
    expect(ids(r.items)).toEqual(['a', 'c']);
    expect(r.removed).toBe(b);
    expect(r.order).toEqual(['a', 'b', 'c']);
  });

  it('removing an unknown id is a no-op', () => {
    const r = removeItem([a, b], 'zzz');
    expect(r.removed).toBeUndefined();
    expect(ids(r.items)).toEqual(['a', 'b']);
  });

  it('restores in the original position (start, middle, end)', () => {
    for (const id of ['a', 'b', 'd']) {
      const r = removeItem([a, b, c, d], id);
      expect(ids(restoreItem(r.items, r.removed!, r.order))).toEqual(['a', 'b', 'c', 'd']);
    }
  });

  it('restores several deletions correctly in any undo order', () => {
    const first = removeItem([a, b, c, d], 'b');
    const second = removeItem(first.items, 'c', first.order);
    const undoCThenB = restoreItem(restoreItem(second.items, c, second.order), b, second.order);
    const undoBThenC = restoreItem(restoreItem(second.items, b, second.order), c, second.order);
    expect(ids(undoCThenB)).toEqual(['a', 'b', 'c', 'd']);
    expect(ids(undoBThenC)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('never creates a duplicate if the item is already back', () => {
    const r = removeItem([a, b], 'a');
    const once = restoreItem(r.items, a, r.order);
    expect(ids(restoreItem(once, a, r.order))).toEqual(['a', 'b']);
  });
});
