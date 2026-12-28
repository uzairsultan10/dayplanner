import type { Category, DraftErrors, Item, ItemDraft, ItemKind, RejectedItem } from '@types';
import { CATEGORIES, KINDS, LIMITS } from '@config';
import { isValidDate } from './dates';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidTime(value: unknown): value is string {
  return typeof value === 'string' && TIME_RE.test(value);
}

export function isItemKind(value: unknown): value is ItemKind {
  return KINDS.some((k) => k.value === value);
}

export function isCategory(value: unknown): value is Category {
  return CATEGORIES.some((c) => c.value === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Missing, null and "" all mean "not provided" for optional fields. */
function isBlank(value: unknown): boolean {
  return value === undefined || value === null || value === '';
}

/** Untyped field values, as found in a form or a parsed JSON file. */
export interface FieldInput {
  title?: unknown;
  kind?: unknown;
  category?: unknown;
  date?: unknown;
  time?: unknown;
  notes?: unknown;
}

/**
 * Validates the user-editable fields. Used by the add/edit forms, by storage
 * and by import, so every path enforces the same rules.
 */
export function validateFields(input: FieldInput): DraftErrors {
  const errors: DraftErrors = {};

  if (typeof input.title !== 'string') errors.title = 'Enter a title.';
  else if (input.title.trim() === '') errors.title = 'Enter a title.';
  else if (input.title.trim().length > LIMITS.title)
    errors.title = `Keep the title under ${LIMITS.title} characters.`;

  if (!isItemKind(input.kind)) errors.kind = 'Choose task, meeting or reminder.';
  if (!isCategory(input.category)) errors.category = 'Choose work or personal.';
  if (!isValidDate(input.date)) errors.date = 'Choose a valid date.';

  if (isBlank(input.time)) {
    if (input.kind === 'meeting') errors.time = 'Meetings need a time.';
  } else if (!isValidTime(input.time)) {
    errors.time = 'Enter a valid time (HH:MM).';
  }

  if (!isBlank(input.notes)) {
    if (typeof input.notes !== 'string') errors.notes = 'Notes must be text.';
    else if (input.notes.trim().length > LIMITS.notes)
      errors.notes = `Keep notes under ${LIMITS.notes} characters.`;
  }

  return errors;
}

export function validateDraft(draft: ItemDraft): DraftErrors {
  return validateFields(draft);
}

export function hasErrors(errors: DraftErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** Trims text and drops empty optionals. Call only after validation passes. */
export function normalizeFields(
  input: ItemDraft,
): Pick<Item, 'title' | 'kind' | 'category' | 'date' | 'time' | 'notes'> {
  const notes = input.notes.trim();
  return {
    title: input.title.trim(),
    kind: input.kind,
    category: input.category,
    date: input.date,
    time: input.time || undefined,
    notes: notes || undefined,
  };
}

export type ItemValidation = { ok: true; item: Item } | { ok: false; reasons: string[] };

/** Validates one untrusted value (from storage or an import file) as a full Item. */
export function validateItem(value: unknown): ItemValidation {
  if (!isRecord(value)) return { ok: false, reasons: ['Not an object.'] };

  const reasons = Object.values(validateFields(value));
  if (typeof value.id !== 'string' || value.id.trim() === '') reasons.push('Missing id.');
  if (typeof value.done !== 'boolean') reasons.push('"done" must be true or false.');
  if (typeof value.createdAt !== 'string' || Number.isNaN(Date.parse(value.createdAt)))
    reasons.push('"createdAt" must be an ISO date-time.');
  if (reasons.length > 0) return { ok: false, reasons };

  const fields = normalizeFields({
    title: value.title as string,
    kind: value.kind as ItemKind,
    category: value.category as Category,
    date: value.date as string,
    time: isBlank(value.time) ? '' : (value.time as string),
    notes: isBlank(value.notes) ? '' : (value.notes as string),
  });
  return {
    ok: true,
    item: {
      id: value.id as string,
      ...fields,
      done: value.done as boolean,
      createdAt: value.createdAt as string,
    },
  };
}

/** Validates a list. Invalid entries and repeated ids are rejected with reasons. */
export function validateItems(values: unknown[]): { valid: Item[]; rejected: RejectedItem[] } {
  const valid: Item[] = [];
  const rejected: RejectedItem[] = [];
  const seen = new Set<string>();

  values.forEach((value, index) => {
    const result = validateItem(value);
    const title =
      isRecord(value) && typeof value.title === 'string' && value.title.trim()
        ? `“${value.title.trim().slice(0, 40)}”`
        : `Item ${index + 1}`;

    if (!result.ok) {
      rejected.push({ index, label: title, reasons: result.reasons });
    } else if (seen.has(result.item.id)) {
      rejected.push({ index, label: title, reasons: ['Duplicate id.'] });
    } else {
      seen.add(result.item.id);
      valid.push(result.item);
    }
  });

  return { valid, rejected };
}
