import type { DayGroup, Filters, Item, ItemDraft, Summary } from '@types';
import { CATEGORIES } from '@config';
import { classifyDate, formatDayLabel, todayISO } from './dates';
import { normalizeFields } from './validation';

/* ---------------- sorting, filtering, grouping ---------------- */

/** Open before done, timed before untimed, earlier time first, then oldest first. */
export function compareItems(a: Item, b: Item): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (!!a.time !== !!b.time) return a.time ? -1 : 1;
  if (a.time && b.time && a.time !== b.time) return a.time < b.time ? -1 : 1;
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
}

export function sortItems(items: Item[]): Item[] {
  return [...items].sort(compareItems);
}

/** An open item whose date is before today. Items due today are never overdue. */
export function isOverdue(item: Item, now: Date): boolean {
  return !item.done && classifyDate(item.date, now) === 'overdue';
}

export function filterItems(items: Item[], filters: Filters, now: Date): Item[] {
  return items.filter((item) => {
    if (filters.category !== 'all' && item.category !== filters.category) return false;
    switch (filters.view) {
      case 'today':
        return classifyDate(item.date, now) === 'today';
      case 'upcoming':
        return classifyDate(item.date, now) === 'upcoming';
      case 'overdue':
        return isOverdue(item, now);
      case 'done':
        return item.done;
      case 'all':
        return true;
    }
  });
}

/** Today first, then future days soonest-first, then past days most-recent-first. */
function compareDays(a: string, b: string, now: Date): number {
  const rank = { today: 0, upcoming: 1, overdue: 2 } as const;
  const ra = rank[classifyDate(a, now)];
  const rb = rank[classifyDate(b, now)];
  if (ra !== rb) return ra - rb;
  if (a === b) return 0;
  return ra === 2 ? (a < b ? 1 : -1) : a < b ? -1 : 1;
}

export function groupByDate(items: Item[], now: Date): DayGroup[] {
  const byDate = new Map<string, Item[]>();
  for (const item of items) {
    const list = byDate.get(item.date);
    if (list) list.push(item);
    else byDate.set(item.date, [item]);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => compareDays(a, b, now))
    .map(([date, list]) => ({ date, items: sortItems(list) }));
}

/** Heading text for a day group. Past days with open items read "Overdue". */
export function groupLabel(group: DayGroup, now: Date): { title: string; sub: string } {
  const label = formatDayLabel(group.date, now);
  if (classifyDate(group.date, now) === 'overdue') {
    const open = group.items.some((i) => !i.done);
    return { title: label.title, sub: open ? 'Overdue' : 'Past' };
  }
  return label;
}

export function summarize(items: Item[], category: Filters['category'], now: Date): Summary {
  const today = todayISO(now);
  const scoped = items.filter((i) => category === 'all' || i.category === category);
  return {
    dueToday: scoped.filter((i) => i.date === today).length,
    meetingsToday: scoped.filter((i) => i.date === today && i.kind === 'meeting').length,
    open: scoped.filter((i) => !i.done).length,
  };
}

/* ---------------- empty states ---------------- */

export interface EmptyState {
  message: string;
  hint: string;
  /** Offer a "show everything" button because filters are narrowing the list. */
  canReset: boolean;
}

export function emptyState(filters: Filters, totalItems: number): EmptyState {
  if (totalItems === 0) {
    return {
      message: 'Nothing planned yet.',
      hint: 'Add your first task, meeting or reminder above.',
      canReset: false,
    };
  }
  const categoryLabel = CATEGORIES.find((c) => c.value === filters.category)?.label.toLowerCase();
  const scope = categoryLabel ? `${categoryLabel} items` : 'items';
  const messages = {
    today: `No ${scope} for today.`,
    upcoming: `No upcoming ${scope}.`,
    overdue: `No overdue ${scope}. You're all caught up.`,
    done: `No completed ${scope} yet.`,
    all: `No ${scope} found.`,
  } as const;
  const canReset = filters.view !== 'all' || filters.category !== 'all';
  return {
    message: messages[filters.view],
    hint: canReset ? 'Try a different view or category.' : 'Add something above to get started.',
    canReset,
  };
}

/* ---------------- creating and changing items (all return new arrays) ---------------- */

/** Fallback for non-secure contexts (e.g. plain http on a LAN address) where randomUUID is missing. */
function fallbackUUID(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A new id that is guaranteed not to collide with `existing`. */
export function generateId(
  existing: Iterable<string>,
  makeId: () => string = () =>
    typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : fallbackUUID(),
): string {
  const taken = new Set(existing);
  let id = makeId();
  while (taken.has(id)) id = makeId();
  return id;
}

/** Builds a new open item from a validated draft. */
export function createItem(draft: ItemDraft, id: string, now: Date): Item {
  return { id, ...normalizeFields(draft), done: false, createdAt: now.toISOString() };
}

/** Applies a validated draft to one item. The id, done flag and createdAt never change. */
export function updateItem(items: Item[], id: string, draft: ItemDraft): Item[] {
  const fields = normalizeFields(draft);
  return items.map((item) => (item.id === id ? { ...item, ...fields } : item));
}

export function setDone(items: Item[], id: string, done: boolean): Item[] {
  return items.map((item) => (item.id === id ? { ...item, done } : item));
}

export interface Removal {
  items: Item[];
  removed: Item | undefined;
  /** Ids in their original order, used to put the item back in the same spot. */
  order: string[];
}

/**
 * Removes one item. `order` is the full original ordering of ids; pass the
 * previous removal's `order` when other deletions can still be undone, so every
 * pending item keeps its place. It defaults to the current items' order.
 */
export function removeItem(
  items: Item[],
  id: string,
  order: string[] = items.map((i) => i.id),
): Removal {
  return {
    items: items.filter((i) => i.id !== id),
    removed: items.find((i) => i.id === id),
    order,
  };
}

/**
 * Puts a removed item back right after the nearest item that preceded it in the
 * original order and still exists (or at the start if none do). Doing this by
 * neighbour rather than by index keeps several undos correct in any order.
 * Does nothing if an item with that id is already present.
 */
export function restoreItem(items: Item[], removed: Item, order: string[]): Item[] {
  if (items.some((i) => i.id === removed.id)) return items;
  const position = order.indexOf(removed.id);
  const present = new Set(items.map((i) => i.id));
  let insertAt = 0;
  for (let i = position - 1; i >= 0; i--) {
    if (present.has(order[i])) {
      insertAt = items.findIndex((it) => it.id === order[i]) + 1;
      break;
    }
  }
  return [...items.slice(0, insertAt), removed, ...items.slice(insertAt)];
}
