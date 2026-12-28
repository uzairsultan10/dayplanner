import type { CategoryFilter, DayGroup, Filters, Item, ViewFilter } from '@types';
import {
  BADGE_STYLES,
  KIND_ACCENT,
  CATEGORIES,
  CATEGORY_FILTERS,
  DEFAULT_FILTERS,
  KINDS,
  SITE,
  UNDO_TIMEOUT_MS,
  VIEWS,
} from '@config';
import { formatTime, msUntilNextDay, todayISO } from '../lib/dates';
import {
  createItem,
  emptyState,
  filterItems,
  generateId,
  groupByDate,
  groupLabel,
  isOverdue,
  removeItem,
  restoreItem,
  setDone,
  summarize,
  updateItem,
} from '../lib/items';
import { getBrowserStorage, loadItems, saveItems } from '../lib/storage';
import { hasErrors, validateDraft } from '../lib/validation';
import {
  clearErrors,
  fieldsOf,
  must,
  pick,
  readDraft,
  showErrors,
  syncTimeRequirement,
  writeDraft,
} from './dom';
import { clearNotice, showNotice } from './notices';
import { dismissAllToasts, showUndoToast } from './toast';
import { initTransfer } from './transfer-ui';

/* This file wires the page to the pure functions in src/lib: it reads the DOM,
   calls them, and renders the result. Rules (filtering, sorting, validation,
   storage) live in src/lib so they can be tested without a browser. */

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

const storage = getBrowserStorage();
const loaded = loadItems(storage);

let items: Item[] = loaded.items;
let filters: Filters = { ...DEFAULT_FILTERS };
let editingId: string | null = null;
/**
 * Every id in original order, including deleted items that can still be undone.
 * It lets Undo put an item back exactly where it was, even after several deletes.
 */
let fullOrder: string[] = items.map((i) => i.id);
/** After a re-render, put keyboard focus back where the user was. */
let pendingFocus: { id: string; role: string } | null = null;

function persist(): void {
  const result = saveItems(storage, items);
  if (result.ok) clearNotice('save');
  else showNotice(result.message, 'error', 'save');
}

/** Replace the whole list (import or another tab changed it). */
function resetItems(next: Item[]): void {
  items = next;
  fullOrder = items.map((i) => i.id);
  dismissAllToasts();
}

/* ------------------------------------------------------------------ */
/* Elements                                                            */
/* ------------------------------------------------------------------ */

const addForm = must<HTMLFormElement>('#add-form');
const addStatus = must<HTMLElement>('#add-status');
const editDialog = must<HTMLDialogElement>('#edit-dialog');
const editForm = must<HTMLFormElement>('#edit-form');
const filtersForm = must<HTMLFormElement>('#filters');
const groupsEl = must<HTMLElement>('#groups');
const emptyEl = must<HTMLElement>('#empty-state');
const emptyMessage = must<HTMLElement>('#empty-message');
const emptyHint = must<HTMLElement>('#empty-hint');
const emptyReset = must<HTMLButtonElement>('#empty-reset');
const groupTemplate = must<HTMLTemplateElement>('#group-template');
const rowTemplate = must<HTMLTemplateElement>('#row-template');
const todayLabel = document.querySelector<HTMLElement>('#today-label');

/* ------------------------------------------------------------------ */
/* Rendering                                                           */
/* ------------------------------------------------------------------ */

function buildRow(item: Item, now: Date): HTMLElement {
  const row = rowTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
  row.dataset.id = item.id;
  row.classList.add(KIND_ACCENT[item.kind]);

  const toggle = must<HTMLInputElement>('[data-role="toggle"]', row);
  toggle.checked = item.done;
  toggle.setAttribute('aria-label', `Mark “${item.title}” as ${item.done ? 'not done' : 'done'}`);

  const title = must<HTMLElement>('[data-role="title"]', row);
  title.textContent = item.title;
  if (item.done) {
    title.classList.add('line-through', 'text-zinc-500');
    row.classList.add('opacity-70');
  }

  if (isOverdue(item, now)) {
    row.classList.add('border-red-500/50!', 'bg-red-500/5!', 'before:bg-red-500!');
    must<HTMLElement>('[data-role="overdue-tag"]', row).hidden = false;
  }

  const timeEl = must<HTMLElement>('[data-role="time"]', row);
  if (item.time) {
    must('[data-role="time-text"]', timeEl).textContent = formatTime(item.time);
    timeEl.hidden = false;
    timeEl.classList.add(
      ...(item.kind === 'meeting'
        ? ['text-base', 'font-semibold', item.done ? 'text-zinc-500' : 'text-sky-300']
        : ['text-sm', 'text-zinc-400']),
    );
  }

  const kindBadge = must<HTMLElement>('[data-badge="kind"]', row);
  kindBadge.textContent = KINDS.find((k) => k.value === item.kind)?.label ?? item.kind;
  kindBadge.className += ` ${BADGE_STYLES[item.kind]}`;
  const categoryBadge = must<HTMLElement>('[data-badge="category"]', row);
  categoryBadge.textContent =
    CATEGORIES.find((c) => c.value === item.category)?.label ?? item.category;
  categoryBadge.className += ` ${BADGE_STYLES[item.category]}`;

  const notes = must<HTMLElement>('[data-role="notes"]', row);
  if (item.notes) {
    notes.textContent = item.notes;
    notes.hidden = false;
  }

  must('[data-role="edit-label"]', row).textContent = `Edit “${item.title}”`;
  must('[data-role="delete-label"]', row).textContent = `Delete “${item.title}”`;
  return row;
}

function buildGroup(group: DayGroup, now: Date): HTMLElement {
  const el = groupTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
  const label = groupLabel(group, now);
  must('[data-role="group-title"]', el).textContent = label.title;
  const sub = must<HTMLElement>('[data-role="group-sub"]', el);
  sub.textContent = label.sub;
  if (label.sub === 'Overdue') sub.classList.replace('text-zinc-500', 'text-red-400');
  must('[data-role="group-list"]', el).append(...group.items.map((item) => buildRow(item, now)));
  return el;
}

function renderSummary(now: Date): void {
  const summary = summarize(items, filters.category, now);
  for (const [key, value] of Object.entries(summary)) {
    must(`[data-stat="${key}"]`).textContent = String(value);
  }
}

function render(): void {
  const now = new Date();
  const visible = filterItems(items, filters, now);

  groupsEl.replaceChildren(...groupByDate(visible, now).map((g) => buildGroup(g, now)));

  emptyEl.hidden = visible.length > 0;
  if (visible.length === 0) {
    const state = emptyState(filters, items.length);
    emptyMessage.textContent = state.message;
    emptyHint.textContent = state.hint;
    emptyReset.hidden = !state.canReset;
  }

  renderSummary(now);
  if (todayLabel) {
    todayLabel.textContent = now.toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }

  if (pendingFocus) {
    const { id, role } = pendingFocus;
    pendingFocus = null;
    const row = groupsEl.querySelector<HTMLElement>(`[data-row][data-id="${CSS.escape(id)}"]`);
    row?.querySelector<HTMLElement>(role)?.focus();
  }
}

/* ------------------------------------------------------------------ */
/* Add                                                                 */
/* ------------------------------------------------------------------ */

addForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const draft = readDraft(addForm);
  const errors = validateDraft(draft);
  showErrors(addForm, errors);
  if (hasErrors(errors)) {
    addStatus.textContent = '';
    return;
  }

  const item = createItem(draft, generateId(items.map((i) => i.id)), new Date());
  items = [...items, item];
  fullOrder = [...fullOrder, item.id];
  persist();

  // Reset the per-item fields but keep kind, category and date for quick repeat entry.
  const f = fieldsOf(addForm);
  f.title.value = '';
  f.time.value = '';
  f.notes.value = '';
  f.title.focus();

  const hidden = filterItems([item], filters, new Date()).length === 0;
  addStatus.textContent = hidden
    ? `Added “${item.title}”. It's hidden by the current filters.`
    : `Added “${item.title}”.`;
  render();
});

for (const form of [addForm, editForm]) {
  must<HTMLSelectElement>('[data-field="kind"]', form).addEventListener('change', () =>
    syncTimeRequirement(form),
  );
}

/* ------------------------------------------------------------------ */
/* Toggle, edit, delete (event delegation on the list)                 */
/* ------------------------------------------------------------------ */

function rowOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('[data-row]') : null;
}

function setConfirming(row: HTMLElement, confirming: boolean): void {
  must<HTMLElement>('[data-role="confirm"]', row).hidden = !confirming;
  must<HTMLElement>('[data-role="actions"]', row).hidden = confirming;
}

groupsEl.addEventListener('change', (event) => {
  const target = event.target;
  const row = rowOf(target);
  if (!row || !(target instanceof HTMLInputElement) || target.dataset.role !== 'toggle') return;

  const id = row.dataset.id!;
  items = setDone(items, id, target.checked);
  persist();
  pendingFocus = { id, role: '[data-role="toggle"]' };
  render();
});

groupsEl.addEventListener('click', (event) => {
  const button =
    event.target instanceof Element ? event.target.closest<HTMLElement>('[data-action]') : null;
  const row = rowOf(button);
  if (!button || !row) return;
  const id = row.dataset.id!;

  switch (button.dataset.action) {
    case 'edit':
      openEditor(id);
      break;
    case 'delete':
      setConfirming(row, true);
      // Default focus to the safe choice.
      must<HTMLElement>('[data-action="cancel-delete"]', row).focus();
      break;
    case 'cancel-delete':
      setConfirming(row, false);
      must<HTMLElement>('[data-action="delete"]', row).focus();
      break;
    case 'confirm-delete': {
      const neighbour = (row.nextElementSibling ??
        row.previousElementSibling) as HTMLElement | null;
      deleteWithUndo(id);
      if (neighbour?.dataset.id)
        pendingFocus = { id: neighbour.dataset.id, role: '[data-role="toggle"]' };
      render();
      if (!pendingFocus) must<HTMLElement>('#add-title').focus();
      break;
    }
  }
});

// Escape cancels an open delete confirmation.
groupsEl.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  const row = rowOf(event.target);
  if (!row || must<HTMLElement>('[data-role="confirm"]', row).hidden) return;
  setConfirming(row, false);
  must<HTMLElement>('[data-action="delete"]', row).focus();
});

function deleteWithUndo(id: string): void {
  const removal = removeItem(items, id, fullOrder);
  const removed = removal.removed;
  if (!removed) return;
  items = removal.items;
  persist();

  showUndoToast({
    message: `Deleted “${removed.title}”.`,
    undoLabel: `Undo delete of “${removed.title}”`,
    timeoutMs: UNDO_TIMEOUT_MS,
    onUndo: () => {
      items = restoreItem(items, removed, fullOrder);
      persist();
      pendingFocus = { id: removed.id, role: '[data-role="toggle"]' };
      render();
    },
    // Undo window closed: forget this item's place in the order.
    onExpire: () => {
      fullOrder = fullOrder.filter((existing) => existing !== removed.id);
    },
  });
}

function openEditor(id: string): void {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  editingId = id;
  writeDraft(editForm, {
    title: item.title,
    kind: item.kind,
    category: item.category,
    date: item.date,
    time: item.time ?? '',
    notes: item.notes ?? '',
  });
  clearErrors(editForm);
  editDialog.showModal();
}

editForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const draft = readDraft(editForm);
  const errors = validateDraft(draft);
  showErrors(editForm, errors);
  if (hasErrors(errors) || !editingId) return;

  const id = editingId;
  items = updateItem(items, id, draft);
  persist();
  pendingFocus = { id, role: '[data-action="edit"]' };
  editDialog.close();
  render();
});

must('#edit-cancel').addEventListener('click', () => editDialog.close());

editDialog.addEventListener('close', () => {
  editingId = null;
});

/* ------------------------------------------------------------------ */
/* Filters and empty state                                             */
/* ------------------------------------------------------------------ */

filtersForm.addEventListener('change', () => {
  const data = new FormData(filtersForm);
  filters = {
    view: pick<ViewFilter>(data.get('view'), VIEWS, DEFAULT_FILTERS.view),
    category: pick<CategoryFilter>(
      data.get('category'),
      CATEGORY_FILTERS,
      DEFAULT_FILTERS.category,
    ),
  };
  render();
});

emptyReset.addEventListener('click', () => {
  filters = { view: 'all', category: 'all' };
  must<HTMLInputElement>('input[name="view"][value="all"]', filtersForm).checked = true;
  must<HTMLInputElement>('input[name="category"][value="all"]', filtersForm).checked = true;
  render();
});

/* ------------------------------------------------------------------ */
/* Export / import                                                     */
/* ------------------------------------------------------------------ */

initTransfer({
  getItems: () => items,
  commit: (next) => {
    resetItems(next);
    persist();
    render();
  },
});

/* ------------------------------------------------------------------ */
/* Keep in sync with other tabs and with the clock                      */
/* ------------------------------------------------------------------ */

window.addEventListener('storage', (event) => {
  if (event.key !== SITE.storageKey && event.key !== null) return;
  resetItems(loadItems(storage).items);
  render();
});

let lastToday = todayISO(new Date());

/** On a new calendar day, re-render (Today/Overdue shift) and move a stale default date. */
function handleNewDay(): void {
  const today = todayISO(new Date());
  if (today !== lastToday) {
    const date = fieldsOf(addForm).date;
    if (date.value === lastToday) date.value = today;
    lastToday = today;
  }
  render();
}

function scheduleMidnight(): void {
  window.setTimeout(
    () => {
      handleNewDay();
      scheduleMidnight();
    },
    msUntilNextDay(new Date()) + 1000,
  );
}

// A sleeping laptop can miss the timer, so also re-check when the tab is shown again.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') handleNewDay();
});

/* ------------------------------------------------------------------ */
/* Init                                                                */
/* ------------------------------------------------------------------ */

if (loaded.notice)
  showNotice(loaded.notice, loaded.status === 'unavailable' ? 'error' : 'warning', 'load');
fieldsOf(addForm).date.value = lastToday;
syncTimeRequirement(addForm);
render();
scheduleMidnight();
