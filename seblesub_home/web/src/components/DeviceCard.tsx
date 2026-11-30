import { useState } from 'preact/hooks';
import type { DeviceView } from '../types.ts';
import { Icon, TYPE_ICON } from '../icons.tsx';
import { Toggle, Range, Sheet, IconButton, useAct, useOptimistic } from '../ui.tsx';
import { t } from '../i18n.ts';

const n = (v: unknown) => (typeof v === 'number' ? v : null);
const s = (v: unknown) => (typeof v === 'string' ? v : null);
const SWATCHES = ['#ffd6a0', '#ffffff', '#ff4b3e', '#ff9a3c', '#ffd23e', '#3ecf6e', '#3ec7ff', '#3e7bff', '#9b5cff', '#ff5fa8'];

export function isOn(d: DeviceView) {
  return d.available && ['on', 'heat', 'playing', 'paused', 'cleaning', 'returning'].includes(d.state);
}

function Head({ d, sub, children }: { d: DeviceView; sub: string; children?: preact.ComponentChildren }) {
  return (
    <div class="dev-head">
      <span class="dev-icon"><Icon name={TYPE_ICON[d.type] ?? 'dot'} /></span>
      <div class="dev-name"><b>{d.name}</b><small>{d.available ? sub : t('Unavailable')}</small></div>
      {children}
    </div>
  );
}

function Light({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  const [color, setColor] = useOptimistic(s(d.attrs.color));
  const bri = n(d.attrs.brightness) ?? 0;
  const flip = async (v: boolean) => { setOn(v); await act('toggle', v); };
  return (
    <article class={`card dev${on ? ' lit' : ''}`}>
      <Head d={d} sub={on ? (d.attrs.dimmable ? `${t('On')} · ${bri}%` : t('On')) : t('Off')}>
        <Toggle on={on} label={d.name} disabled={!d.available} onFlip={flip} />
      </Head>
      {d.available && on && d.attrs.dimmable && <Range label={t('Brightness')} value={on ? bri || 1 : 0} min={1} max={100} onCommit={v => { setOn(true); void act('brightness', v); }} />}
      {d.available && on && d.attrs.colorable && (
        <div class="swatches" role="group" aria-label={t('Colour')}>
          {SWATCHES.map(c => (
            <button type="button" class="swatch" aria-label={c} aria-pressed={on && color === c} style={{ '--c': c }}
              onClick={() => { setOn(true); setColor(c); void act('color', c); }} />
          ))}
        </div>
      )}
    </article>
  );
}

function Simple({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  return (
    <article class={`card dev${on ? ' lit' : ''}`}>
      <Head d={d} sub={on ? t('On') : t('Off')}>
        <Toggle on={on} label={d.name} disabled={!d.available} onFlip={v => { setOn(v); void act('toggle', v); }} />
      </Head>
    </article>
  );
}

function Climate({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const min = n(d.attrs.min) ?? 18, max = n(d.attrs.max) ?? 22;
  const [target, setTarget] = useOptimistic(n(d.attrs.target));
  const [mode, setMode] = useOptimistic(s(d.attrs.mode));
  const modes = Array.isArray(d.attrs.modes) ? d.attrs.modes : [];
  const cur = n(d.attrs.current);
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, Math.round(((target ?? min) + delta) * 2) / 2));
    setTarget(next); void act('temperature', next);
  };
  return (
    <article class={`card dev${mode === 'heat' ? ' lit' : ''}`}>
      <Head d={d} sub={`${t('Now')} ${cur ?? '–'}° · ${min}–${max}°`}>
        {modes.length > 1 && <Toggle on={mode === 'heat'} label={t('Heating')} disabled={!d.available}
          onFlip={v => { const m = v ? 'heat' : 'off'; setMode(m); void act('mode', m); }} />}
      </Head>
      {d.available && (
        <div class="stepper">
          <IconButton icon="minus" label={t('Lower')} disabled={target === null || target <= min} onClick={() => step(-0.5)} />
          <div class="big" aria-live="polite"><small>{t('Target')}</small>{target ?? '–'}°</div>
          <IconButton icon="plus" label={t('Higher')} disabled={target === null || target >= max} onClick={() => step(0.5)} />
        </div>
      )}
    </article>
  );
}

function Volume({ d, act }: { d: DeviceView; act: (a: string, v?: unknown) => Promise<boolean> }) {
  const vol = n(d.attrs.volume);
  const cap = n(d.attrs.maxVolume) ?? 60;
  const [muted, setMuted] = useOptimistic(d.attrs.muted === true);
  if (vol === null) return null;
  return (
    <div class="vol-row">
      <IconButton icon={muted ? 'mute' : 'volume'} label={muted ? t('Unmute') : t('Mute')} pressed={muted} onClick={() => { setMuted(!muted); void act('mute'); }} />
      <Range label={t('Volume')} value={Math.min(vol, cap)} min={0} max={cap} onCommit={v => void act('volume', v)} />
    </div>
  );
}

function Media({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const playing = d.state === 'playing';
  const title = s(d.attrs.title), artist = s(d.attrs.artist);
  return (
    <article class={`card dev media${playing ? ' lit' : ''}`}>
      <Head d={d} sub={title ? [title, artist].filter(Boolean).join(' · ') : t('Nothing playing')} />
      {d.available && (
        <>
          <div class="transport">
            <IconButton icon="prev" label={t('Previous')} disabled={busy} onClick={() => void act('previous')} />
            <IconButton icon={playing ? 'pause' : 'play'} label={t('Play or pause')} primary disabled={busy} onClick={() => void act('play_pause')} />
            <IconButton icon="next" label={t('Next')} disabled={busy} onClick={() => void act('next')} />
          </div>
          <Volume d={d} act={act} />
        </>
      )}
    </article>
  );
}

function Tv({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state !== 'off' && d.state !== 'standby' && d.available);
  const [remote, setRemote] = useState(false);
  const sources = Array.isArray(d.attrs.sources) ? d.attrs.sources : [];
  const source = s(d.attrs.source), title = s(d.attrs.title);
  const btn = (b: string) => () => void act('button', b);
  return (
    <article class={`card dev${on ? ' lit' : ''}`}>
      <Head d={d} sub={on ? [source, title].filter(Boolean).join(' · ') || t('On') : t('Off')}>
        <Toggle on={on} label={d.name} disabled={!d.available} onFlip={v => { setOn(v); void act('power', v); }} />
      </Head>
      {d.available && on && (
        <>
          <Volume d={d} act={act} />
          <div class="row-btns">
            <IconButton icon="playpause" label={t('Play or pause')} disabled={busy} onClick={() => void act('play_pause')} />
            <button type="button" class="pill" onClick={() => setRemote(true)}><Icon name="remote" size={18} />{t('Remote')}</button>
          </div>
        </>
      )}
      <Sheet open={remote} title={d.name} onClose={() => setRemote(false)}>
        <div class="dpad">
          <IconButton icon="up" label="Up" onClick={btn('UP')} />
          <IconButton icon="left" label="Left" onClick={btn('LEFT')} />
          <button type="button" class="ok" onClick={btn('ENTER')}>{t('OK')}</button>
          <IconButton icon="right" label="Right" onClick={btn('RIGHT')} />
          <IconButton icon="down" label="Down" onClick={btn('DOWN')} />
        </div>
        <div class="row-btns center">
          <button type="button" class="pill" onClick={btn('BACK')}><Icon name="back" size={18} />{t('Back')}</button>
          <button type="button" class="pill" onClick={btn('HOME')}><Icon name="home" size={18} />{t('Home')}</button>
        </div>
        {sources.length > 0 && (
          <>
            <h3 class="sheet-sub">{t('Input')}</h3>
            <div class="chips wrap">
              {sources.map(src => <button type="button" class="chip" aria-pressed={src === source} onClick={() => void act('source', src)}>{src}</button>)}
            </div>
          </>
        )}
      </Sheet>
    </article>
  );
}

function Vacuum({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const bat = n(d.attrs.battery);
  const raw = s(d.attrs.status) ?? d.state;
  const status = raw.charAt(0).toUpperCase() + raw.slice(1).replace(/_/g, " ");
  return (
    <article class={`card dev${d.state === 'cleaning' ? ' lit' : ''}`}>
      <Head d={d} sub={[status, bat !== null ? `${t('Battery')} ${bat}%` : null].filter(Boolean).join(' · ')} />
      {d.available && (
        <div class="row-btns">
          <button type="button" class="pill" disabled={busy} onClick={() => void act('start')}><Icon name="play" size={18} />{t('Start')}</button>
          <button type="button" class="pill" disabled={busy} onClick={() => void act('pause')}><Icon name="pause" size={18} />{t('Pause')}</button>
          <button type="button" class="pill" disabled={busy} onClick={() => void act('return_to_base')}><Icon name="dock" size={18} />{t('Dock')}</button>
        </div>
      )}
    </article>
  );
}

function Run({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const [done, setDone] = useState(false);
  return (
    <article class="card dev">
      <Head d={d} sub={done ? t('Done') : ''}>
        <button type="button" class="pill primary" disabled={busy || !d.available} onClick={async () => { if (await act('activate')) { setDone(true); setTimeout(() => setDone(false), 2500); } }}>
          <Icon name={done ? 'check' : 'play'} size={18} />{t('Run')}
        </button>
      </Head>
    </article>
  );
}

function Reading({ d }: { d: DeviceView }) {
  const value = d.type === 'binary_sensor' ? (d.state === 'on' ? t('On') : t('Off')) : `${s(d.attrs.value) ?? d.state}${s(d.attrs.unit) ? ' ' + d.attrs.unit : ''}`;
  return (
    <article class="card dev reading">
      <Head d={d} sub=""><span class="reading-value">{d.available ? value : '–'}</span></Head>
    </article>
  );
}

export function DeviceCard({ d }: { d: DeviceView }) {
  switch (d.type) {
    case 'light': return <Light d={d} />;
    case 'switch': case 'fan': return <Simple d={d} />;
    case 'climate': return <Climate d={d} />;
    case 'tv': return <Tv d={d} />;
    case 'media': return <Media d={d} />;
    case 'vacuum': return <Vacuum d={d} />;
    case 'scene': case 'script': return <Run d={d} />;
    default: return <Reading d={d} />;
  }
}
