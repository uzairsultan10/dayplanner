import type { ImportMode, Item, RejectedItem, StoredData } from '@types';
import { STORAGE_VERSION } from '@config';
import { todayISO } from './dates';
import { validateItems } from './validation';

/** e.g. day-planner-2026-12-14.json (local date). */
export function exportFilename(now: Date): string {
  return `day-planner-${todayISO(now)}.json`;
}

export function serializeExport(items: Item[]): string {
  const data: StoredData = { version: STORAGE_VERSION, items };
  return JSON.stringify(data, null, 2);
}

export type ImportParse =
  { ok: false; error: string } | { ok: true; valid: Item[]; rejected: RejectedItem[] };

/**
 * Reads an import file's text. Accepts a Day Planner export ({ version, items })
 * or a bare array of items, and validates every item with the standard rules.
 */
export function parseImport(text: string): ImportParse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file isn’t valid JSON.' };
  }

  let list: unknown;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (typeof parsed === 'object' && parsed !== null && 'items' in parsed) {
    const version = (parsed as { version?: unknown }).version;
    if (version !== STORAGE_VERSION) {
      return {
        ok: false,
        error: `Unsupported file version (${String(version ?? 'none')}). This app reads version ${STORAGE_VERSION}.`,
      };
    }
    list = (parsed as { items: unknown }).items;
  } else {
    return { ok: false, error: 'That file doesn’t look like a Day Planner export.' };
  }

  if (!Array.isArray(list)) {
    return { ok: false, error: 'That file doesn’t look like a Day Planner export.' };
  }
  const { valid, rejected } = validateItems(list);
  return { ok: true, valid, rejected };
}

export interface ImportApplied {
  items: Item[];
  /** Items from the file that are now in the list. */
  added: number;
  /** Merge only: file items skipped because that id already exists. */
  skipped: number;
}

/**
 * Combines imported items with the current list.
 * - replace: the imported items become the whole list.
 * - merge: existing items are kept untouched; imported items whose id already
 *   exists are skipped, so an id never appears twice.
 */
export function applyImport(existing: Item[], incoming: Item[], mode: ImportMode): ImportApplied {
  if (mode === 'replace') return { items: [...incoming], added: incoming.length, skipped: 0 };

  const ids = new Set(existing.map((i) => i.id));
  const fresh: Item[] = [];
  for (const item of incoming) {
    if (ids.has(item.id)) continue;
    ids.add(item.id);
    fresh.push(item);
  }
  return {
    items: [...existing, ...fresh],
    added: fresh.length,
    skipped: incoming.length - fresh.length,
  };
}
