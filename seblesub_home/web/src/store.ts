import { signal, computed } from '@preact/signals';
import { api, ApiError } from './api.ts';
import type { ViewModel } from './types.ts';

export const view = signal<ViewModel | null>(null);
export const link = signal<'connecting' | 'live' | 'lost'>('connecting');
export const role = computed(() => view.value?.role ?? 'guest');
export const bootError = signal<string | null>(null);

// ---- toasts ----
export const toast = signal<{ id: number; text: string } | null>(null);
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function say(text: string) {
  toast.value = { id: Date.now(), text };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.value = null; }, 4000);
}
export const errorText = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try again.');

// ---- theme ----
export type Theme = 'auto' | 'light' | 'dark';
export const theme = signal<Theme>((localStorage.getItem('sh-theme') as Theme) || 'auto');
export function applyTheme(next: Theme = theme.value) {
  theme.value = next;
  localStorage.setItem('sh-theme', next);
  if (next === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = next;
}

// ---- live view over Server-Sent Events ----
let source: EventSource | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;
let failures = 0;

export async function connect() {
  clearTimeout(retry);
  source?.close();
  try { await api.session(); }
  catch (e) {
    link.value = 'lost';
    if (!view.value) bootError.value = errorText(e);
    retry = setTimeout(connect, Math.min(15000, 2000 * ++failures));
    return;
  }
  bootError.value = null;
  source = new EventSource('/api/events');
  source.addEventListener('view', ev => {
    failures = 0;
    link.value = 'live';
    view.value = JSON.parse((ev as MessageEvent).data);
  });
  source.onerror = () => {
    link.value = 'lost';
    // The browser retries on its own; if that keeps failing the session may be gone, so start over.
    if (++failures >= 3) { source?.close(); retry = setTimeout(connect, 3000); }
  };
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && link.value !== 'live') void connect();
});

// ---- the one device popup ----
export const openDevice = signal<string | null>(null);
export const findDevice = (id: string | null) => {
  if (!id || !view.value) return null;
  for (const r of view.value.rooms) { const d = r.devices.find(x => x.id === id); if (d) return { d, room: r.name }; }
  return null;
};
