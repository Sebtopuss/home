import type { ComponentChildren } from 'preact';
import type { DeviceView } from '../types.ts';
import { Icon, TYPE_ICON } from '../icons.tsx';
import { Toggle, Range, IconButton, useAct, useOptimistic } from '../ui.tsx';
import { openDevice } from '../store.ts';
import { t } from '../i18n.ts';
import { Art, nowPlaying } from './Media.tsx';
import { ovenStatus, dishwasherStatus, printerStatus, alarmStatus } from './Details.tsx';

const n = (v: unknown) => (typeof v === 'number' ? v : null);
const s = (v: unknown) => (typeof v === 'string' ? v : null);
export const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1).replace(/_/g, ' ');

export function isOn(d: DeviceView) {
  if (!d.available) return false;
  if (d.type === 'oven' || d.type === 'dishwasher') return ['run', 'delayedstart', 'pause'].includes(String(d.attrs.status));
  if (d.type === 'printer') return d.attrs.active === true;
  if (d.type === 'alarm') return typeof d.attrs.until === 'number';
  if (d.type === 'pc') return d.state !== 'off';
  if (d.type === 'console') return !['off', 'standby', 'unreachable'].includes(d.state);
  if (d.type === 'climate') return d.attrs.action === 'heating' || (d.attrs.action == null && d.state === 'heat');
  return ['on', 'playing', 'cleaning', 'returning'].includes(d.state);
}

/** Every card: tap the name to open the full popup; the control on the right works straight away. */
function Card({ d, lit, sub, lead, children, below }: { d: DeviceView; lit: boolean; sub: string; lead?: ComponentChildren; children?: ComponentChildren; below?: ComponentChildren }) {
  return (
    <article class={`card dev${lit ? ' lit' : ''}`}>
      <div class="dev-head">
        <button type="button" class="dev-open" onClick={() => { openDevice.value = d.id; }} aria-haspopup="dialog" aria-label={`${d.name}: ${t('More controls')}`}>
          {lead ?? <span class="dev-icon"><Icon name={TYPE_ICON[d.type] ?? 'dot'} /></span>}
          <span class="dev-name"><b>{d.name}</b><small>{d.available ? sub : t('Unavailable')}</small></span>
        </button>
        {children}
      </div>
      {below}
    </article>
  );
}

function Light({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  const bri = n(d.attrs.brightness) ?? 0;
  return (
    <Card d={d} lit={on} sub={on ? (d.attrs.dimmable ? `${t('On')} · ${bri}%` : t('On')) : t('Off')}
      below={d.available && on && d.attrs.dimmable ? <Range label={t('Brightness')} value={bri || 1} min={1} max={100} onCommit={v => void act('brightness', v)} /> : null}>
      <Toggle on={on} label={d.name} disabled={!d.available} onFlip={v => { setOn(v); void act('toggle', v); }} />
    </Card>
  );
}

function Simple({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  return (
    <Card d={d} lit={on} sub={on ? t('On') : t('Off')}>
      <Toggle on={on} label={d.name} disabled={!d.available} onFlip={v => { setOn(v); void act('toggle', v); }} />
    </Card>
  );
}

function Climate({ d }: { d: DeviceView }) {
  const target = n(d.attrs.target), cur = n(d.attrs.current);
  const heating = d.attrs.action === 'heating';
  return (
    <Card d={d} lit={isOn(d)} sub={`${t('Now')} ${cur ?? '–'}°${heating ? ' · ' + t('Heating now') : d.state === 'off' ? ' · ' + t('Off') : ''}`}>
      <button type="button" class="chip-btn" onClick={() => { openDevice.value = d.id; }}>{target ?? '–'}°</button>
    </Card>
  );
}

function Player({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const np = nowPlaying(d);
  const playing = d.state === 'playing';
  const off = d.state === 'off' || d.state === 'standby';
  const [power, setPower] = useOptimistic(!off);
  const sub = off ? t('Off') : np.title ? [np.title, np.line2].filter(Boolean).join(' · ') : np.app ?? (d.state === 'idle' ? t('Nothing playing') : cap(d.state));
  return (
    <Card d={d} lit={playing} sub={sub} lead={<Art d={d} size={44} />}>
      {d.type === 'tv'
        ? <Toggle on={power} label={d.name} disabled={!d.available} onFlip={v => { setPower(v); void act('power', v); }} />
        : d.available && <IconButton icon={playing ? 'pause' : 'play'} label={t('Play or pause')} disabled={busy} onClick={() => void act('play_pause')} />}
    </Card>
  );
}

function Pc({ d }: { d: DeviceView }) {
  const np = nowPlaying(d);
  const on = d.state !== 'off';
  const gpu = n(d.attrs.gpu);
  const sub = !on ? t('Off or asleep') : np.title ? [np.title, np.line2].filter(Boolean).join(' · ') : [t('On'), gpu !== null ? `GPU ${Math.round(gpu)}%` : null].filter(Boolean).join(' · ');
  return <Card d={d} lit={on} sub={sub}><Icon name="chevron" size={18} /></Card>;
}

/** Xbox: what's playing, else whether you're online on Xbox. */
export function consoleStatus(d: DeviceView) {
  const np = nowPlaying(d);
  const game = s(d.attrs.game);
  if (d.state === 'unreachable') return d.attrs.gamerOnline === true ? [t('Online'), game].filter(Boolean).join(' · ') : [t('Not reachable'), s(d.attrs.lastSeen) ? `${t('last online')} ${t(String(d.attrs.lastSeen))}` : null].filter(Boolean).join(' · ');
  if (!isOn(d)) return t('Off');
  return np.title ?? game ?? np.app ?? t('On');
}

function Console({ d }: { d: DeviceView }) {
  return <Card d={d} lit={isOn(d)} sub={consoleStatus(d)}><Icon name="chevron" size={18} /></Card>;
}

export const VAC_STATUS: Record<string, string> = { cleaning: 'Cleaning', docked: 'Docked', returning: 'Heading home', idle: 'Waiting', paused: 'Paused', error: 'Needs help' };
export const VAC_DETAIL: Record<string, string> = { charging: 'Charging', charging_complete: 'Fully charged', spot_cleaning: 'Spot cleaning', zoned_cleaning: 'Cleaning rooms', segment_cleaning: 'Cleaning rooms', emptying_the_bin: 'Emptying the bin', washing_the_mop: 'Washing the mop', going_to_wash_the_mop: 'Going to wash the mop', returning_home: 'Heading home', charger_disconnected: 'Off the dock' };
export const humane = (x: string) => cap(x.replace(/_/g, ' '));

/** "Cleaning · Kitchen" on cards and the home screen. */
export function vacuumStatus(d: DeviceView) {
  const st = String(d.attrs.status ?? d.state);
  const detail = s(d.attrs.detail);
  const label = st === 'docked' && detail && VAC_DETAIL[detail] ? VAC_DETAIL[detail] : VAC_STATUS[st] ?? humane(st);
  const pct = n(d.attrs.progress);
  return [t(label), st === 'cleaning' ? s(d.attrs.room) : null, st === 'cleaning' && pct !== null ? `${pct}%` : null].filter(Boolean).join(' · ');
}

function Vacuum({ d }: { d: DeviceView }) {
  const bat = n(d.attrs.battery), pct = n(d.attrs.progress);
  const cleaning = d.attrs.status === 'cleaning';
  return (
    <Card d={d} lit={isOn(d)} sub={[vacuumStatus(d), !cleaning && bat !== null ? `${bat}%` : null].filter(Boolean).join(' · ')}
      below={cleaning && pct !== null ? <div class="mini-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={d.name}><i style={{ width: `${pct}%` }} /></div> : null}>
      <Icon name="chevron" size={18} />
    </Card>
  );
}

function Oven({ d }: { d: DeviceView }) {
  return <Card d={d} lit={isOn(d)} sub={ovenStatus(d)}><Icon name="chevron" size={18} /></Card>;
}

function Appliance({ d, sub }: { d: DeviceView; sub: string }) {
  const pct = n(d.attrs.progress);
  return (
    <Card d={d} lit={isOn(d)} sub={sub}
      below={isOn(d) && pct !== null ? <div class="mini-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={d.name}><i style={{ width: `${pct}%` }} /></div> : null}>
      <Icon name="chevron" size={18} />
    </Card>
  );
}

function Run({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  return (
    <Card d={d} lit={false} sub={t(d.type === 'scene' ? 'Scene' : 'Routine')}>
      <button type="button" class="pill primary small" disabled={busy || !d.available} onClick={() => void act('activate')}><Icon name="play" size={16} />{t('Run')}</button>
    </Card>
  );
}

export function readingText(d: DeviceView) {
  if (!d.available) return '–';
  if (d.type === 'binary_sensor') return d.state === 'on' ? t('Open') : t('Closed');
  const v = s(d.attrs.value) ?? d.state;
  return `${/^[a-z-]+$/.test(v) ? cap(v) : v}${s(d.attrs.unit) ? ' ' + d.attrs.unit : ''}`;
}

function Reading({ d }: { d: DeviceView }) {
  return <Card d={d} lit={false} sub=""><span class="reading-value">{readingText(d)}</span></Card>;
}

export function DeviceCard({ d }: { d: DeviceView }) {
  switch (d.type) {
    case 'light': return <Light d={d} />;
    case 'switch': case 'fan': return <Simple d={d} />;
    case 'climate': return <Climate d={d} />;
    case 'tv': case 'media': return <Player d={d} />;
    case 'pc': return <Pc d={d} />;
    case 'console': return <Console d={d} />;
    case 'vacuum': return <Vacuum d={d} />;
    case 'oven': return <Oven d={d} />;
    case 'dishwasher': return <Appliance d={d} sub={dishwasherStatus(d)} />;
    case 'printer': return <Appliance d={d} sub={printerStatus(d)} />;
    case 'alarm': return <Card d={d} lit={isOn(d)} sub={alarmStatus(d)}><button type="button" class="chip-btn" onClick={() => { openDevice.value = d.id; }}>{isOn(d) ? t('Change') : t('Set')}</button></Card>;
    case 'scene': case 'script': return <Run d={d} />;
    default: return <Reading d={d} />;
  }
}
