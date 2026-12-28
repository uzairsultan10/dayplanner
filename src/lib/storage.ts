import type { LoadResult, SaveResult } from '@types';
import { SITE, STORAGE_VERSION } from '@config';
import type { Item } from '@types';
import { validateItems } from './validation';

/** The slice of the Web Storage API we use, so tests can pass a fake. */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;

/** localStorage, or null when the browser blocks access to it entirely. */
export function getBrowserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const UNAVAILABLE_NOTICE = 'Browser storage is unavailable, so your items won’t be saved.';

function backupKey(key: string): string {
  return `${key}:backup`;
}

/** Keeps the unreadable raw data aside so the next save can't destroy it. */
function keepBackup(storage: StorageLike, key: string, raw: string): boolean {
  try {
    storage.setItem(backupKey(key), raw);
    return true;
  } catch {
    return false;
  }
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * Loads saved items. Never throws: missing, corrupted, unreadable or
 * wrong-version data all come back as a usable result (an empty list plus a
 * notice where the user should know about it).
 */
export function loadItems(storage: StorageLike | null, key: string = SITE.storageKey): LoadResult {
  if (!storage) return { items: [], status: 'unavailable', notice: UNAVAILABLE_NOTICE };

  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { items: [], status: 'unavailable', notice: UNAVAILABLE_NOTICE };
  }
  if (raw === null) return { items: [], status: 'missing' };

  const unreadable = (status: 'corrupted' | 'unsupported-version', why: string): LoadResult => {
    const kept = keepBackup(storage, key, raw);
    return {
      items: [],
      status,
      notice: `${why} Starting with an empty list.${kept ? ' A backup copy was kept in this browser.' : ''}`,
    };
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return unreadable('corrupted', 'Your saved data couldn’t be read.');
  }

  // Legacy format: a bare array written before versioning existed. Upgrade it in memory.
  if (Array.isArray(parsed)) {
    const { valid, rejected } = validateItems(parsed);
    if (rejected.length === 0) return { items: valid, status: 'migrated' };
    keepBackup(storage, key, raw);
    return {
      items: valid,
      status: 'migrated',
      notice: `${plural(rejected.length, 'saved item')} couldn’t be read and ${rejected.length === 1 ? 'was' : 'were'} skipped.`,
    };
  }

  if (typeof parsed !== 'object' || parsed === null || !('version' in parsed)) {
    return unreadable('corrupted', 'Your saved data isn’t in a format Day Planner recognises.');
  }
  const data = parsed as { version: unknown; items?: unknown };

  if (data.version !== STORAGE_VERSION) {
    return unreadable(
      'unsupported-version',
      'Your saved data was written by a different version of Day Planner.',
    );
  }
  if (!Array.isArray(data.items)) {
    return unreadable('corrupted', 'Your saved data is incomplete.');
  }

  const { valid, rejected } = validateItems(data.items);
  if (rejected.length === 0) return { items: valid, status: 'ok' };
  keepBackup(storage, key, raw);
  return {
    items: valid,
    status: 'ok',
    notice: `${plural(rejected.length, 'saved item')} couldn’t be read and ${rejected.length === 1 ? 'was' : 'were'} skipped.`,
  };
}

function isQuotaError(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === 'QuotaExceededError' || error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}

/** Saves items as { version, items }. Returns a result instead of throwing. */
export function saveItems(
  storage: StorageLike | null,
  items: Item[],
  key: string = SITE.storageKey,
): SaveResult {
  if (!storage) return { ok: false, reason: 'unavailable', message: UNAVAILABLE_NOTICE };
  try {
    storage.setItem(key, JSON.stringify({ version: STORAGE_VERSION, items }));
    return { ok: true };
  } catch (error) {
    if (isQuotaError(error)) {
      return {
        ok: false,
        reason: 'quota',
        message:
          'Browser storage is full, so your latest changes weren’t saved. Export your items to keep a copy.',
      };
    }
    return {
      ok: false,
      reason: 'unknown',
      message:
        'Couldn’t save to this browser. Your latest changes may be lost when you close the page.',
    };
  }
}
