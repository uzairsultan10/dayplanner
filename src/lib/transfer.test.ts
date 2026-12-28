import { describe, expect, it } from 'vitest';
import { makeItem } from './fixtures';
import { applyImport, exportFilename, parseImport, serializeExport } from './transfer';

describe('export', () => {
  it('names the file with the local date', () => {
    expect(exportFilename(new Date(2026, 11, 4, 23, 59))).toBe('day-planner-2026-12-04.json');
    expect(exportFilename(new Date(2027, 0, 1, 0, 1))).toBe('day-planner-2027-01-01.json');
  });

  it('serializes as { version, items } and round-trips through import', () => {
    const items = [makeItem(), makeItem({ kind: 'meeting', time: '09:00', notes: 'Room 2' })];
    const text = serializeExport(items);
    expect(JSON.parse(text)).toEqual({ version: 1, items });
    const parsed = parseImport(text);
    expect(parsed).toEqual({ ok: true, valid: items, rejected: [] });
  });
});

describe('parseImport', () => {
  it('rejects text that is not JSON', () => {
    expect(parseImport('not json')).toMatchObject({ ok: false });
  });

  it('rejects files that are not exports, or have an unknown version', () => {
    expect(parseImport('{"hello":1}')).toMatchObject({ ok: false });
    expect(parseImport('"text"')).toMatchObject({ ok: false });
    expect(parseImport(JSON.stringify({ version: 2, items: [] }))).toMatchObject({
      ok: false,
      error: expect.stringContaining('version'),
    });
    expect(parseImport(JSON.stringify({ items: [] }))).toMatchObject({ ok: false });
    expect(parseImport(JSON.stringify({ version: 1, items: 'x' }))).toMatchObject({ ok: false });
  });

  it('accepts a bare array of items too', () => {
    const items = [makeItem()];
    expect(parseImport(JSON.stringify(items))).toEqual({ ok: true, valid: items, rejected: [] });
  });

  it('counts valid and rejected items and explains each rejection', () => {
    const good = makeItem({ title: 'Good' });
    const noTime = { ...makeItem({ title: 'Standup' }), kind: 'meeting' };
    const blank = { ...makeItem(), title: '   ' };
    const badDate = { ...makeItem({ title: 'Oops' }), date: '2026-02-30' };
    const result = parseImport(
      JSON.stringify({ version: 1, items: [good, noTime, blank, badDate, null] }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.valid).toEqual([good]);
    expect(result.rejected.map((r) => r.index)).toEqual([1, 2, 3, 4]);
    expect(result.rejected[0]).toMatchObject({
      label: '“Standup”',
      reasons: ['Meetings need a time.'],
    });
    expect(result.rejected[1].reasons).toEqual(['Enter a title.']);
    expect(result.rejected[2].reasons).toEqual(['Choose a valid date.']);
    expect(result.rejected[3].reasons).toEqual(['Not an object.']);
  });

  it('rejects repeated ids inside the file', () => {
    const a = makeItem({ id: 'same' });
    const result = parseImport(JSON.stringify([a, { ...a, title: 'Copy' }]));
    expect(result).toMatchObject({ ok: true });
    if (result.ok) {
      expect(result.valid).toHaveLength(1);
      expect(result.rejected[0].reasons).toEqual(['Duplicate id.']);
    }
  });
});

describe('applyImport', () => {
  const existing = [makeItem({ id: 'a', title: 'Mine A' }), makeItem({ id: 'b', title: 'Mine B' })];

  it('replace swaps the whole list', () => {
    const incoming = [makeItem({ id: 'z' })];
    const result = applyImport(existing, incoming, 'replace');
    expect(result).toEqual({ items: incoming, added: 1, skipped: 0 });
  });

  it('merge appends new items and keeps existing ones', () => {
    const incoming = [makeItem({ id: 'c' }), makeItem({ id: 'd' })];
    const result = applyImport(existing, incoming, 'merge');
    expect(result.items.map((i) => i.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(result).toMatchObject({ added: 2, skipped: 0 });
  });

  it('merge never duplicates an id and keeps the existing copy', () => {
    const incoming = [makeItem({ id: 'a', title: 'Imported A' }), makeItem({ id: 'c' })];
    const result = applyImport(existing, incoming, 'merge');
    expect(result.items.map((i) => i.id)).toEqual(['a', 'b', 'c']);
    expect(result.items[0].title).toBe('Mine A');
    expect(result).toMatchObject({ added: 1, skipped: 1 });
    expect(new Set(result.items.map((i) => i.id)).size).toBe(result.items.length);
  });

  it('merging the same export twice changes nothing the second time', () => {
    const incoming = [makeItem({ id: 'x' })];
    const once = applyImport(existing, incoming, 'merge');
    const twice = applyImport(once.items, incoming, 'merge');
    expect(twice.items).toEqual(once.items);
    expect(twice).toMatchObject({ added: 0, skipped: 1 });
  });

  it('does not mutate the existing list', () => {
    const copy = [...existing];
    applyImport(existing, [makeItem({ id: 'q' })], 'merge');
    expect(existing).toEqual(copy);
  });
});
