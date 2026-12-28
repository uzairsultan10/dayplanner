export type ItemKind = 'task' | 'meeting' | 'reminder';
export type Category = 'work' | 'personal';

/** A single planner entry. `date` is YYYY-MM-DD, `time` is HH:MM (24h). */
export interface Item {
  id: string;
  title: string;
  kind: ItemKind;
  category: Category;
  date: string;
  /** Optional for tasks and reminders, required for meetings. */
  time?: string;
  notes?: string;
  done: boolean;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

export type ViewFilter = 'today' | 'upcoming' | 'overdue' | 'done' | 'all';
export type CategoryFilter = 'all' | Category;

export interface Filters {
  view: ViewFilter;
  category: CategoryFilter;
}

/** Where a date sits relative to "today" in the user's local timezone. */
export type DateStatus = 'today' | 'upcoming' | 'overdue';

/** Raw values as typed into the add/edit form. */
export interface ItemDraft {
  title: string;
  kind: ItemKind;
  category: Category;
  date: string;
  time: string;
  notes: string;
}

/** Field name -> message. Only fields that failed validation are present. */
export interface DraftErrors {
  title?: string;
  kind?: string;
  category?: string;
  date?: string;
  time?: string;
  notes?: string;
}

export interface Summary {
  dueToday: number;
  meetingsToday: number;
  open: number;
}

export interface DayGroup {
  date: string;
  items: Item[];
}

export interface Option<T extends string> {
  value: T;
  label: string;
}

/* ---- Storage and import/export ---- */

/** The shape written to localStorage and to export files. */
export interface StoredData {
  version: 1;
  items: Item[];
}

export type LoadStatus =
  | 'ok' // current format, loaded fine
  | 'missing' // nothing saved yet (normal on first run)
  | 'migrated' // legacy un-versioned array, upgraded in memory
  | 'corrupted' // unreadable JSON or wrong shape
  | 'unsupported-version' // written by a newer/unknown format
  | 'unavailable'; // localStorage is disabled or blocked

export interface LoadResult {
  items: Item[];
  status: LoadStatus;
  /** Short message to show the user, if anything needs their attention. */
  notice?: string;
}

export type SaveResult =
  { ok: true } | { ok: false; reason: 'quota' | 'unavailable' | 'unknown'; message: string };

export interface RejectedItem {
  /** Zero-based position in the source list. */
  index: number;
  /** Title if readable, otherwise "Item N". */
  label: string;
  reasons: string[];
}

export type ImportMode = 'merge' | 'replace';
