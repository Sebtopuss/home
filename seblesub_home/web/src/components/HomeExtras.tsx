import { useEffect, useState } from 'preact/hooks';
import type { ViewModel } from '../types.ts';
import { Icon } from '../icons.tsx';
import { Sheet } from '../ui.tsx';
import { api } from '../api.ts';
import { errorText, say } from '../store.ts';
import { t } from '../i18n.ts';

type Home = NonNullable<ViewModel['home']>;
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Shown for a few minutes after the doorbell rings, with a fresh snapshot from the door camera. */
export function DoorbellBanner({ home }: { home: Home }) {
  const ring = home.doorbell;
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!ring?.camera) return;
    const id = setInterval(() => setTick(x => x + 1), 4000);
    return () => clearInterval(id);
  }, [ring?.at, ring?.camera]);
  if (!ring || dismissed === ring.at) return null;
  return (
    <section class="card doorbell" role="alert">
      {ring.camera && <img src={`/api/camera/doorbell?r=${encodeURIComponent(ring.at)}&n=${tick}`} alt={t('Front door camera')} />}
      <div class="doorbell-row">
        <span class="doorbell-icon"><Icon name="door" size={22} /></span>
        <span><b>{t('Someone’s at the door')}</b><small>{t('Rang at')} {time(ring.at)}</small></span>
        <button type="button" class="pill small" onClick={() => setDismissed(ring.at)}>{t('Dismiss')}</button>
      </div>
    </section>
  );
}

const NOTICE_ICON: Record<string, string> = { bins: 'trash', fridge: 'alert', rain: 'drop' };
export function Notices({ home }: { home: Home }) {
  if (!home.notices.length) return null;
  return (
    <div class="notices">
      {home.notices.map(n => (
        <span class={`notice-chip ${n.kind}`}>
          <Icon name={NOTICE_ICON[n.kind] ?? 'info'} size={16} />
          {n.kind === 'bins' ? `${t(n.when === 'today' ? 'Bins today' : 'Bins out tonight')}: ${n.text.split(' + ').map(x => t(x)).join(' + ')}` : t(n.text)}
        </span>
      ))}
    </div>
  );
}

interface Item { uid: string; summary: string; done: boolean }

export function ShoppingCard({ home }: { home: Home }) {
  const [open, setOpen] = useState(false);
  if (home.shopping === null) return null;
  return (
    <>
      <button type="button" class="card shopping-card" onClick={() => setOpen(true)}>
        <span class="quick-icon"><Icon name="list" /></span>
        <span><b>{t('Shopping list')}</b><small>{home.shopping === 0 ? t('Nothing to buy') : `${home.shopping} ${t(home.shopping === 1 ? 'item' : 'items')}`}</small></span>
        <Icon name="chevron" size={18} />
      </button>
      <ShoppingSheet open={open} count={home.shopping} onClose={() => setOpen(false)} />
    </>
  );
}

function ShoppingSheet({ open, count, onClose }: { open: boolean; count: number; onClose: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = async () => { try { setItems((await api.list()).items); } catch (e) { say(errorText(e)); } };
  useEffect(() => { if (open) void load(); }, [open, count]);
  const act = async (body: Record<string, string>) => {
    setBusy(true);
    try { await api.listAction(body); await load(); return true; } catch (e) { say(errorText(e)); return false; } finally { setBusy(false); }
  };
  const todo = items?.filter(i => !i.done) ?? [], done = items?.filter(i => i.done) ?? [];
  return (
    <Sheet open={open} title={t('Shopping list')} onClose={onClose}>
      <form class="add-row" onSubmit={async e => { e.preventDefault(); const v = text.trim(); if (v && await act({ action: 'add', text: v })) setText(''); }}>
        <input type="text" maxLength={80} placeholder={t('Add an item')} aria-label={t('Add an item')} value={text} onInput={e => setText((e.target as HTMLInputElement).value)} />
        <button type="submit" class="pill primary" disabled={busy || !text.trim()}><Icon name="plus" size={18} />{t('Add')}</button>
      </form>
      {items === null ? <p class="muted">{t('Loading…')}</p> : (
        <ul class="checklist">
          {todo.length === 0 && <li class="muted">{t('Nothing to buy')}</li>}
          {todo.map(i => <li><button type="button" class="check" aria-label={`${t('Got it')}: ${i.summary}`} disabled={busy} onClick={() => void act({ action: 'done', uid: i.uid })}><span class="box" /></button>{i.summary}</li>)}
          {done.length > 0 && <li class="checklist-h">{t('Got it')}</li>}
          {done.map(i => <li class="done"><button type="button" class="check on" aria-label={`${t('Put back')}: ${i.summary}`} disabled={busy} onClick={() => void act({ action: 'undo', uid: i.uid })}><span class="box"><Icon name="check" size={14} /></span></button>{i.summary}</li>)}
        </ul>
      )}
    </Sheet>
  );
}

/** Owner only: every camera in the house as a live-ish snapshot grid; tap one for a big view. */
export function Cameras({ home }: { home: Home }) {
  const cams = home.cameras ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!cams.length) return;
    const id = setInterval(() => setTick(x => x + 1), open ? 2000 : 10_000);
    return () => clearInterval(id);
  }, [cams.length, open]);
  if (!cams.length) return null;
  const src = (id: string) => `/api/camera/${encodeURIComponent(id)}?n=${tick}`;
  const current = cams.find(c => c.id === open);
  return (
    <section aria-labelledby="cams-h">
      <h2 id="cams-h" class="section-h">{t('Cameras')}</h2>
      <div class="cam-grid">
        {cams.map(c => (
          <button type="button" class="cam" onClick={() => setOpen(c.id)}>
            <img src={src(c.id)} alt="" loading="lazy" onError={e => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} onLoad={e => { (e.target as HTMLImageElement).style.visibility = ''; }} />
            <span>{c.name}</span>
          </button>
        ))}
      </div>
      <Sheet open={!!current} title={current?.name ?? ''} onClose={() => setOpen(null)}>
        {current && <img class="cam-big" src={src(current.id)} alt={current.name} />}
        <p class="hint">{t('Refreshes every 2 seconds while open.')}</p>
      </Sheet>
    </section>
  );
}
