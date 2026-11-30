import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { api } from './api.ts';
import { say, errorText } from './store.ts';
import { Icon } from './icons.tsx';
import { t } from './i18n.ts';

/** Sends one action; shows the server's error text if it fails. */
export function useAct(device: string) {
  const [busy, setBusy] = useState(false);
  async function act(action: string, value?: unknown) {
    setBusy(true);
    try { await api.action(device, action, value); return true; }
    catch (e) { say(errorText(e)); return false; }
    finally { setBusy(false); }
  }
  return { busy, act };
}

/** A value the user just set, shown until the house reports back (or 6 s pass). */
export function useOptimistic<T>(real: T): [T, (v: T) => void, () => void] {
  const [over, setOver] = useState<{ v: T } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => { setOver(null); }, [real]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const set = (v: T) => { setOver({ v }); clearTimeout(timer.current); timer.current = setTimeout(() => setOver(null), 6000); };
  return [over ? over.v : real, set, () => setOver(null)];
}

export function Toggle({ on, label, disabled, onFlip }: { on: boolean; label: string; disabled?: boolean; onFlip: (next: boolean) => void }) {
  return (
    <button type="button" class="switch" role="switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onFlip(!on)}>
      <span class="knob" />
    </button>
  );
}

export function Range({ value, min, max, step = 1, label, unit = '%', disabled, onCommit }:
  { value: number; min: number; max: number; step?: number; label: string; unit?: string; disabled?: boolean; onCommit: (v: number) => void }) {
  const [live, setLive] = useState<number | null>(null);
  const shown = live ?? value;
  const pct = ((shown - min) / (max - min || 1)) * 100;
  return (
    <label class="range">
      <span class="range-label"><span>{label}</span><b>{shown}{unit}</b></span>
      <input type="range" min={min} max={max} step={step} value={shown} disabled={disabled} style={{ '--pct': `${pct}%` }}
        onInput={e => setLive(Number((e.target as HTMLInputElement).value))}
        onChange={e => { const v = Number((e.target as HTMLInputElement).value); setLive(null); onCommit(v); }} />
    </label>
  );
}

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} class="sheet" onClose={onClose} onClick={e => { if (e.target === ref.current) onClose(); }}>
      <div class="sheet-body">
        <header class="sheet-head">
          <h2>{title}</h2>
          <button type="button" class="icon-btn" aria-label={t('Close')} onClick={onClose}><Icon name="close" /></button>
        </header>
        {open && children}
      </div>
    </dialog>
  );
}

export function IconButton({ icon, label, onClick, disabled, primary, pressed }:
  { icon: string; label: string; onClick: () => void; disabled?: boolean; primary?: boolean; pressed?: boolean }) {
  return (
    <button type="button" class={`icon-btn${primary ? ' primary' : ''}`} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}
