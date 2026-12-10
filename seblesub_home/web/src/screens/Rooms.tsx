import { useEffect, useState } from 'preact/hooks';
import type { ViewModel, DeviceView } from '../types.ts';
import { api } from '../api.ts';
import { say, errorText } from '../store.ts';
import { Icon } from '../icons.tsx';
import { t } from '../i18n.ts';
import { roomSummary } from '../summary.ts';
import { DeviceCard } from '../components/DeviceCard.tsx';
import { ClimateLine } from './Home.tsx';
import { Sheet, Toggle } from '../ui.tsx';

type Lighting = NonNullable<ViewModel['rooms'][number]['lighting']>;
/** Owner only: Adaptive Lighting and the automations that drive this room's lights, each on or off. */
function LightingSettings({ room, items }: { room: string; items: Lighting }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const flip = async (entity: string, on: boolean) => {
    setBusy(entity);
    try { await api.lighting(room, entity, on); } catch (e) { say(errorText(e)); } finally { setBusy(null); }
  };
  const groups: [string, Lighting][] = [['Adaptive lighting', items.filter(i => i.kind === 'adaptive')], ['Automations', items.filter(i => i.kind === 'automation')]];
  const off = items.filter(i => !i.on).length;
  return (
    <>
      <button type="button" class="pill small lighting-btn" onClick={() => setOpen(true)}>
        <Icon name="sparkle" size={16} />{t('Lighting settings')}{off > 0 && <span class="count">{off} {t('off')}</span>}
      </button>
      <Sheet open={open} title={t('Lighting settings')} onClose={() => setOpen(false)}>
        {groups.map(([label, list]) => list.length > 0 && (
          <section>
            <h3 class="sheet-sub">{t(label)}</h3>
            <div class="setting-list">{list.map(i => (
              <div class={`setting-row${i.on ? '' : ' is-off'}`}>
                <span>{i.name}</span>
                <Toggle on={i.on} label={i.name} disabled={busy === i.entity} onFlip={v => void flip(i.entity, v)} />
              </div>
            ))}</div>
          </section>
        ))}
        <p class="hint">{t('Switching an automation off stops it until you switch it back on.')}</p>
      </Sheet>
    </>
  );
}

export function Rooms({ v }: { v: ViewModel }) {
  return (
    <main class="screen">
      <h1 class="hi">{t('Rooms')}</h1>
      {v.rooms.length === 0 && <p class="empty">{t('Ask the owner to add rooms in Settings.')}</p>}
      <div class="list">
        {v.rooms.map(r => {
          const sum = roomSummary(r.devices);
          return (
            <a class={`card row-link${sum.lit ? ' lit' : ''}`} href={`#/room/${r.id}`}>
              <span class="dev-icon"><Icon name={r.icon} /></span>
              <span class="dev-name"><b>{r.name}</b><small>{sum.text}</small></span>
              {r.climate && <ClimateLine c={r.climate} />}
              <Icon name="chevron" size={18} />
            </a>
          );
        })}
      </div>
    </main>
  );
}

const GROUPS: [string, string[]][] = [
  ['Lights & switches', ['light', 'switch', 'fan']], ['Wake-up', ['alarm']], ['Climate', ['climate']], ['Media', ['tv', 'media', 'console']],
  ['Kitchen & cleaning', ['oven', 'dishwasher', 'vacuum']], ['Computer', ['pc']], ['Making', ['printer']], ['Other', ['scene', 'script', 'sensor', 'binary_sensor']],
];

function LightsOff({ devices }: { devices: ViewModel['rooms'][number]['devices'] }) {
  const lit = devices.filter(d => (d.type === 'light' || d.type === 'switch') && d.state === 'on');
  const [busy, setBusy] = useState(false);
  if (!lit.length) return null;
  return (
    <button type="button" class="pill small" disabled={busy} onClick={async () => {
      setBusy(true);
      const results = await Promise.allSettled(lit.map(d => api.action(d.id, 'toggle', false)));
      setBusy(false);
      const failed = results.filter(r => r.status === 'rejected');
      if (failed.length) say(errorText((failed[0] as PromiseRejectedResult).reason));
    }}><Icon name="power" size={16} />{t('Lights off')}</button>
  );
}

/** A room's lights folded into one card; tap it for every light in a pop-up. */
function LightsGroup({ room, lights }: { room: string; lights: DeviceView[] }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const real = lights.filter(d => d.state === 'on').length;
  const [want, setWant] = useState<boolean | null>(null);
  useEffect(() => { setWant(null); }, [real]);
  const on = want === null ? real : want ? lights.length : 0;
  const flip = async (v: boolean) => {
    setWant(v); setBusy(true);
    const results = await Promise.allSettled(lights.filter(d => (d.state === 'on') !== v).map(d => api.action(d.id, 'toggle', v)));
    setBusy(false);
    const failed = results.filter(r => r.status === 'rejected');
    if (failed.length) { setWant(null); say(errorText((failed[0] as PromiseRejectedResult).reason)); }
  };
  const sub = on === 0 ? t('All off') : on === lights.length ? t('All on') : `${on} ${t('of')} ${lights.length} ${t('on')}`;
  return (
    <>
      <article class={`card dev lights-group${on ? ' lit' : ''}`}>
        <div class="dev-head">
          <button type="button" class="dev-open" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${t('Lights')}: ${t('More controls')}`}>
            <span class="dev-icon"><Icon name="bulb" /></span>
            <span class="dev-name"><b>{t('Lights')} <span class="count">{lights.length}</span></b><small>{sub}</small></span>
          </button>
          <Toggle on={on > 0} label={t('All lights')} disabled={busy} onFlip={v => void flip(v)} />
        </div>
        <div class="lights-dots" aria-hidden="true">{lights.map(d => <i class={d.state === 'on' ? 'on' : ''} />)}</div>
      </article>
      <Sheet open={open} title={`${t('Lights')} · ${room}`} onClose={() => setOpen(false)}>
        <div class="list lights-pop">{lights.map(d => <DeviceCard key={d.id} d={d} />)}</div>
      </Sheet>
    </>
  );
}

export function Room({ v, id }: { v: ViewModel; id: string }) {
  const room = v.rooms.find(r => r.id === id);
  if (!room) return <main class="screen"><a class="back" href="#/rooms"><Icon name="back" size={18} />{t('Rooms')}</a><p class="empty">{t('Nothing to show yet.')}</p></main>;
  const sum = roomSummary(room.devices);
  const online = room.devices.filter(d => d.available), offline = room.devices.filter(d => !d.available);
  return (
    <main class="screen">
      <a class="back" href="#/rooms"><Icon name="back" size={18} />{t('Rooms')}</a>
      <div class="room-head">
        <div><h1 class="hi">{room.name}</h1><p class="sub">{sum.text}</p></div>
        <LightsOff devices={room.devices} />
      </div>
      {(room.climate || (room.lighting && room.lighting.length > 0)) && (
        <div class="room-meta">
          {room.climate && <ClimateLine c={room.climate} />}
          {room.lighting && room.lighting.length > 0 && <LightingSettings room={room.id} items={room.lighting} />}
        </div>
      )}
      {GROUPS.map(([label, types]) => {
        const ds = online.filter(d => types.includes(d.type));
        if (!ds.length) return null;
        const lights = ds.filter(d => d.type === 'light');
        const fold = lights.length >= 2;
        return (
          <section key={label}>
            {online.length > 3 && <h2 class="section-h">{t(label)}</h2>}
            <div class="list">
              {fold && <LightsGroup room={room.name} lights={lights} />}
              {ds.filter(d => !fold || d.type !== 'light').map(d => <DeviceCard key={d.id} d={d} />)}
            </div>
          </section>
        );
      })}
      {online.length === 0 && <p class="empty">{t('Everything in this room is offline right now.')}</p>}
      {offline.length > 0 && (
        <details class="offline">
          <summary><Icon name="wifi" size={16} />{t('Offline')} ({offline.length})<Icon name="down" size={16} /></summary>
          <ul>{offline.map(d => <li><span>{d.name}</span><small>{t('Home Assistant can’t reach it')}</small></li>)}</ul>
        </details>
      )}
    </main>
  );
}

