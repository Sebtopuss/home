import { useEffect, useState } from 'preact/hooks';
import type { DeviceView } from '../types.ts';
import { Icon, TYPE_ICON } from '../icons.tsx';

const n = (v: unknown) => (typeof v === 'number' ? v : null);

/** Artwork for TVs and speakers, fetched through our own server; falls back to the device icon. */
export function Art({ d, size = 48, big = false }: { d: DeviceView; size?: number; big?: boolean }) {
  const key = typeof d.attrs.art === 'string' ? d.attrs.art : null;
  const [failed, setFailed] = useState<string | null>(null);
  if (!key || failed === key) return <span class={`art art-empty${big ? ' big' : ''}`} style={{ '--s': `${size}px` }}><Icon name={TYPE_ICON[d.type] ?? 'music'} size={big ? 48 : 22} /></span>;
  return <img class={`art${big ? ' big' : ''}`} style={{ '--s': `${size}px` }} src={`/api/art/${encodeURIComponent(d.id)}?v=${key}`} alt="" onError={() => setFailed(key)} />;
}

export function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!active) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [active]);
  return now;
}

const clock = (s: number) => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m)) + ':' + String(sec).padStart(2, '0'); };

export function Progress({ d }: { d: DeviceView }) {
  const dur = n(d.attrs.duration), pos = n(d.attrs.position), at = typeof d.attrs.positionAt === 'string' ? Date.parse(d.attrs.positionAt) : NaN;
  const playing = d.state === 'playing';
  const now = useNow(playing && dur !== null);
  if (dur === null || pos === null || dur <= 0) return null;
  const cur = Math.min(dur, pos + (playing && Number.isFinite(at) ? (now - at) / 1000 : 0));
  return (
    <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={Math.round(dur)} aria-valuenow={Math.round(cur)}>
      <div class="bar"><i style={{ width: `${(cur / dur) * 100}%` }} /></div>
      <div class="times"><span>{clock(cur)}</span><span>-{clock(dur - cur)}</span></div>
    </div>
  );
}

export function nowPlaying(d: DeviceView) {
  const s = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const title = s(d.attrs.title), artist = s(d.attrs.artist), series = s(d.attrs.series), app = s(d.attrs.app) ?? (s(d.attrs.source) === 'Music Assistant Queue' ? null : s(d.attrs.source)) ?? s(d.attrs.linkedApp);
  return { title, line2: artist ?? series ?? (title ? app : null), app };
}
