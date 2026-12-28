import type { DraftErrors, ItemDraft, Option } from '@types';
import { CATEGORIES, KINDS } from '@config';

/** querySelector that throws a clear error if the markup is missing. */
export function must<T extends Element>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Day Planner: missing element ${selector}`);
  return el;
}

/** Narrows an untrusted value to one of the known option values. */
export function pick<T extends string>(value: unknown, options: Option<T>[], fallback: T): T {
  return options.find((o) => o.value === value)?.value ?? fallback;
}

export interface Fields {
  title: HTMLInputElement;
  kind: HTMLSelectElement;
  category: HTMLSelectElement;
  date: HTMLInputElement;
  time: HTMLInputElement;
  notes: HTMLTextAreaElement;
}

export function fieldsOf(scope: ParentNode): Fields {
  return {
    title: must('[data-field="title"]', scope),
    kind: must('[data-field="kind"]', scope),
    category: must('[data-field="category"]', scope),
    date: must('[data-field="date"]', scope),
    time: must('[data-field="time"]', scope),
    notes: must('[data-field="notes"]', scope),
  };
}

export function readDraft(scope: ParentNode): ItemDraft {
  const f = fieldsOf(scope);
  return {
    title: f.title.value,
    kind: pick(f.kind.value, KINDS, 'task'),
    category: pick(f.category.value, CATEGORIES, 'work'),
    date: f.date.value,
    time: f.time.value,
    notes: f.notes.value,
  };
}

export function writeDraft(scope: ParentNode, draft: ItemDraft): void {
  const f = fieldsOf(scope);
  f.title.value = draft.title;
  f.kind.value = draft.kind;
  f.category.value = draft.category;
  f.date.value = draft.date;
  f.time.value = draft.time;
  f.notes.value = draft.notes;
  syncTimeRequirement(scope);
}

/** Meetings need a time, so flag the field as required only for them. */
export function syncTimeRequirement(scope: ParentNode): void {
  const f = fieldsOf(scope);
  const required = f.kind.value === 'meeting';
  f.time.setAttribute('aria-required', String(required));
  must('[data-role="time-hint"]', scope).textContent = required ? '(required)' : '(optional)';
}

/** Shows or hides inline errors and focuses the first invalid field. */
export function showErrors(scope: ParentNode, errors: DraftErrors): void {
  const f = fieldsOf(scope);
  let firstInvalid: HTMLElement | null = null;
  for (const key of ['title', 'date', 'time'] as const) {
    const message = errors[key];
    const errorEl = must<HTMLElement>(`[data-error="${key}"]`, scope);
    errorEl.textContent = message ?? '';
    errorEl.hidden = !message;
    if (message) {
      f[key].setAttribute('aria-invalid', 'true');
      firstInvalid ??= f[key];
    } else {
      f[key].removeAttribute('aria-invalid');
    }
  }
  firstInvalid?.focus();
}

export function clearErrors(scope: ParentNode): void {
  showErrors(scope, {});
}
