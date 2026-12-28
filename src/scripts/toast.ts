import { must } from './dom';

const container = must<HTMLElement>('#toasts');
const template = must<HTMLTemplateElement>('#toast-template');

interface ToastOptions {
  message: string;
  /** Accessible name for the Undo button. */
  undoLabel: string;
  timeoutMs: number;
  onUndo: () => void;
  /** Called once if the toast times out, so the caller can drop its undo data. */
  onExpire: () => void;
}

const active = new Set<() => void>();

/**
 * Shows a toast with an Undo button. The countdown pauses while the pointer is
 * over the toast or keyboard focus is inside it, so it can't vanish mid-use.
 */
export function showUndoToast(options: ToastOptions): void {
  const el = template.content.firstElementChild!.cloneNode(true) as HTMLElement;
  must('[data-role="toast-text"]', el).textContent = options.message;
  const undo = must<HTMLButtonElement>('[data-role="toast-undo"]', el);
  undo.setAttribute('aria-label', options.undoLabel);

  let timer: number | undefined;
  let hovered = false;
  let focused = false;
  let finished = false;

  const teardown = () => {
    window.clearTimeout(timer);
    el.remove();
    active.delete(silence);
  };
  const finish = (undone: boolean) => {
    if (finished) return;
    finished = true;
    teardown();
    if (undone) options.onUndo();
    else options.onExpire();
  };
  /** Removes the toast without calling either callback. */
  const silence = () => {
    finished = true;
    teardown();
  };
  const arm = () => {
    window.clearTimeout(timer);
    if (!hovered && !focused) timer = window.setTimeout(() => finish(false), options.timeoutMs);
  };

  el.addEventListener('mouseenter', () => ((hovered = true), arm()));
  el.addEventListener('mouseleave', () => ((hovered = false), arm()));
  el.addEventListener('focusin', () => ((focused = true), arm()));
  el.addEventListener('focusout', () => ((focused = false), arm()));
  undo.addEventListener('click', () => finish(true));

  active.add(silence);
  container.append(el);
  arm();
}

/** Removes every toast without running callbacks (used when the list is replaced wholesale). */
export function dismissAllToasts(): void {
  for (const silence of [...active]) silence();
}
