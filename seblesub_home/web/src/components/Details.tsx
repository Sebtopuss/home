import { useEffect, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import type { DeviceView } from '../types.ts';
import { Icon, TYPE_ICON } from '../icons.tsx';
import { Sheet, Toggle, Range, IconButton, useAct, useOptimistic } from '../ui.tsx';
import { openDevice, findDevice, view, say } from '../store.ts';
import { t } from '../i18n.ts';
import { Art, Progress, nowPlaying } from './Media.tsx';
import { cap, readingText, isOn, consoleStatus, humane, VAC_STATUS, VAC_DETAIL } from './DeviceCard.tsx';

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
    case 'pc': return <PcDetail d={d} />;
    case 'console': return <ConsoleDetail d={d} />;
    case 'media': return <MediaDetail d={d} />;
    case 'vacuum': return <VacuumDetail d={d} />;
    case 'oven': return d.attrs.dash === true ? <OvenDashDetail d={d} /> : <OvenDetail d={d} />;
    case 'dishwasher': return <DishwasherDetail d={d} />;
    case 'printer': return <PrinterDetail d={d} />;
    case 'alarm': return <AlarmDetail d={d} />;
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

type MenuRow = { id: string; icon: string; label: string; value: ComponentChildren; alert?: boolean };
/** The compact list of extras under a device: each row opens its own small pop-up. */
export function MenuRows({ rows, onPick }: { rows: MenuRow[]; onPick: (id: string) => void }) {
  if (!rows.length) return null;
  return (
    <div class="robo-rows menu-rows">{rows.map(r => (
      <button type="button" key={r.id} class={`robo-row${r.alert ? ' alert' : ''}`} onClick={() => onPick(r.id)}>
        <span class="robo-row-icon"><Icon name={r.icon} size={20} /></span>
        <span class="robo-row-text"><b>{r.label}</b><small>{r.value}</small></span>
        <Icon name="chevron" size={18} />
      </button>
    ))}</div>
  );
}

/** Which of a device's pop-ups is open. */
function usePop<T extends string>() {
  const [pop, setPop] = useState<T | null>(null);
  return { pop, open: (id: string) => setPop(id as T), close: () => setPop(null) };
}

function Pop({ open, title, onClose, children, done = true }: { open: boolean; title: string; onClose: () => void; children: ComponentChildren; done?: boolean }) {
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <div class="robo-pop menu-pop">
        {children}
        {done && <button type="button" class="pill primary wide" onClick={onClose}>{t('Done')}</button>}
      </div>
    </Sheet>
  );
}

function LightDetail({ d }: { d: DeviceView }) {
  const { act } = useAct(d.id);
  const [on, setOn] = useOptimistic(d.state === 'on');
  const [color, setColor] = useOptimistic(s(d.attrs.color));
  const [kelvin, setKelvin] = useOptimistic(n(d.attrs.kelvin));
  const bri = n(d.attrs.brightness) ?? 0;
  const lo = n(d.attrs.minKelvin) ?? 2000, hi = n(d.attrs.maxKelvin) ?? 6500;
  const { pop, open, close } = usePop<'warmth' | 'colour'>();
  const rows: MenuRow[] = [];
  if (d.attrs.warmth) rows.push({ id: 'warmth', icon: 'sun', label: t('Warmth'), value: kelvin !== null ? `${kelvin} K · ${kelvin < (lo + hi) / 2 ? t('warm') : t('cool')}` : t('Warm ↔ cool') });
  if (d.attrs.colorable) rows.push({ id: 'colour', icon: 'sparkle', label: t('Colour'), value: color ? <span class="row-swatch" style={{ '--c': color }} /> : t('Pick a colour') });
  return (
    <>
      <div class={`hero${on ? ' lit' : ''}`}>
        <span class="hero-icon"><Icon name="bulb" size={30} /></span>
        <div><div class="hero-big">{on ? (d.attrs.dimmable ? `${bri}%` : t('On')) : t('Off')}</div></div>
        <Toggle on={on} label={d.name} onFlip={v => { buzz(); setOn(v); void act('toggle', v); }} />
      </div>
      {d.attrs.dimmable && <Range label={t('Brightness')} value={on ? bri || 1 : 1} min={1} max={100} onCommit={v => { setOn(true); void act('brightness', v); }} />}
      <MenuRows rows={rows} onPick={open} />
      <Pop open={pop === 'warmth'} title={t('Warmth')} onClose={close}>
        <div class="warmth"><Range label={t('Warm ↔ cool')} unit="K" value={kelvin ?? Math.round((lo + hi) / 2)} min={lo} max={hi} step={100} onCommit={v => { setOn(true); setKelvin(v); void act('color_temp', v); }} /></div>
      </Pop>
      <Pop open={pop === 'colour'} title={t('Colour')} onClose={close}>
        <div class="swatches swatches-lg" role="group" aria-label={t('Colour')}>
          {SWATCHES.map(c => <button type="button" class="swatch" aria-label={c} aria-pressed={on && color === c} style={{ '--c': c }} onClick={() => { buzz(); setOn(true); setColor(c); void act('color', c); }} />)}
        </div>
      </Pop>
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
    <div class="np compact">
      <Art d={d} size={84} />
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
  const { pop, open, close } = usePop<'remote' | 'apps' | 'info'>();
  const [q, setQ] = useState('');
  const sources = list(d.attrs.sources);
  const current = s(d.attrs.source);
  const btn = (b: string, label: string, icon?: string) => (
    icon ? <IconButton icon={icon} label={label} onClick={() => { buzz(); void act('button', b); }} />
      : <button type="button" class="pill small" onClick={() => { buzz(); void act('button', b); }}>{label}</button>
  );
  const shown = sources.filter(x => !q || x.toLowerCase().includes(q.toLowerCase()));
  const remoteReady = d.attrs.volume !== undefined;
  const infoLabels = list(d.attrs.infoLabels);
  const rows: MenuRow[] = [];
  if (power && remoteReady) {
    rows.push({ id: 'remote', icon: 'remote', label: t('Remote'), value: t('Arrows, OK, back and home') });
    if (sources.length) rows.push({ id: 'apps', icon: 'tv', label: t('Apps & inputs'), value: current ?? t('Pick an app') });
  }
  if (infoLabels.length) rows.push({ id: 'info', icon: 'info', label: t('TV details'), value: `${infoLabels.length} ${t('facts')}` });
  return (
    <>
      <div class="tv-top">
        <span>{power ? t('On') : t('Off')}</span>
        <Toggle on={power} label={t('Power')} onFlip={v => { buzz(); setPower(v); void act('power', v); }} />
      </div>
      {!power && d.attrs.canWake === true && (
        <div class="off-panel">
          <Icon name="tv" size={40} />
          <p>{t('The TV is off.')}</p>
          <button type="button" class="pill primary wide" disabled={busy} onClick={() => { buzz(); setPower(true); void act('power', true); }}><Icon name="power" size={18} />{t('Turn on TV')}</button>
        </div>
      )}
      {power && !remoteReady && <p class="notice"><Icon name="wifi" size={16} />{t('Starting up… the remote connects in a moment.')}</p>}
      {power && remoteReady && (
        <>
          <NowPlaying d={d} />
          <Transport d={d} act={act} busy={busy} />
          <Volume d={d} act={act} />
        </>
      )}
      <MenuRows rows={rows} onPick={open} />
      <Pop open={pop === 'remote'} title={t('Remote')} onClose={close}>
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
      </Pop>
      <Pop open={pop === 'apps'} title={t('Apps & inputs')} onClose={close} done={false}>
        <div class="apps">
          {sources.length > 8 && <label class="search"><Icon name="search" size={18} /><input type="search" placeholder={t('Find an app')} aria-label={t('Find an app')} value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} /></label>}
          <div class="app-grid">
            {shown.map(src => (
              <button type="button" class="app-tile" aria-pressed={src === current} onClick={() => { buzz(); void act('source', src); close(); }}>
                <span class="app-mono">{src.replace(/[^A-Za-z0-9+]/g, '').slice(0, 2) || '•'}</span><span>{src}</span>
              </button>
            ))}
          </div>
        </div>
      </Pop>
      <Pop open={pop === 'info'} title={t('TV details')} onClose={close} done={false}>
        <InfoList labels={infoLabels} values={list(d.attrs.infoValues)} />
      </Pop>
    </>
  );
}

/** A tidy list of read-only facts about a device. */
function InfoList({ labels, values }: { labels: string[]; values: string[] }) {
  if (!labels.length) return null;
  return (
    <div class="info-list">
      <dl>{labels.map((l, i) => <div><dt>{t(l)}</dt><dd>{t(cap(values[i] ?? '')).replace(/\bTv\b/g, 'TV')}</dd></div>)}</dl>
    </div>
  );
}

const POWER_LABEL: Record<string, string> = { sleep: 'Sleep', shutdown: 'Shut down', restart: 'Restart', hibernate: 'Hibernate', lock: 'Lock', logoff: 'Sign out' };
const MEDIA_ICON: Record<string, [string, string]> = { previous: ['prev', 'Previous'], play_pause: ['playpause', 'Play or pause'], next: ['next', 'Next'], volume_down: ['minus', 'Volume down'], mute: ['mute', 'Mute'], volume_up: ['plus', 'Volume up'] };

function PcDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const [confirm, setConfirm] = useState<string | null>(null);
  const { pop, open, close } = usePop<'open' | 'power'>();
  const owner = view.value?.role === 'owner';
  const online = d.state !== 'off' && d.state !== 'unavailable';
  const apps = list(d.attrs.apps), appLabels = list(d.attrs.appLabels), other = list(d.attrs.other), otherLabels = list(d.attrs.otherLabels);
  const media = list(d.attrs.media), power = list(d.attrs.power);
  const gpu = n(d.attrs.gpu), vram = n(d.attrs.vram);
  const np = nowPlaying(d);
  const rows: MenuRow[] = [];
  if (online && (apps.length || other.length)) rows.push({ id: 'open', icon: 'pc', label: t('Open on the PC'), value: appLabels.slice(0, 3).join(', ') || t('Apps and folders') });
  if (online && owner && power.length) rows.push({ id: 'power', icon: 'power', label: t('Power'), value: power.map(p => t(POWER_LABEL[p] ?? p)).join(', ') });
  const closePower = () => { setConfirm(null); close(); };
  return (
    <>
      <div class="stats">
        <div><small>{t('Status')}</small><b>{online ? t('On') : t('Off or asleep')}</b></div>
        {gpu !== null && <div><small>{t('Graphics card')}</small><b>{Math.round(gpu)}%</b></div>}
        {vram !== null && <div><small>{t('Video memory')}</small><b>{vram} GB</b></div>}
      </div>
      {(d.attrs.aiLoaded !== null && d.attrs.aiLoaded !== undefined) || s(d.attrs.voice) ? (
        <div class="chips status-chips">
          {typeof d.attrs.aiLoaded === 'boolean' && <span class="chip">{d.attrs.aiLoaded ? t('Pup’s AI model is loaded') : t('Pup’s AI model is not loaded')}</span>}
          {s(d.attrs.voice) && <span class="chip">Discord: {t(cap(String(d.attrs.voice)))}</span>}
        </div>
      ) : null}
      {online && (
        <>
          <div class="pc-now"><small>{t('Playing on the PC')}</small><b>{np.title ?? t('Nothing playing')}</b>{np.line2 && <span>{np.line2}</span>}</div>
          {media.length > 0 ? (
            <div class="transport wide">{['previous', 'play_pause', 'next', ...(n(d.attrs.volume) === null ? ['volume_down', 'mute', 'volume_up'] : [])].filter(k => media.includes(k)).map(k => (
              <IconButton icon={MEDIA_ICON[k][0]} label={t(MEDIA_ICON[k][1])} primary={k === 'play_pause'} disabled={busy} onClick={() => { buzz(); void act('media', k); }} />
            ))}</div>
          ) : <Transport d={d} act={act} busy={busy} />}
          <Volume d={d} act={act} />
        </>
      )}
      <MenuRows rows={rows} onPick={open} />
      {!online && <p class="hint">{t('The PC is off or asleep. Turn it on at the PC itself.')}</p>}
      <Pop open={pop === 'open'} title={t('Open on the PC')} onClose={close} done={false}>
        {apps.length > 0 && <div class="app-grid">{apps.map((a, i) => (
          <button type="button" class="app-tile" disabled={busy} onClick={() => { buzz(); void act('open', a); close(); }}>
            <span class="app-mono">{(appLabels[i] ?? '?').replace(/[^A-Za-z0-9]/g, '').slice(0, 2)}</span><span>{appLabels[i]}</span>
          </button>
        ))}</div>}
        {other.length > 0 && <div class="row-btns">{other.map((o, i) => <button type="button" class="pill small" disabled={busy} onClick={() => { void act('open', o); close(); }}>{t(otherLabels[i] ?? o)}</button>)}</div>}
      </Pop>
      <Pop open={pop === 'power'} title={t('Power')} onClose={closePower} done={false}>
        {confirm ? (
          <div class="confirm">
            <p>{t(POWER_LABEL[confirm] ?? confirm)}: {t('are you sure? Unsaved work on the PC may be lost.')}</p>
            <div class="row-btns end">
              <button type="button" class="pill" onClick={() => setConfirm(null)}>{t('Cancel')}</button>
              <button type="button" class="pill danger" disabled={busy} onClick={async () => { buzz(); if (await act('power', { key: confirm, confirmed: true })) closePower(); }}>{t('Yes')}, {t(POWER_LABEL[confirm] ?? confirm).toLowerCase()}</button>
            </div>
          </div>
        ) : (
          <div class="row-btns">{power.map(p => <button type="button" class="pill" onClick={() => setConfirm(p)}><Icon name={p === 'sleep' ? 'moon' : 'power'} size={18} />{t(POWER_LABEL[p] ?? p)}</button>)}</div>
        )}
      </Pop>
    </>
  );
}

function ConsoleDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const reachable = d.state !== 'unreachable';
  const [power, setPower] = useOptimistic(isOn(d));
  const { pop, open, close } = usePop<'pad' | 'info'>();
  const gamer = s(d.attrs.gamer), game = s(d.attrs.game), presence = s(d.attrs.presence);
  const np = nowPlaying(d);
  const press = (b: string) => { buzz(); void act('button', b); };
  const pad = (b: string, label: string, icon: string) => <IconButton icon={icon} label={t(label)} disabled={busy} onClick={() => press(b)} />;
  const face = (b: string, cls: string) => <button type="button" class={`face ${cls}`} aria-label={b} disabled={busy} onClick={() => press(b)}>{b}</button>;
  const infoLabels = list(d.attrs.infoLabels);
  const rows: MenuRow[] = [];
  if (reachable && power && d.attrs.canRemote === true) rows.push({ id: 'pad', icon: 'gamepad', label: t('Controller'), value: t('Arrows, A B X Y and the Xbox button') });
  if (infoLabels.length) rows.push({ id: 'info', icon: 'info', label: t('Xbox details'), value: `${infoLabels.length} ${t('facts')}` });
  return (
    <>
      {reachable ? (
        <div class="tv-top">
          <span>{power ? t('On') : t('Off')}</span>
          <Toggle on={power} label={t('Power')} onFlip={v => { buzz(); setPower(v); void act('power', v); }} />
        </div>
      ) : (
        <p class="notice"><Icon name="wifi" size={16} />{t('Home Assistant can’t reach the Xbox right now. Turn it on at the console; the controls appear once it connects.')}</p>
      )}
      {gamer && (
        <div class="chips status-chips">
          <span class="chip">{gamer}: {d.attrs.gamerOnline === true ? t('online') : t('offline')}</span>
          {game && !(reachable && power && np.title === game) && <span class="chip">{t('Playing')} {game}</span>}
          {!game && presence && d.attrs.gamerOnline === true && <span class="chip">{presence}</span>}
        </div>
      )}
      {reachable && power && (
        <>
          {(np.title || np.app) && (
            <div class="console-now">
              <Art d={d} size={64} />
              <div><b>{np.title ?? np.app}</b>{np.line2 && np.line2 !== np.title && <span>{np.line2}</span>}</div>
            </div>
          )}
          <Transport d={d} act={act} busy={busy} />
        </>
      )}
      {reachable && !power && <p class="hint">{consoleStatus(d)}</p>}
      <MenuRows rows={rows} onPick={open} />
      <Pop open={pop === 'pad'} title={t('Controller')} onClose={close}>
        <div class="pad-layout">
          <div class="dpad">
            {pad('Up', 'Up', 'up')}{pad('Left', 'Left', 'left')}
            <span class="dpad-hub" aria-hidden="true" />
            {pad('Right', 'Right', 'right')}{pad('Down', 'Down', 'down')}
          </div>
          <div class="faces">{face('Y', 'y')}{face('X', 'x')}{face('B', 'b')}{face('A', 'a')}</div>
        </div>
        <div class="row-btns center">
          <button type="button" class="pill small" disabled={busy} onClick={() => press('Nexus')}><Icon name="gamepad" size={16} />{t('Xbox button')}</button>
          <button type="button" class="pill small" disabled={busy} onClick={() => press('View')}>{t('View')}</button>
          <button type="button" class="pill small" disabled={busy} onClick={() => press('Menu')}>{t('Menu')}</button>
        </div>
      </Pop>
      <Pop open={pop === 'info'} title={t('Xbox details')} onClose={close} done={false}>
        <InfoList labels={infoLabels} values={list(d.attrs.infoValues)} />
      </Pop>
    </>
  );
}

const VAC_MODES: Record<string, [string, string]> = { vacuum: ['Vacuum', 'fan'], vac_and_mop: ['Vacuum & mop', 'sparkle'], mop: ['Mop', 'drop'] };
const SUCTION: Record<string, string> = { quiet: 'Quiet', balanced: 'Balanced', standard: 'Standard', turbo: 'Turbo', strong: 'Strong', max: 'Max', max_plus: 'Max+', gentle: 'Gentle' };
const CARE: Record<string, [string, number | null]> = { filter: ['Filter', 150], mainBrush: ['Main brush', 300], sideBrush: ['Side brush', 200], sensors: ['Sensors', 30], strainer: ['Dock strainer', null] };
const TANKS: Record<string, string> = { dirty: 'Empty the dirty-water tank', clean: 'Refill the clean-water tank', robot: 'The robot’s water tank is low' };
function ago(iso: string | null) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return null;
  const at = new Date(iso), today = new Date();
  const days = Math.round((new Date(today.toDateString()).getTime() - new Date(at.toDateString()).getTime()) / 86_400_000);
  const time = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return days <= 0 ? `${t('today')} ${time}` : days === 1 ? `${t('yesterday')} ${time}` : at.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
}

function VacuumRing({ pct, tone, children }: { pct: number; tone: 'go' | 'ok' | 'low'; children: ComponentChildren }) {
  const r = 54, c = 2 * Math.PI * r;
  return (
    <div class={`robo-ring robo-${tone}`}>
      <svg viewBox="0 0 128 128" aria-hidden="true">
        <circle class="track" cx="64" cy="64" r={r} />
        <circle class="arc" cx="64" cy="64" r={r} stroke-dasharray={c} stroke-dashoffset={c * (1 - Math.max(0, Math.min(100, pct)) / 100)} />
      </svg>
      <div class="robo-ring-mid">{children}</div>
    </div>
  );
}

function VacuumMap({ id }: { id: string }) {
  const [tick, setTick] = useState(() => Date.now());
  const [ok, setOk] = useState(true);
  useEffect(() => { const h = setInterval(() => setTick(Date.now()), 15000); return () => clearInterval(h); }, []);
  if (!ok) return null;
  return <div class="robo-map"><img src={`/api/camera/${encodeURIComponent(id)}?t=${tick}`} alt={t('Map of the house')} onError={() => setOk(false)} /></div>;
}

function VacuumDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const st = String(d.attrs.status ?? d.state);
  const cleaning = st === 'cleaning', paused = st === 'paused', home = st === 'docked';
  const bat = n(d.attrs.battery), pct = n(d.attrs.progress);
  const speeds = list(d.attrs.fanSpeeds).filter(x => SUCTION[x]);
  const [speed, setSpeed] = useOptimistic(s(d.attrs.fanSpeed));
  const modes = list(d.attrs.modes);
  const [mode, setMode] = useOptimistic(s(d.attrs.mode));
  const mops = list(d.attrs.mopLevels);
  const [mop, setMop] = useOptimistic(s(d.attrs.mop));
  const areaIds = list(d.attrs.areaIds), areaNames = list(d.attrs.areaNames);
  const [picked, setPicked] = useState<string | null>(null);
  const icons = new Map((view.value?.rooms ?? []).map(r => [r.name.toLowerCase(), r.icon]));
  const warnings = [...list(d.attrs.tanks).map(k => t(TANKS[k] ?? k)), ...list(d.attrs.errors).map(e => humane(e))];
  const detail = s(d.attrs.detail);
  const title = t(home && detail && VAC_DETAIL[detail] ? VAC_DETAIL[detail] : VAC_STATUS[st] ?? humane(st));
  const area = n(d.attrs.cleanArea), mins = n(d.attrs.cleanMinutes);
  const facts = cleaning || paused
    ? [s(d.attrs.room), area !== null ? `${area} m²` : null, mins !== null ? `${mins} min` : null]
    : [ago(s(d.attrs.lastEnd)) ? `${t('Last clean')} ${ago(s(d.attrs.lastEnd))}` : null, area !== null && mins !== null ? `${area} m² · ${mins} min` : null];
  const ringPct = (cleaning || paused) && pct !== null ? pct : bat ?? 0;
  const tone = cleaning || paused ? 'go' : bat !== null && bat < 20 ? 'low' : 'ok';
  const care = list(d.attrs.care).map(x => { const [k, h] = x.split(':'); return { k, h: Number(h) }; }).filter(x => CARE[x.k]);
  const due = care.filter(c => c.h <= 0).length;
  const [pop, setPop] = useState<null | 'how' | 'rooms' | 'care' | 'map'>(null);
  const close = () => setPop(null);
  const howText = [mode ? t(VAC_MODES[mode]?.[0] ?? humane(mode)) : null, mode !== 'mop' && speed && SUCTION[speed] ? t(SUCTION[speed]) : null, mode && mode !== 'vacuum' && mop ? t(cap(mop)) : null].filter(Boolean).join(' · ');
  const rows: { id: 'how' | 'rooms' | 'care' | 'map'; icon: string; label: string; value: string; alert?: boolean }[] = [];
  if (modes.length > 1 || speeds.length || mops.length) rows.push({ id: 'how', icon: 'sparkle', label: t('How to clean'), value: howText || t('Settings') });
  if (areaIds.length) rows.push({ id: 'rooms', icon: 'home', label: t('Clean one room'), value: picked ? `${t('Cleaning')} ${areaNames[areaIds.indexOf(picked)] ?? ''}` : t('Pick a room') });
  if (care.length) rows.push({ id: 'care', icon: 'gauge', label: t('Care'), value: due ? `${due} ${t(due === 1 ? 'needs attention' : 'need attention')}` : t('All good'), alert: due > 0 });
  if (d.attrs.map === true) rows.push({ id: 'map', icon: 'search', label: t('Map'), value: t('Show the map') });
  return (
    <div class="robo">
      {warnings.map(w => <p class="notice robo-warn" key={w}><Icon name="alert" size={18} />{w}</p>)}
      <div class={`robo-hero${cleaning ? ' busy' : ''}`}>
        <VacuumRing pct={ringPct} tone={tone}>
          <span class="robo-bot"><Icon name="robot" size={28} /></span>
          <b>{ringPct}%</b>
          <small>{cleaning || paused ? t('done') : t('Battery')}</small>
        </VacuumRing>
        <div class="robo-text">
          <b>{title}</b>
          {facts.filter(Boolean).map(f => <span key={f}>{f}</span>)}
          {(cleaning || paused) && bat !== null && <span class="robo-batt"><span class="cell"><i style={{ width: `${bat}%` }} /></span>{bat}%</span>}
        </div>
      </div>
      <div class="robo-actions">
        {cleaning
          ? <button type="button" class="action-tile primary" disabled={busy} onClick={() => { buzz(); void act('pause'); }}><Icon name="pause" />{t('Pause')}</button>
          : <button type="button" class="action-tile primary" disabled={busy} onClick={() => { buzz(); void act('start'); }}><Icon name="play" />{t(paused ? 'Carry on' : 'Clean everything')}</button>}
        <button type="button" class="action-tile" aria-label={t('Dock')} title={t('Dock')} disabled={busy || home} onClick={() => void act('return_to_base')}><Icon name="dock" /></button>
        <button type="button" class="action-tile" aria-label={t('Find it')} title={t('Find it')} disabled={busy} onClick={() => void act('locate')}><Icon name="search" /></button>
      </div>
      {rows.length > 0 && (
        <div class="robo-rows">{rows.map(r => (
          <button type="button" key={r.id} class={`robo-row${r.alert ? ' alert' : ''}`} onClick={() => setPop(r.id)}>
            <span class="robo-row-icon"><Icon name={r.icon} size={20} /></span>
            <span class="robo-row-text"><b>{r.label}</b><small>{r.value}</small></span>
            <Icon name="chevron" size={18} />
          </button>
        ))}</div>
      )}
      <Sheet open={pop === 'how'} title={t('How to clean')} onClose={close}>
        <div class="robo robo-pop">
          {modes.length > 1 && (
            <div class="robo-modes">{modes.map(m => (
              <button type="button" key={m} aria-pressed={mode === m} disabled={busy} onClick={() => { buzz(); setMode(m); void act('mode', m); }}>
                <Icon name={VAC_MODES[m]?.[1] ?? 'dot'} size={24} /><span>{t(VAC_MODES[m]?.[0] ?? humane(m))}</span>
              </button>
            ))}</div>
          )}
          {speeds.length > 0 && mode !== 'mop' && (
            <section><h3 class="sheet-sub">{t('Suction')}</h3>
              <div class="segmented robo-levels">{speeds.map(x => <button type="button" key={x} aria-pressed={speed === x} onClick={() => { setSpeed(x); void act('fan_speed', x); }}>{t(SUCTION[x])}</button>)}</div></section>
          )}
          {mops.length > 0 && mode !== 'vacuum' && (
            <section><h3 class="sheet-sub">{t('Mop water')}</h3>
              <div class="segmented robo-levels">{mops.map(x => <button type="button" key={x} aria-pressed={mop === x} onClick={() => { setMop(x); void act('mop', x); }}>{t(cap(x))}</button>)}</div></section>
          )}
          <button type="button" class="pill primary wide" onClick={close}>{t('Done')}</button>
        </div>
      </Sheet>
      <Sheet open={pop === 'rooms'} title={t('Clean one room')} onClose={close}>
        <div class="robo-rooms robo-pop">{areaIds.map((id, i) => {
          const name = areaNames[i] ?? id;
          return (
            <button type="button" key={id} class="robo-room" aria-pressed={picked === id} disabled={busy} onClick={() => { buzz(); setPicked(id); void act('clean_area', id).then(ok => { if (ok) { say(`${t('Cleaning')} ${name}`); close(); } else setPicked(null); }); }}>
              <span class="robo-room-icon"><Icon name={icons.get(name.toLowerCase()) ?? 'home'} size={22} /></span>
              <span>{name}</span>
              {picked === id && <Icon name="check" size={16} />}
            </button>
          );
        })}</div>
      </Sheet>
      <Sheet open={pop === 'care'} title={t('Care')} onClose={close}>
        <ul class="robo-care robo-pop">{care.map(({ k, h }) => {
          const [label, life] = CARE[k];
          const over = h <= 0, soon = !over && h < 10;
          return (
            <li key={k} class={over ? 'due' : soon ? 'soon' : ''}>
              <span>{t(label)}</span>
              {life ? <span class="meter"><i style={{ width: `${Math.max(3, Math.min(100, (h / life) * 100))}%` }} /></span> : <span />}
              <b>{over ? t('Clean or replace') : `${h} ${t('h left')}`}</b>
            </li>
          );
        })}</ul>
      </Sheet>
      <Sheet open={pop === 'map'} title={t('Map')} onClose={close}>
        <VacuumMap id={d.id} />
      </Sheet>
    </div>
  );
}

const OVEN_STATUS: Record<string, string> = { inactive: 'Off', ready: 'Ready', delayedstart: 'Starting later', run: 'Cooking', pause: 'Paused', actionrequired: 'Needs attention', finished: 'Done', error: 'Error', aborting: 'Stopping' };
const PHASE: Record<string, string> = { Idle: 'Off', Preheating: 'Preheating', 'Ready for food': 'Hot, put the food in', Cooking: 'Cooking', Done: 'Food is done' };
export function ovenStatus(d: DeviceView) {
  const phase = s(d.attrs.phase);
  const st = d.attrs.dash === true && phase && phase !== 'Idle' ? t(PHASE[phase] ?? phase) : t(OVEN_STATUS[String(d.attrs.status)] ?? cap(String(d.attrs.status ?? d.state)));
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
  const [setup, setSetup] = useState(false);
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
          <MenuRows rows={[{ id: 'setup', icon: 'oven', label: t('Programme'), value: `${label} · ${temp}°C · ${minutes} min` }]} onPick={() => { setConfirm(false); setSetup(true); }} />
          <Pop open={setup} title={t('Programme')} onClose={() => setSetup(false)}>
            <div class="chips">{programs.map((p, i) => <button type="button" class="chip" aria-pressed={p === program} onClick={() => setProgram(p)}>{labels[i] ?? p}</button>)}</div>
            <Range label={t('Temperature')} unit="°C" value={temp} min={min} max={max} step={5} onCommit={v => setTemp(v)} />
            <div class="stepper-row">
              <span>{t('Time')}</span>
              <IconButton icon="minus" label={t('Less time')} disabled={minutes <= 5} onClick={() => setMinutes(m => Math.max(5, m - 5))} />
              <b>{minutes} min</b>
              <IconButton icon="plus" label={t('More time')} disabled={minutes >= 240} onClick={() => setMinutes(m => Math.min(240, m + 5))} />
            </div>
          </Pop>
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

/** The oven, driven the same way as the "new dash AI" dashboard: through its HA scripts. */
function OvenDashDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const phase = s(d.attrs.phase) ?? 'Idle';
  const status = String(d.attrs.status);
  const running = ['run', 'pause', 'delayedstart'].includes(status);
  const idle = !running && (phase === 'Idle' || phase === 'Done');
  const modes = list(d.attrs.modes);
  const min = n(d.attrs.min) ?? 50, max = n(d.attrs.max) ?? 250;
  const [mode, setMode] = useState(s(d.attrs.mode) ?? modes[0] ?? '4D hot air');
  const [temp, setTemp] = useState(Math.min(max, Math.max(min, Math.round((n(d.attrs.defTemp) ?? 180) / 5) * 5)));
  const [minutes, setMinutes] = useState(n(d.attrs.defTime) ?? 15);
  const [preheat, setPreheat] = useState(d.attrs.defPreheat === true);
  const [allModes, setAllModes] = useState(false);
  const [ask, setAsk] = useState<{ action: string; value: Record<string, unknown>; text: string } | null>(null);
  const { pop, open, close } = usePop<'quick' | 'own'>();
  useEffect(() => { if (running) setAsk(null); }, [running]);
  const mw = mode.startsWith('Microwave');
  const progress = n(d.attrs.progress);
  const finishAt = clock(s(d.attrs.finish));
  const temp0 = n(d.attrs.temperature), target = n(d.attrs.target);
  const presets = list(d.attrs.presets), presetNames = list(d.attrs.presetNames), presetLines = list(d.attrs.presetLines);
  const slots = list(d.attrs.recipeSlots), recipeNames = list(d.attrs.recipeNames), recipeLines = list(d.attrs.recipeLines);
  const main = ['4D hot air', 'Normal heat', 'Air fry', 'Microwave 600 W'].filter(m => modes.includes(m));
  const shown = allModes ? modes : main.includes(mode) || !mode ? main : [...main, mode];
  const confirmAndGo = async () => { if (!ask) return; buzz(); if (await act(ask.action, { ...ask.value, confirmed: true })) setAsk(null); };
  return (
    <>
      <div class="stats">
        <div><small>{t('Status')}</small><b>{t(PHASE[phase] ?? phase)}</b></div>
        <div><small>{t('Inside')}</small><b>{temp0 !== null ? `${Math.round(temp0)}°` : '–'}{target !== null && (phase === 'Preheating' || running) ? <span class="muted"> / {Math.round(target)}°</span> : null}</b></div>
        {running && finishAt && phase === 'Cooking' && <div><small>{t('Ready at')}</small><b>{finishAt}</b></div>}
      </div>

      {phase === 'Preheating' && <p class="notice"><Icon name="thermo" size={16} />{t('Heating up. You’ll get a “food in” button once it’s hot.')}</p>}
      {phase === 'Ready for food' && (
        <button type="button" class="pill primary wide tall" disabled={busy || d.attrs.canFoodIn !== true} onClick={() => { buzz(); void act('food_in'); }}>
          <Icon name="play" size={18} />{t('Food is in, start the timer')}
        </button>
      )}
      {running && (
        <>
          {phase === 'Cooking' && progress !== null && <div class="progress"><div class="bar"><i style={{ width: `${progress}%` }} /></div><div class="times"><span>{progress}%</span><span>{s(d.attrs.activeProgram) ? cap(String(d.attrs.activeProgram)) : ''}</span></div></div>}
          <div class="row-btns">
            {d.attrs.canAddTime === true && <><button type="button" class="pill" disabled={busy} onClick={() => void act('add_time', 5)}>+5 min</button><button type="button" class="pill" disabled={busy} onClick={() => void act('add_time', 10)}>+10 min</button></>}
            {status === 'run' && d.attrs.canPause === true && <button type="button" class="pill" disabled={busy} onClick={() => void act('pause')}><Icon name="pause" size={18} />{t('Pause')}</button>}
            {status === 'pause' && d.attrs.canResume === true && <button type="button" class="pill" disabled={busy} onClick={() => void act('resume')}><Icon name="play" size={18} />{t('Resume')}</button>}
          </div>
          {ask?.action === 'stop' ? (
            <div class="confirm"><p>{t('Stop the oven?')}</p><div class="row-btns end">
              <button type="button" class="pill" onClick={() => setAsk(null)}>{t('Cancel')}</button>
              <button type="button" class="pill danger" disabled={busy} onClick={async () => { buzz(); if (await act('stop')) setAsk(null); }}>{t('Yes, stop')}</button>
            </div></div>
          ) : <button type="button" class="pill danger wide" disabled={busy} onClick={() => setAsk({ action: 'stop', value: {}, text: '' })}><Icon name="close" size={18} />{t('Stop the oven')}</button>}
        </>
      )}

      {idle && (
        <>
          {d.attrs.blocker && <p class="notice"><Icon name="lock" size={16} />{t(String(d.attrs.blocker))}</p>}
          {ask ? (
            <div class="confirm">
              <p>{ask.text}</p>
              <div class="row-btns end">
                <button type="button" class="pill" onClick={() => setAsk(null)}>{t('Cancel')}</button>
                <button type="button" class="pill primary" disabled={busy || !d.attrs.ready} onClick={() => void confirmAndGo()}>{t('Yes, start')}</button>
              </div>
            </div>
          ) : (
            <>
              <MenuRows rows={[
                { id: 'quick', icon: 'star', label: t('Quick start'), value: [...presetNames.map(x => t(x)), ...recipeNames].slice(0, 3).join(', ') || t('Presets') },
                { id: 'own', icon: 'thermo', label: t('Your own settings'), value: `${t(mode)}${mw ? '' : ` · ${temp}°C`}${minutes > 0 ? ` · ${minutes} min` : ''}` },
              ]} onPick={open} />
              <Pop open={pop === 'quick'} title={t('Quick start')} onClose={close} done={false}>
                  <div class="recipe-grid">{presets.map((p, i) => (
                    <button type="button" class="recipe" disabled={!d.attrs.ready} onClick={() => { close(); setAsk({ action: 'preset', value: { id: p }, text: `${t('Start')} ${t(presetNames[i])}: ${presetLines[i]}?` }); }}>
                      <b>{t(presetNames[i])}</b><span>{presetLines[i]}</span>
                    </button>
                  ))}</div>
                  {slots.length > 0 && (
                    <>
                      <h3 class="sheet-sub">{t('Cookbook')}</h3>
                      <div class="recipe-grid">{slots.map((sl, i) => (
                        <button type="button" class="recipe mine" disabled={!d.attrs.ready} onClick={() => { close(); setAsk({ action: 'recipe', value: { slot: Number(sl) }, text: `${t('Start')} ${recipeNames[i]}: ${recipeLines[i]}?` }); }}>
                          <b>{recipeNames[i]}</b><span>{recipeLines[i]}</span>
                        </button>
                      ))}</div>
                    </>
                  )}
              </Pop>
              <Pop open={pop === 'own'} title={t('Your own settings')} onClose={close} done={false}>
                  <div class="chips">
                    {shown.map(m => <button type="button" class="chip" aria-pressed={m === mode} onClick={() => setMode(m)}>{t(m)}</button>)}
                    {modes.length > shown.length && !allModes && <button type="button" class="chip" onClick={() => setAllModes(true)}>{t('More modes')}…</button>}
                  </div>
                  {!mw && <Range label={t('Temperature')} unit="°C" value={temp} min={min} max={max} step={5} onCommit={v => setTemp(v)} />}
                  <div class="stepper-row">
                    <span>{t('Cook time')}</span>
                    <IconButton icon="minus" label={t('Less time')} disabled={minutes <= (mw ? 1 : 0)} onClick={() => setMinutes(m => Math.max(mw ? 1 : 0, m - (m > 10 ? 5 : 1)))} />
                    <b>{minutes > 0 ? `${minutes} min` : t('No timer')}</b>
                    <IconButton icon="plus" label={t('More time')} disabled={minutes >= 240} onClick={() => setMinutes(m => Math.min(240, m + (m >= 10 ? 5 : 1)))} />
                  </div>
                  {!mw && <div class="toggle-row"><span>{t('Preheat first')}<small>{t('Heats up, then you press “food is in”.')}</small></span><Toggle on={preheat} label={t('Preheat first')} onFlip={setPreheat} /></div>}
                  <button type="button" class="pill primary wide" disabled={!d.attrs.ready} onClick={() => {
                    const mins = mw ? Math.max(1, minutes) : minutes;
                    close();
                    setAsk({ action: 'start', value: { mode, temperature: temp, minutes: mins, preheat: preheat && !mw }, text: `${t('Start')} ${t(mode)}${mw ? '' : ` ${t('at')} ${temp}°C`}${mins > 0 ? ` ${t('for')} ${mins} min` : ''}${preheat && !mw ? `, ${t('preheat first')}` : ''}?` });
                  }}><Icon name="play" size={18} />{preheat && !mw ? t('Preheat') : t('Start')}…</button>
              </Pop>
            </>
          )}
        </>
      )}
    </>
  );
}

const clock = (iso: string | null) => (iso && Number.isFinite(Date.parse(iso)) ? new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : null);
const duration = (sec: number | null) => {
  if (sec === null || sec <= 0) return null;
  const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

const DISH_STATUS: Record<string, string> = { ...OVEN_STATUS, run: 'Washing', finished: 'Clean', inactive: 'Off' };
export function dishwasherStatus(d: DeviceView) {
  const st = t(DISH_STATUS[String(d.attrs.status)] ?? cap(String(d.attrs.status ?? d.state)));
  const at = clock(s(d.attrs.finish));
  if (isOn(d)) return [st, at ? `${t('Ready at')} ${at}` : n(d.attrs.progress) !== null ? `${n(d.attrs.progress)}%` : null].filter(Boolean).join(' · ');
  return [st, d.attrs.door === 'open' ? t('Door open') : null].filter(Boolean).join(' · ');
}

function DishwasherDetail({ d }: { d: DeviceView }) {
  const progress = n(d.attrs.progress);
  const at = clock(s(d.attrs.finish));
  const door = s(d.attrs.door);
  return (
    <>
      <div class="stats">
        <div><small>{t('Status')}</small><b>{t(DISH_STATUS[String(d.attrs.status)] ?? cap(String(d.attrs.status)))}</b></div>
        {door && <div><small>{t('Door')}</small><b>{t(cap(door))}</b></div>}
        {s(d.attrs.program) && <div><small>{t('Programme')}</small><b>{String(d.attrs.program)}</b></div>}
        {isOn(d) && at && <div><small>{t('Ready at')}</small><b>{at}</b></div>}
      </div>
      {isOn(d) && progress !== null && <div class="progress"><div class="bar"><i style={{ width: `${progress}%` }} /></div><div class="times"><span>{progress}%</span><span /></div></div>}
      <p class="hint">{t('Start and stop the dishwasher on the machine itself.')}</p>
    </>
  );
}

const PRINT_STATUS: Record<string, string> = { printing: 'Printing', paused: 'Paused', completed: 'Done', complete: 'Done', idle: 'Idle', standby: 'Idle', preparing: 'Getting ready', heating: 'Heating up', error: 'Error', stopped: 'Stopped', cancelled: 'Stopped', offline: 'Offline' };
const printStatusText = (d: DeviceView) => t(PRINT_STATUS[String(d.attrs.status)] ?? cap(String(d.attrs.status ?? d.state)));
export function printerStatus(d: DeviceView) {
  const pct = n(d.attrs.progress);
  if (d.attrs.active === true) return [printStatusText(d), pct !== null ? `${pct}%` : null, duration(n(d.attrs.left)) ? `${duration(n(d.attrs.left))} ${t('left')}` : null].filter(Boolean).join(' · ');
  return printStatusText(d);
}

function Snapshot({ id }: { id: string }) {
  const [tick, setTick] = useState(() => Date.now());
  const [ok, setOk] = useState(true);
  useEffect(() => { const h = setInterval(() => setTick(Date.now()), 5000); return () => clearInterval(h); }, []);
  if (!ok) return null;
  return <img class="snapshot" src={`/api/camera/${encodeURIComponent(id)}?t=${tick}`} alt={t('Printer camera')} onError={() => setOk(false)} />;
}

function PrinterDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const [light, setLight] = useOptimistic(d.attrs.light === 'on');
  const [confirm, setConfirm] = useState(false);
  const owner = view.value?.role === 'owner';
  const active = d.attrs.active === true;
  const paused = d.attrs.status === 'paused';
  const pct = n(d.attrs.progress);
  const left = duration(n(d.attrs.left));
  const temp = (now: unknown, target: unknown) => {
    const a = n(now), b = n(target);
    if (a === null) return '–';
    return <>{a}°{b && Math.abs(b - a) > 2 ? <small class="to"> → {b}°</small> : null}</>;
  };
  const done = left ? clock(new Date(Date.now() + n(d.attrs.left)! * 1000).toISOString()) : null;
  const { pop, open, close } = usePop<'camera' | 'temps'>();
  const deg = (v: unknown) => (n(v) !== null ? `${n(v)}°` : '–');
  const rows: MenuRow[] = [];
  if (d.attrs.camera === true) rows.push({ id: 'camera', icon: 'camera', label: t('Camera'), value: t('See the print bed') });
  rows.push({ id: 'temps', icon: 'thermo', label: t('Temperatures'), value: `${t('Nozzle')} ${deg(d.attrs.nozzle)} · ${t('Bed')} ${deg(d.attrs.bed)}` });
  return (
    <>
      <div class="stats">
        <div><small>{t('Status')}</small><b>{printStatusText(d)}</b></div>
        {active && left && <div><small>{t('Time left')}</small><b>{left}</b></div>}
        {active && done && <div><small>{t('Ready at')}</small><b>{done}</b></div>}
      </div>
      {s(d.attrs.file) && <p class="detail-file"><Icon name="printer" size={16} />{String(d.attrs.file)}</p>}
      {pct !== null && (
        <div class="progress"><div class="bar"><i style={{ width: `${pct}%` }} /></div>
          <div class="times"><span>{pct}%</span><span>{n(d.attrs.layer) !== null && n(d.attrs.layers) ? `${t('Layer')} ${n(d.attrs.layer)} / ${n(d.attrs.layers)}` : ''}</span></div></div>
      )}
      <MenuRows rows={rows} onPick={open} />
      <Pop open={pop === 'camera'} title={t('Camera')} onClose={close} done={false}>
        {pop === 'camera' && <Snapshot id={d.id} />}
      </Pop>
      <Pop open={pop === 'temps'} title={t('Temperatures')} onClose={close} done={false}>
        <div class="stats">
          <div><small>{t('Nozzle')}</small><b>{temp(d.attrs.nozzle, d.attrs.nozzleTarget)}</b></div>
          <div><small>{t('Bed')}</small><b>{temp(d.attrs.bed, d.attrs.bedTarget)}</b></div>
          {n(d.attrs.chamber) !== null && <div><small>{t('Inside')}</small><b>{n(d.attrs.chamber)}°</b></div>}
        </div>
      </Pop>
      {s(d.attrs.filament) && d.attrs.filament !== 'normal' && <p class="notice"><Icon name="drop" size={16} />{t('Filament')}: {cap(String(d.attrs.filament))}</p>}
      {d.attrs.light !== null && d.attrs.light !== undefined && (
        <div class="row-line"><span>{t('Printer light')}</span><Toggle on={light} label={t('Printer light')} onFlip={v => { setLight(v); void act('light', v); }} /></div>
      )}
      {active && owner && (
        confirm ? (
          <div class="confirm">
            <p>{t('Stop this print? It can’t be resumed.')}</p>
            <div class="row-btns end">
              <button type="button" class="pill" onClick={() => setConfirm(false)}>{t('Cancel')}</button>
              <button type="button" class="pill danger" disabled={busy} onClick={async () => { buzz(); if (await act('stop', { confirmed: true })) setConfirm(false); }}>{t('Yes, stop')}</button>
            </div>
          </div>
        ) : (
          <div class="row-btns">
            {paused
              ? d.attrs.canResume === true && <button type="button" class="pill primary" disabled={busy} onClick={() => void act('resume')}><Icon name="play" size={18} />{t('Resume')}</button>
              : d.attrs.canPause === true && <button type="button" class="pill" disabled={busy} onClick={() => void act('pause')}><Icon name="pause" size={18} />{t('Pause')}</button>}
            {d.attrs.canStop === true && <button type="button" class="pill danger" disabled={busy} onClick={() => setConfirm(true)}><Icon name="close" size={18} />{t('Stop print')}</button>}
          </div>
        )
      )}
    </>
  );
}

const hhmm = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
/** The next moment the clock shows hh:mm (today, or tomorrow if that has passed). */
export function nextAt(time: string, now = new Date()) {
  const [h, m] = time.split(':').map(Number);
  const at = new Date(now); at.setHours(h, m, 0, 0);
  if (at.getTime() - now.getTime() < 5 * 60_000) at.setDate(at.getDate() + 1);
  return at.getTime();
}
const dayWord = (ms: number) => (new Date(ms).toDateString() === new Date().toDateString() ? t('today') : t('tomorrow'));
export function alarmStatus(d: DeviceView) {
  const u = n(d.attrs.until);
  return u ? `${t('Set for')} ${hhmm(u)}` : t('Off');
}

function AlarmDetail({ d }: { d: DeviceView }) {
  const { act, busy } = useAct(d.id);
  const until = n(d.attrs.until);
  const sleeping = d.attrs.sleep === true;
  const sleepUntil = n(d.attrs.sleepUntil);
  const [time, setTime] = useState(until ? new Date(until).toTimeString().slice(0, 5) : '08:00');
  const [editing, setEditing] = useState(!until);
  const [sleep, setSleep] = useOptimistic(sleeping || !until);
  useEffect(() => { setEditing(!until); }, [until]);
  const at = nextAt(time);
  const lights = n(d.attrs.lights) ?? 0;
  const fadeHint = lights ? t('At the alarm, the lights in this room fade on like a sunrise over 15 minutes.') : '';
  const sleepRow = (on: boolean, flip: (v: boolean) => void, sub: string) => (
    <div class="sleep-row">
      <Icon name="moon" size={22} />
      <span><b>{t('Sleep mode')}</b><small>{sub}</small></span>
      <Toggle on={on} label={t('Sleep mode')} onFlip={flip} />
    </div>
  );
  return (
    <>
      {until && !editing ? (
        <>
          <div class="alarm-face lit"><small>{t('Wake-up at')}</small><b>{hhmm(until)}</b><span>{dayWord(until)}</span></div>
          {sleepRow(sleeping, v => { setSleep(v); void act('sleep', v); }, sleeping ? t('Motion lights stay off until the alarm.') : t('Motion lights work as usual tonight.'))}
          <p class="hint">{fadeHint}</p>
          <div class="row-btns">
            <button type="button" class="pill" onClick={() => setEditing(true)}><Icon name="alarm" size={18} />{t('Change')}</button>
            <button type="button" class="pill danger" disabled={busy} onClick={() => void act('cancel')}><Icon name="close" size={18} />{t('Turn off alarm')}</button>
          </div>
        </>
      ) : (
        <>
          <label class="alarm-face">
            <small>{t('Wake me at')}</small>
            <input type="time" value={time} step={300} onInput={e => setTime((e.target as HTMLInputElement).value || time)} aria-label={t('Wake me at')} />
            <span>{dayWord(at)}</span>
          </label>
          <div class="chips">{['07:00', '07:30', '08:00', '08:30', '09:00', '10:00'].map(x => <button type="button" class="chip" aria-pressed={x === time} onClick={() => setTime(x)}>{x}</button>)}</div>
          {sleepRow(sleep, setSleep, sleep ? t('Motion lights stay off until the alarm.') : t('Motion lights work as usual tonight.'))}
          <p class="hint">{fadeHint}</p>
          <div class="row-btns">
            {until && <button type="button" class="pill" onClick={() => setEditing(false)}>{t('Cancel')}</button>}
            <button type="button" class="pill primary wide" disabled={busy} onClick={async () => { buzz(); if (await act('set', { at, sleep })) setEditing(false); }}><Icon name="alarm" size={18} />{t('Set alarm for')} {time}</button>
          </div>
          {!until && (
            <div class="sleep-alone">
              {sleeping
                ? <button type="button" class="pill wide" disabled={busy} onClick={() => void act('sleep', false)}><Icon name="sun" size={18} />{t('End sleep mode')}{sleepUntil ? ` (${t('ends')} ${hhmm(sleepUntil)})` : ''}</button>
                : <button type="button" class="link-btn" disabled={busy} onClick={() => void act('sleep', true)}><Icon name="moon" size={16} />{t('Only sleep mode, no alarm')}</button>}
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
