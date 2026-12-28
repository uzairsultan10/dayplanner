import type { Item } from '@types';

let counter = 0;

/** Test helper: a valid open work task for 2026-12-14 with a unique id. */
export function makeItem(overrides: Partial<Item> = {}): Item {
  counter += 1;
  return {
    id: `id-${counter}`,
    title: `Item ${counter}`,
    kind: 'task',
    category: 'work',
    date: '2026-12-14',
    done: false,
    createdAt: `2026-12-01T00:00:${String(counter % 60).padStart(2, '0')}.000Z`,
    ...overrides,
  };
}

/** Test helper: an in-memory Storage stand-in that can be told to fail. */
export function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const failWith: { set?: Error; get?: Error } = {};
  return {
    data,
    failWith,
    getItem(key: string) {
      if (failWith.get) throw failWith.get;
      return data.has(key) ? (data.get(key) as string) : null;
    },
    setItem(key: string, value: string) {
      if (failWith.set) throw failWith.set;
      data.set(key, value);
    },
  };
}
