import { describe, expect, it } from 'vitest';
import { SITE } from '@config';
import { fakeStorage, makeItem } from './fixtures';
import { loadItems, saveItems } from './storage';

const KEY = SITE.storageKey;
const stored = (value: unknown) =>
  fakeStorage({ [KEY]: typeof value === 'string' ? value : JSON.stringify(value) });

describe('loadItems', () => {
  it('loads valid versioned data', () => {
    const items = [makeItem(), makeItem({ kind: 'meeting', time: '10:00' })];
    const result = loadItems(stored({ version: 1, items }));
    expect(result.status).toBe('ok');
    expect(result.items).toEqual(items);
    expect(result.notice).toBeUndefined();
  });

  it('treats a missing key as an empty first run, without a notice', () => {
    const result = loadItems(fakeStorage());
    expect(result).toEqual({ items: [], status: 'missing' });
  });

  it('falls back to empty with a notice for corrupted JSON, and keeps a backup', () => {
    const storage = stored('{"version":1,"items":[');
    const result = loadItems(storage);
    expect(result.items).toEqual([]);
    expect(result.status).toBe('corrupted');
    expect(result.notice).toMatch(/couldn’t be read/);
    expect(storage.data.get(`${KEY}:backup`)).toBe('{"version":1,"items":[');
    // the original is left untouched until the user saves something new
    expect(storage.data.get(KEY)).toBe('{"version":1,"items":[');
  });

  it('handles an empty string and non-object JSON as corrupted', () => {
    for (const raw of ['', 'null', '42', '"text"', 'true']) {
      const result = loadItems(stored(raw));
      expect(result.items, raw).toEqual([]);
      expect(result.status, raw).toBe('corrupted');
      expect(result.notice, raw).toBeTruthy();
    }
  });

  it('rejects an object without a version or without an items array', () => {
    expect(loadItems(stored({ items: [] })).status).toBe('corrupted');
    expect(loadItems(stored({ version: 1 })).status).toBe('corrupted');
    expect(loadItems(stored({ version: 1, items: 'nope' })).status).toBe('corrupted');
  });

  it('falls back to empty with a notice for an unknown version', () => {
    for (const version of [2, 0, '1', null]) {
      const storage = stored({ version, items: [makeItem()] });
      const result = loadItems(storage);
      expect(result.items, String(version)).toEqual([]);
      expect(result.status).toBe('unsupported-version');
      expect(result.notice).toMatch(/different version/);
      expect(storage.data.has(`${KEY}:backup`)).toBe(true);
    }
  });

  it('skips invalid items but keeps the valid ones, with a notice', () => {
    const good = makeItem();
    const storage = stored({
      version: 1,
      items: [good, { id: 'x' }, 'junk', { ...good, id: 'other', kind: 'meeting' }],
    });
    const result = loadItems(storage);
    expect(result.items).toEqual([good]);
    expect(result.notice).toBe('3 saved items couldn’t be read and were skipped.');
    expect(storage.data.has(`${KEY}:backup`)).toBe(true);
  });

  it('drops items that repeat an id', () => {
    const a = makeItem({ id: 'same', title: 'one' });
    const b = makeItem({ id: 'same', title: 'two' });
    const result = loadItems(stored({ version: 1, items: [a, b] }));
    expect(result.items).toEqual([a]);
    expect(result.notice).toBe('1 saved item couldn’t be read and was skipped.');
  });

  it('upgrades the legacy un-versioned array in memory', () => {
    const items = [makeItem()];
    const result = loadItems(stored(items));
    expect(result.status).toBe('migrated');
    expect(result.items).toEqual(items);
    expect(result.notice).toBeUndefined();
  });

  it('reports unavailable storage (null, or a getItem that throws)', () => {
    expect(loadItems(null).status).toBe('unavailable');
    const storage = fakeStorage();
    storage.failWith.get = new Error('SecurityError');
    const result = loadItems(storage);
    expect(result.status).toBe('unavailable');
    expect(result.notice).toMatch(/unavailable/);
  });

  it('still returns a result when the backup write itself fails', () => {
    const storage = stored('{oops');
    storage.failWith.set = new Error('full');
    const result = loadItems(storage);
    expect(result.status).toBe('corrupted');
    expect(result.notice).not.toMatch(/backup/);
  });
});

describe('saveItems', () => {
  it('writes { version: 1, items } and round-trips', () => {
    const storage = fakeStorage();
    const items = [makeItem(), makeItem({ done: true })];
    expect(saveItems(storage, items)).toEqual({ ok: true });
    expect(JSON.parse(storage.data.get(KEY)!)).toEqual({ version: 1, items });
    expect(loadItems(storage).items).toEqual(items);
  });

  it('reports a full quota with a helpful message instead of throwing', () => {
    const storage = fakeStorage();
    storage.failWith.set = Object.assign(new Error('full'), { name: 'QuotaExceededError' });
    const result = saveItems(storage, [makeItem()]);
    expect(result).toMatchObject({ ok: false, reason: 'quota' });
    expect(!result.ok && result.message).toMatch(/full/);
  });

  it('reports other write errors', () => {
    const storage = fakeStorage();
    storage.failWith.set = new Error('denied');
    expect(saveItems(storage, [])).toMatchObject({ ok: false, reason: 'unknown' });
  });

  it('reports disabled storage', () => {
    expect(saveItems(null, [])).toMatchObject({ ok: false, reason: 'unavailable' });
  });
});
