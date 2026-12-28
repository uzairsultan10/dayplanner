import type { ImportMode, Item, RejectedItem } from '@types';
import { MAX_IMPORT_BYTES } from '@config';
import { applyImport, exportFilename, parseImport, serializeExport } from '../lib/transfer';
import { must } from './dom';
import { showNotice } from './notices';

interface TransferHooks {
  getItems: () => Item[];
  /** Called with the final list after an import has been confirmed. */
  commit: (items: Item[]) => void;
}

const MAX_REJECTIONS_SHOWN = 20;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

export function initTransfer(hooks: TransferHooks): void {
  const exportBtn = must<HTMLButtonElement>('#export-btn');
  const importBtn = must<HTMLButtonElement>('#import-btn');
  const fileInput = must<HTMLInputElement>('#import-file');

  const dialog = must<HTMLDialogElement>('#import-dialog');
  const form = must<HTMLFormElement>('#import-form');
  const summary = must<HTMLElement>('#import-summary');
  const rejectedWrap = must<HTMLElement>('#import-rejected');
  const rejectedList = must<HTMLElement>('#import-rejected-list');
  const modeSet = must<HTMLElement>('#import-mode');
  const replaceHint = must<HTMLElement>('#import-replace-hint');
  const confirmBtn = must<HTMLButtonElement>('#import-confirm');
  const cancelBtn = must<HTMLButtonElement>('#import-cancel');

  let pendingValid: Item[] = [];
  let pendingRejected: RejectedItem[] = [];

  /* ---- export ---- */

  exportBtn.addEventListener('click', () => {
    const items = hooks.getItems();
    const filename = exportFilename(new Date());
    const blob = new Blob([serializeExport(items)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNotice(`Exported ${plural(items.length, 'item')} to ${filename}.`, 'info', 'transfer');
  });

  /* ---- import ---- */

  importBtn.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = ''; // so choosing the same file again still fires "change"
    if (!file) return;

    if (file.size > MAX_IMPORT_BYTES) {
      showNotice(`“${file.name}” is too large to import (limit 5 MB).`, 'error', 'transfer');
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      showNotice(`Couldn’t read “${file.name}”.`, 'error', 'transfer');
      return;
    }
    const parsed = parseImport(text);
    if (!parsed.ok) {
      showNotice(`Couldn’t import “${file.name}”: ${parsed.error}`, 'error', 'transfer');
      return;
    }
    pendingValid = parsed.valid;
    pendingRejected = parsed.rejected;
    openPreview();
  });

  function renderRejected(): void {
    rejectedWrap.hidden = pendingRejected.length === 0;
    const rows = pendingRejected.slice(0, MAX_REJECTIONS_SHOWN).map((r) => {
      const li = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'font-medium text-zinc-100';
      label.textContent = r.label;
      li.append(label, ` — ${r.reasons.join(' ')}`);
      return li;
    });
    if (pendingRejected.length > MAX_REJECTIONS_SHOWN) {
      const more = document.createElement('li');
      more.textContent = `…and ${pendingRejected.length - MAX_REJECTIONS_SHOWN} more.`;
      rows.push(more);
    }
    rejectedList.replaceChildren(...rows);
  }

  function openPreview(): void {
    const valid = pendingValid.length;
    const rejected = pendingRejected.length;
    summary.textContent =
      valid === 0
        ? `Nothing can be imported from this file. ${plural(rejected, 'item')} rejected.`
        : `${plural(valid, 'item')} can be imported.` +
          (rejected ? ` ${plural(rejected, 'item')} will be rejected.` : '');
    replaceHint.textContent = `Delete my current ${plural(hooks.getItems().length, 'item')} and use only the imported ones.`;
    form.querySelector<HTMLInputElement>('input[value="merge"]')!.checked = true;

    modeSet.hidden = valid === 0;
    confirmBtn.hidden = valid === 0;
    cancelBtn.textContent = 'Cancel';
    renderRejected();
    dialog.showModal();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (pendingValid.length === 0) return;

    const mode: ImportMode = new FormData(form).get('mode') === 'replace' ? 'replace' : 'merge';
    const result = applyImport(hooks.getItems(), pendingValid, mode);
    hooks.commit(result.items);

    // Switch the same dialog to a result view.
    const rejected = pendingRejected.length;
    summary.textContent =
      mode === 'replace'
        ? `Replaced your items with ${plural(result.added, 'imported item')}.`
        : `Imported ${plural(result.added, 'item')}.` +
          (result.skipped
            ? ` ${plural(result.skipped, 'item')} already existed and ${result.skipped === 1 ? 'was' : 'were'} skipped.`
            : '');
    summary.textContent += rejected
      ? ` ${plural(rejected, 'item')} rejected.`
      : ' None were rejected.';
    modeSet.hidden = true;
    confirmBtn.hidden = true;
    cancelBtn.textContent = 'Close';
    cancelBtn.focus();
    pendingValid = [];
  });

  cancelBtn.addEventListener('click', () => dialog.close());
}
