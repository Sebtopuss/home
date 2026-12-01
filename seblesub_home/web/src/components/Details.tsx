import { useEffect, useState } from 'preact/hooks';
import type { DeviceView } from '../types.ts';
import { Icon, TYPE_ICON } from '../icons.tsx';
import { Sheet, Toggle, Range, IconButton, useAct, useOptimistic } from '../ui.tsx';
import { openDevice, findDevice } from '../store.ts';
import { t } from '../i18n.ts';
import { Art, Progress, nowPlaying } from './Media.tsx';
import { cap, readingText, isOn } from './DeviceCard.tsx';

const n = (v: unknown) => (typeof v === 'number' ? v : null);
const s = (v: unknown) => (typeof v === 'string' ? v : null);
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const SWATCHES = ['#ffd6a0', '#ffffff', '#ff4b3e', '#ff9a3c', '#ffd23e', '#3ecf6e', '#3ec7ff', '#3e7bff', '#9b5cff', '#ff5fa8'];
const buzz = () => { try { navigator.vibrate?.(8); } catch { /* not supported */ } };

/** The single popup; it follows live updates because it reads the device from the current view. */
export function DeviceSheet() {
  const found = findDevice(openDevice.value);
  const close = () => { openDevice.value = null; };
  return (
    <Sheet open={!!found} title={found?.d.name ?? ''} onClose={close}>
      {found && (
        <div class={`detail detail-${found.d.type}`} key={found.d.id}>
          <p class="detail-room">{found.room}{found.d.available ? '' : ` · ${t('Unavailable')}`}</p>
          <Body d={found.d} />
        </div>
      )}
    </Sheet>
  );
}

function Body({ d }: { d: DeviceView }) {
  if (!d.available) return <Hero d={d} big={readingText(d)} />;
  switch (d.type) {
    case 'light': return <LightDetail d={d} />;
    case 'switch': case 'fan': return <SwitchDetail d={d} />;
    case 'climate': return <ClimateDetail d={d} />;
    case 'tv': return <TvDetail d={d} />;
    case 'media': return <MediaDetail d={d} />;
    case 'vacuum': return <VacuumDetail d={d} />;
    case 'oven': return <OvenDetail d={d} />;
    case 'scene': case 'script': return <RunDetail d={d} />;
    default: return <Hero d={d} big={readingText(d)} />;
  }
}

function Hero({ d, big, small }: { d: DeviceView; big: string; small?: string }) {
  return (
    <div class={`hero${isOn(d) ? ' lit' : ''}`}>
      <span class="hero-icon"><Icon name={TYPE_ICON[d.type] ?? 'dot'} size={30} /></span>
      <div><div class="hero-big">{big}</div>{small && <div class="hero-small">{small}</div>}</div>
    </div>
  );
}

function LightDetail({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  const [color, setColor] = useOptimistic(s(d.attrs.color));
  const bri = n(d.attrs.brightness) ?? 0;
  const lo = n(d.attrs.minKelvin) ?? 2000, hi = n(d.attrs.maxKelvin) ?? 6500;
  return (
    <>
      <div class={`hero${on ? ' lit' : ''}`}>
        <span class="hero-icon"><Icon name="bulb" size={30} /></span>
        <div><div class="hero-big">{on ? (d.attrs.dimmable ? `${bri}%` : t('On')) : t('Off')}</div></div>
        <Toggle on={on} label={d.name} onFlip={v => { buzz(); setOn(v); void act('toggle', v); }} />
      </div>
      {d.attrs.dimmable && <Range label={t('Brightness')} value={on ? bri || 1 : 1} min={1} max={100} onCommit={v => { setOn(true); void act('brightness', v); }} />}
      {d.attrs.warmth && (
        <div class="warmth"><Range label={t('Warm ↔ cool')} unit="K" value={n(d.attrs.kelvin) ?? Math.round((lo + hi) / 2)} min={lo} max={hi} step={100} onCommit={v => { setOn(true); void act('color_temp', v); }} /></div>
      )}
      {d.attrs.colorable && (
        <>
          <h3 class="sheet-sub">{t('Colour')}</h3>
          <div class="swatches big" role="group" aria-label={t('Colour')}>
            {SWATCHES.map(c => <button type="button" class="swatch" aria-label={c} aria-pressed={on && color === c} style={{ '--c': c }} onClick={() => { buzz(); setOn(true); setColor(c); void act('color', c); }} />)}
          </div>
        </>
      )}
    </>
  );
}

function SwitchDetail({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  return (
    <div class={`hero${on ? ' lit' : ''}`}>
      <span class="hero-icon"><Icon name={TYPE_ICON[d.type]} size={30} /></span>
      <div><div class="hero-big">{on ? t('On') : t('Off')}</div></div>
      <Toggle on={on} label={d.name} onFlip={v => { buzz(); setOn(v); void act('toggle', v); }} />
    </div>
  );
}

function ClimateDetail({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const min = n(d.attrs.min) ?? 18, max = n(d.attrs.max) ?? 22;
  const [target, setTarget] = useOptimistic(n(d.attrs.target));
  const [mode, setMode] = useOptimistic(s(d.attrs.mode));
  const modes = list(d.attrs.modes);
  const hum = n(d.attrs.humidity);
  const step = (delta: number) => {
    buzz();
    const next = Math.min(max, Math.max(min, Math.round(((target ?? min) + delta) * 2) / 2));
    setTarget(next); void act('temperature', next);
  };
  return (
    <>
      <div class="stats">
        <div><small>{t('Now')}</small><b>{n(d.attrs.current) ?? '–'}°</b></div>
        {hum !== null && <div><small>{t('Humidity')}</small><b>{Math.round(hum)}%</b></div>}
        <div><small>{t('Status')}</small><b>{d.attrs.action === 'heating' ? t('Heating now') : mode === 'off' ? t('Off') : t('Idle')}</b></div>
      </div>
      <div class={`dial${mode === 'heat' ? ' lit' : ''}`}>
        <IconButton icon="minus" label={t('Lower')} disabled={target === null || target <= min} onClick={() => step(-0.5)} />
        <div class="big" aria-live="polite"><small>{t('Target')}</small>{target ?? '–'}°<small class="range-note">{min}–{max}°</small></div>
        <IconButton icon="plus" label={t('Higher')} disabled={target === null || target >= max} onClick={() => step(0.5)} />
      </div>
      {modes.length > 1 && (
        <div class="segmented" role="group" aria-label={t('Heating')}>
          {modes.map(m => <button type="button" aria-pressed={mode === m} onClick={() => { buzz(); setMode(m); void act('mode', m); }}>{m === 'heat' ? t('Heat') : t('Off')}</button>)}
        </div>
      )}
    </>
  );
}

function Volume({ d, act }: { d: DeviceView; act: (a: string, v?: unknown) => Promise<boolean> }) {
  const vol = n(d.attrs.volume);
  const capVol = n(d.attrs.maxVolume) ?? 60;
  const [muted, setMuted] = useOptimistic(d.attrs.muted === true);
  if (vol === null) return null;
  return (
    <div class="vol-row">
      <IconButton icon={muted ? 'mute' : 'volume'} label={muted ? t('Unmute') : t('Mute')} pressed={muted} onClick={() => { setMuted(!muted); void act('mute'); }} />
      <Range label={t('Volume')} value={Math.min(vol, capVol)} min={0} max={capVol} onCommit={v => void act('volume', v)} />
    </div>
  );
}

function NowPlaying({ d }: { d: DeviceView }) {
  const np = nowPlaying(d);
  const album = s(d.attrs.album);
  return (
    <div class="np">
      <Art d={d} size={220} big />
      <div class="np-text">
        <b>{np.title ?? (d.state === 'off' ? t('Off') : np.app ?? t('Nothing playing'))}</b>
        {np.line2 && <span>{np.line2}</span>}
        {album && <span class="muted">{album}</span>}
        {np.app && np.title && <span class="app-badge">{np.app}</span>}
      </div>
      <Progress d={d} />
    </div>
  );
}

function Transport({ d, act, busy }: { d: DeviceView; act: (a: string, v?: unknown) => Promise<boolean>; busy: boolean }) {
  const playing = d.state === 'playing';
  return (
    <div class="transport">
      <IconButton icon="prev" label={t('Previous')} disabled={busy} onClick={() => void act('previous')} />
      <IconButton icon={playing ? 'pause' : 'play'} label={t('Play or pause')} primary disabled={busy} onClick={() => { buzz(); void act('play_pause'); }} />
      <IconButton icon="next" label={t('Next')} disabled={busy} onClick={() => void act('next')} />
    </div>
  );
}

function MediaDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const shuffle = d.attrs.shuffle, repeat = s(d.attrs.repeat);
  const nextRepeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off';
  return (
    <>
      <NowPlaying d={d} />
      <Transport d={d} act={act} busy={busy} />
      <Volume d={d} act={act} />
      {(typeof shuffle === 'boolean' || repeat) && (
        <div class="row-btns center">
          {typeof shuffle === 'boolean' && <button type="button" class="pill" aria-pressed={shuffle} onClick={() => void act('shuffle', !shuffle)}><Icon name="shuffle" size={18} />{t('Shuffle')}</button>}
          {repeat && <button type="button" class="pill" aria-pressed={repeat !== 'off'} onClick={() => void act('repeat', nextRepeat)}><Icon name="repeat" size={18} />{repeat === 'one' ? t('Repeat one') : t('Repeat')}</button>}
        </div>
      )}
    </>
  );
}

function TvDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const off = d.state === 'off' || d.state === 'standby';
  const [power, setPower] = useOptimistic(!off);
  const [tab, setTab] = useState<'remote' | 'apps'>('remote');
  const [q, setQ] = useState('');
  const sources = list(d.attrs.sources);
  const current = s(d.attrs.source);
  const btn = (b: string, label: string, icon?: string) => (
    icon ? <IconButton icon={icon} label={label} onClick={() => { buzz(); void act('button', b); }} />
      : <button type="button" class="pill small" onClick={() => { buzz(); void act('button', b); }}>{label}</button>
  );
  const shown = sources.filter(x => !q || x.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div class="tv-top">
        <span>{power ? t('On') : t('Off')}</span>
        <Toggle on={power} label={t('Power')} onFlip={v => { buzz(); setPower(v); void act('power', v); }} />
      </div>
      {power && (
        <>
          <NowPlaying d={d} />
          <Transport d={d} act={act} busy={busy} />
          <Volume d={d} act={act} />
          <div class="segmented" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'remote'} aria-pressed={tab === 'remote'} onClick={() => setTab('remote')}>{t('Remote')}</button>
            <button type="button" role="tab" aria-selected={tab === 'apps'} aria-pressed={tab === 'apps'} onClick={() => setTab('apps')}>{t('Apps & inputs')}</button>
          </div>
          {tab === 'remote' ? (
            <div class="remote">
              <div class="dpad">
                {btn('UP', 'Up', 'up')}{btn('LEFT', 'Left', 'left')}
                <button type="button" class="ok" onClick={() => { buzz(); void act('button', 'ENTER'); }}>{t('OK')}</button>
                {btn('RIGHT', 'Right', 'right')}{btn('DOWN', 'Down', 'down')}
              </div>
              <div class="remote-side">
                <div class="rocker"><span>CH</span>{btn('CHANNELUP', t('Channel up'), 'up')}{btn('CHANNELDOWN', t('Channel down'), 'down')}</div>
              </div>
              <div class="row-btns center">
                {btn('BACK', t('Back'))}{btn('HOME', t('Home'))}{btn('MENU', t('Menu'))}{btn('INFO', t('Info'))}{btn('EXIT', t('Exit'))}
              </div>
            </div>
          ) : (
            <div class="apps">
              {sources.length > 8 && <label class="search"><Icon name="search" size={18} /><input type="search" placeholder={t('Find an app')} aria-label={t('Find an app')} value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} /></label>}
              <div class="app-grid">
                {shown.map(src => (
                  <button type="button" class="app-tile" aria-pressed={src === current} onClick={() => { buzz(); void act('source', src); }}>
                    <span class="app-mono">{src.replace(/[^A-Za-z0-9+]/g, '').slice(0, 2) || '•'}</span><span>{src}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

function VacuumDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const bat = n(d.attrs.battery);
  const speeds = list(d.attrs.fanSpeeds);
  const [speed, setSpeed] = useOptimistic(s(d.attrs.fanSpeed));
  return (
    <>
      <div class="stats">
        <div><small>{t('Status')}</small><b>{cap(s(d.attrs.status) ?? d.state)}</b></div>
        {bat !== null && <div><small>{t('Battery')}</small><b>{bat}%</b><span class="meter"><i style={{ width: `${bat}%` }} /></span></div>}
      </div>
      <div class="big-actions">
        <button type="button" class="action-tile primary" disabled={busy} onClick={() => { buzz(); void act('start'); }}><Icon name="play" />{t('Start')}</button>
        <button type="button" class="action-tile" disabled={busy} onClick={() => void act('pause')}><Icon name="pause" />{t('Pause')}</button>
        <button type="button" class="action-tile" disabled={busy} onClick={() => void act('return_to_base')}><Icon name="dock" />{t('Dock')}</button>
        <button type="button" class="action-tile" disabled={busy} onClick={() => void act('locate')}><Icon name="search" />{t('Find it')}</button>
      </div>
      {speeds.length > 0 && (
        <>
          <h3 class="sheet-sub">{t('Suction')}</h3>
          <div class="chips">{speeds.map(x => <button type="button" class="chip" aria-pressed={speed === x} onClick={() => { setSpeed(x); void act('fan_speed', x); }}>{cap(x)}</button>)}</div>
        </>
      )}
    </>
  );
}

const OVEN_STATUS: Record<string, string> = { inactive: 'Off', ready: 'Ready', delayedstart: 'Starting later', run: 'Cooking', pause: 'Paused', actionrequired: 'Needs attention', finished: 'Done', error: 'Error', aborting: 'Stopping' };
export function ovenStatus(d: DeviceView) {
  const st = t(OVEN_STATUS[String(d.attrs.status)] ?? cap(String(d.attrs.status ?? d.state)));
  const temp = n(d.attrs.temperature);
  return [st, temp !== null ? `${Math.round(temp)}°` : null].filter(Boolean).join(' · ');
}

function OvenDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const programs = list(d.attrs.programs), labels = list(d.attrs.programLabels);
  const min = n(d.attrs.min) ?? 50, max = n(d.attrs.max) ?? 250;
  const running = ['run', 'delayedstart', 'pause'].includes(String(d.attrs.status));
  const [program, setProgram] = useState(s(d.attrs.program) && programs.includes(String(d.attrs.program)) ? String(d.attrs.program) : programs[0] ?? 'hot_air');
  const [temp, setTemp] = useState(Math.min(max, Math.max(min, 180)));
  const [minutes, setMinutes] = useState(20);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => { if (running) setConfirm(false); }, [running]);
  const progress = n(d.attrs.progress);
  const finish = s(d.attrs.finish);
  const finishAt = finish && Number.isFinite(Date.parse(finish)) ? new Date(finish).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null;
  const label = labels[programs.indexOf(program)] ?? program;
  return (
    <>
      <div class="stats">
        <div><small>{t('Status')}</small><b>{t(OVEN_STATUS[String(d.attrs.status)] ?? cap(String(d.attrs.status)))}</b></div>
        <div><small>{t('Inside')}</small><b>{n(d.attrs.temperature) !== null ? `${Math.round(n(d.attrs.temperature)!)}°` : '–'}</b></div>
        {running && finishAt && <div><small>{t('Ready at')}</small><b>{finishAt}</b></div>}
      </div>
      {running ? (
        <>
          {progress !== null && <div class="progress"><div class="bar"><i style={{ width: `${progress}%` }} /></div><div class="times"><span>{progress}%</span><span>{s(d.attrs.program) ? labels[programs.indexOf(String(d.attrs.program))] ?? '' : ''}</span></div></div>}
          <button type="button" class="pill danger wide" disabled={busy} onClick={() => void act('stop')}><Icon name="close" size={18} />{t('Stop the oven')}</button>
        </>
      ) : (
        <>
          <h3 class="sheet-sub">{t('Programme')}</h3>
          <div class="chips">{programs.map((p, i) => <button type="button" class="chip" aria-pressed={p === program} onClick={() => { setProgram(p); setConfirm(false); }}>{labels[i] ?? p}</button>)}</div>
          <Range label={t('Temperature')} unit="°C" value={temp} min={min} max={max} step={5} onCommit={v => { setTemp(v); setConfirm(false); }} />
          <div class="stepper-row">
            <span>{t('Time')}</span>
            <IconButton icon="minus" label={t('Less time')} disabled={minutes <= 5} onClick={() => { setMinutes(m => Math.max(5, m - 5)); setConfirm(false); }} />
            <b>{minutes} min</b>
            <IconButton icon="plus" label={t('More time')} disabled={minutes >= 240} onClick={() => { setMinutes(m => Math.min(240, m + 5)); setConfirm(false); }} />
          </div>
          {d.attrs.blocker && <p class="notice"><Icon name="lock" size={16} />{t(String(d.attrs.blocker))}</p>}
          {!confirm ? (
            <button type="button" class="pill primary wide" disabled={!d.attrs.ready} onClick={() => setConfirm(true)}><Icon name="play" size={18} />{t('Start')}…</button>
          ) : (
            <div class="confirm">
              <p>{t('Start')} <b>{label}</b> {t('at')} <b>{temp}°C</b> {t('for')} <b>{minutes} min</b>?</p>
              <div class="row-btns end">
                <button type="button" class="pill" onClick={() => setConfirm(false)}>{t('Cancel')}</button>
                <button type="button" class="pill primary" disabled={busy} onClick={async () => { buzz(); if (await act('start', { program, temperature: temp, minutes, confirmed: true })) setConfirm(false); }}>{t('Yes, start')}</button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}

function RunDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const [done, setDone] = useState(false);
  return (
    <>
      <Hero d={d} big={done ? t('Done') : t(d.type === 'scene' ? 'Scene' : 'Routine')} />
      <button type="button" class="pill primary wide" disabled={busy} onClick={async () => { buzz(); if (await act('activate')) { setDone(true); setTimeout(() => setDone(false), 2500); } }}>
        <Icon name={done ? 'check' : 'play'} size={18} />{t('Run')}
      </button>
    </>
  );
}
