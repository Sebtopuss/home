import { useState } from 'preact/hooks';
import type { ViewModel } from '../types.ts';
import { api } from '../api.ts';
import { say, errorText } from '../store.ts';
import { Icon } from '../icons.tsx';
import { t } from '../i18n.ts';
import { roomSummary } from '../summary.ts';
import { DeviceCard } from '../components/DeviceCard.tsx';
import { ClimateLine } from './Home.tsx';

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

export function Room({ v, id }: { v: ViewModel; id: string }) {
  const room = v.rooms.find(r => r.id === id);
  if (!room) return <main class="screen"><a class="back" href="#/rooms"><Icon name="back" size={18} />{t('Rooms')}</a><p class="empty">{t('Nothing to show yet.')}</p></main>;
  const sum = roomSummary(room.devices);
  return (
    <main class="screen">
      <a class="back" href="#/rooms"><Icon name="back" size={18} />{t('Rooms')}</a>
      <div class="room-head">
        <div><h1 class="hi">{room.name}</h1><p class="sub">{sum.text}</p>{room.climate && <ClimateLine c={room.climate} />}</div>
        <LightsOff devices={room.devices} />
      </div>
      {GROUPS.map(([label, types]) => {
        const ds = room.devices.filter(d => types.includes(d.type));
        if (!ds.length) return null;
        return (
          <section key={label}>
            {room.devices.length > 3 && <h2 class="section-h">{t(label)}</h2>}
            <div class="list">{ds.map(d => <DeviceCard key={d.id} d={d} />)}</div>
          </section>
        );
      })}
    </main>
  );
}

export function Music({ v }: { v: ViewModel }) {
  const players = v.rooms.flatMap(r => r.devices.filter(d => d.type === 'media' || d.type === 'tv').map(d => ({ d, room: r.name })));
  return (
    <main class="screen">
      <h1 class="hi">{t('Music')}</h1>
      {players.length === 0 && <p class="empty">{t('No music players here yet.')}</p>}
      <div class="list">
        {players.map(({ d, room }) => <div><h2 class="section-h">{room}</h2><DeviceCard key={d.id} d={d} /></div>)}
      </div>
    </main>
  );
}
