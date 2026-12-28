import type { Category, CategoryFilter, ItemKind, Option, ViewFilter } from '@types';

export const SITE = {
  name: 'Day Planner',
  tagline: 'Tasks, meetings and reminders for work and life.',
  description: 'A small personal planner. Everything is stored in your browser.',
  /** localStorage key. The data inside carries its own `version` field. */
  storageKey: 'day-planner:items:v1',
} as const;

export const KINDS: Option<ItemKind>[] = [
  { value: 'task', label: 'Task' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'reminder', label: 'Reminder' },
];

export const CATEGORIES: Option<Category>[] = [
  { value: 'work', label: 'Work' },
  { value: 'personal', label: 'Personal' },
];

export const VIEWS: Option<ViewFilter>[] = [
  { value: 'today', label: 'Today' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'done', label: 'Done' },
  { value: 'all', label: 'All' },
];

export const CATEGORY_FILTERS: Option<CategoryFilter>[] = [
  { value: 'all', label: 'All' },
  ...CATEGORIES,
];

export const DEFAULT_FILTERS = { view: 'today', category: 'all' } as const;

export const LIMITS = {
  title: 120,
  notes: 500,
} as const;

/**
 * Badge tone classes. Kept as full strings so Tailwind can detect them.
 * The planner script applies these to the empty <Badge /> shells.
 */
export const BADGE_STYLES: Record<ItemKind | Category, string> = {
  task: 'bg-zinc-800 text-zinc-300 ring-zinc-700',
  meeting: 'bg-sky-500/10 text-sky-300 ring-sky-500/30',
  reminder: 'bg-amber-500/10 text-amber-300 ring-amber-500/30',
  work: 'bg-violet-500/10 text-violet-300 ring-violet-500/30',
  personal: 'bg-emerald-500/10 text-emerald-300 ring-emerald-500/30',
};

/** Colour of the bar on the left edge of an item row, by kind. */
export const KIND_ACCENT: Record<ItemKind, string> = {
  task: 'before:bg-zinc-600',
  meeting: 'before:bg-sky-400',
  reminder: 'before:bg-amber-400',
};

/** Version of the JSON written to localStorage and export files. */
export const STORAGE_VERSION = 1;

/** How long the "Deleted" toast with Undo stays up, in milliseconds. */
export const UNDO_TIMEOUT_MS = 5000;

/** Import files larger than this are refused. */
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
