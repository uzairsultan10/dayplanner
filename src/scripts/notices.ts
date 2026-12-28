import { must } from './dom';

export type NoticeTone = 'info' | 'warning' | 'error';

const TONE_CLASSES: Record<NoticeTone, string[]> = {
  info: ['border-sky-500/30', 'bg-sky-500/10', 'text-sky-100'],
  warning: ['border-amber-500/30', 'bg-amber-500/10', 'text-amber-100'],
  error: ['border-red-500/40', 'bg-red-500/10', 'text-red-100'],
};

const el = must<HTMLElement>('#notice');
const text = must<HTMLElement>('#notice-text');
let currentKey: string | null = null;

must('#notice-dismiss').addEventListener('click', () => clearNotice());

/** Shows a banner message. `key` lets later code clear just that kind of message. */
export function showNotice(message: string, tone: NoticeTone, key = 'general'): void {
  for (const classes of Object.values(TONE_CLASSES)) el.classList.remove(...classes);
  el.classList.add(...TONE_CLASSES[tone]);
  text.textContent = message;
  el.hidden = false;
  currentKey = key;
}

/** Hides the banner. With a key, only if the visible message was shown with that key. */
export function clearNotice(key?: string): void {
  if (key !== undefined && key !== currentKey) return;
  el.hidden = true;
  text.textContent = '';
  currentKey = null;
}
