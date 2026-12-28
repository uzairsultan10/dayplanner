import { describe, expect, it } from 'vitest';
import type { ItemDraft } from '@types';
import { makeItem } from './fixtures';
import { validateDraft, validateItem, validateItems } from './validation';

const draft = (overrides: Partial<ItemDraft> = {}): ItemDraft => ({
  title: 'Write report',
  kind: 'task',
  category: 'work',
  date: '2026-12-14',
  time: '',
  notes: '',
  ...overrides,
});

describe('validateDraft', () => {
  it('accepts a valid task without a time', () => {
    expect(validateDraft(draft())).toEqual({});
  });

  it('rejects an empty title', () => {
    expect(validateDraft(draft({ title: '' })).title).toBeDefined();
  });

  it('rejects a whitespace-only title', () => {
    expect(validateDraft(draft({ title: '   \t  ' })).title).toBeDefined();
  });

  it('accepts a title with surrounding whitespace', () => {
    expect(validateDraft(draft({ title: '  Call mum  ' }))).toEqual({});
  });

  it('rejects a title that is too long', () => {
    expect(validateDraft(draft({ title: 'x'.repeat(121) })).title).toBeDefined();
  });

  it('requires a time for meetings', () => {
    expect(validateDraft(draft({ kind: 'meeting', time: '' })).time).toBe('Meetings need a time.');
    expect(validateDraft(draft({ kind: 'meeting', time: '09:30' }))).toEqual({});
  });

  it('does not require a time for tasks and reminders', () => {
    expect(validateDraft(draft({ kind: 'reminder', time: '' }))).toEqual({});
  });

  it('rejects malformed or out-of-range times', () => {
    for (const time of ['9:30', '24:00', '12:60', '1230', 'noon', '12:3']) {
      expect(validateDraft(draft({ time })).time, time).toBeDefined();
    }
  });

  it('accepts the edges of the day', () => {
    expect(validateDraft(draft({ time: '00:00' }))).toEqual({});
    expect(validateDraft(draft({ time: '23:59' }))).toEqual({});
  });

  it('rejects invalid dates', () => {
    for (const date of ['', '2026-02-30', '2026-13-01', '14/12/2026', 'not a date']) {
      expect(validateDraft(draft({ date })).date, date).toBeDefined();
    }
  });

  it('reports several problems at once', () => {
    const errors = validateDraft(draft({ title: ' ', kind: 'meeting', date: 'x' }));
    expect(Object.keys(errors).sort()).toEqual(['date', 'time', 'title']);
  });

  it('rejects unknown kinds and categories', () => {
    const bad = { ...draft(), kind: 'party', category: 'hobby' } as unknown as ItemDraft;
    const errors = validateDraft(bad);
    expect(errors.kind).toBeDefined();
    expect(errors.category).toBeDefined();
  });
});

describe('validateItem', () => {
  it('accepts a valid item and trims text', () => {
    const result = validateItem({ ...makeItem({ title: '  Spaced  ', notes: '  hi ' }) });
    expect(result.ok && result.item.title).toBe('Spaced');
    expect(result.ok && result.item.notes).toBe('hi');
  });

  it('drops empty optional fields', () => {
    const result = validateItem({ ...makeItem(), time: '', notes: '   ' });
    expect(result.ok && 'time' in result.item && result.item.time).toBeFalsy();
    expect(result.ok && result.item.notes).toBeUndefined();
  });

  it('rejects non-objects', () => {
    for (const bad of [null, 'x', 5, [], undefined]) expect(validateItem(bad).ok).toBe(false);
  });

  it('rejects a missing id, done flag or createdAt', () => {
    const base = makeItem();
    expect(validateItem({ ...base, id: undefined }).ok).toBe(false);
    expect(validateItem({ ...base, id: '' }).ok).toBe(false);
    expect(validateItem({ ...base, done: 'yes' }).ok).toBe(false);
    expect(validateItem({ ...base, createdAt: 'yesterday' }).ok).toBe(false);
  });

  it('rejects a meeting without a time', () => {
    const result = validateItem({ ...makeItem({ kind: 'meeting' }) });
    expect(result).toMatchObject({ ok: false });
  });
});

describe('validateItems', () => {
  it('separates valid from rejected items with reasons and labels', () => {
    const good = makeItem({ title: 'Good' });
    const { valid, rejected } = validateItems([good, { ...good, id: 'x', title: '' }, 42]);
    expect(valid).toEqual([good]);
    expect(rejected).toHaveLength(2);
    expect(rejected[0].index).toBe(1);
    expect(rejected[0].label).toBe('Item 2');
    expect(rejected[0].reasons.length).toBeGreaterThan(0);
    expect(rejected[1].label).toBe('Item 3');
  });

  it('rejects repeated ids after the first', () => {
    const a = makeItem({ id: 'same', title: 'First' });
    const b = makeItem({ id: 'same', title: 'Second' });
    const { valid, rejected } = validateItems([a, b]);
    expect(valid.map((i) => i.title)).toEqual(['First']);
    expect(rejected[0].reasons).toEqual(['Duplicate id.']);
  });
});
