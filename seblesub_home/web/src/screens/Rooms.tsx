import type { ViewModel } from '../types.ts';
import { Icon } from '../icons.tsx';
import { t } from '../i18n.ts';
import { roomSummary } from '../summary.ts';
import { DeviceCard } from '../components/DeviceCard.tsx';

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
              <Icon name="chevron" size={18} />
            </a>
          );
        })}
      </div>
    </main>
  );
}

export function Room({ v, id }: { v: ViewModel; id: string }) {
  const room = v.rooms.find(r => r.id === id);
  if (!room) return <main class="screen"><a class="back" href="#/rooms"><Icon name="back" size={18} />{t('Rooms')}</a><p class="empty">{t('Nothing to show yet.')}</p></main>;
  const sum = roomSummary(room.devices);
  return (
    <main class="screen">
      <a class="back" href="#/rooms"><Icon name="back" size={18} />{t('Rooms')}</a>
      <h1 class="hi">{room.name}</h1>
      <p class="sub">{sum.text}</p>
      <div class="list">{room.devices.map(d => <DeviceCard key={d.id} d={d} />)}</div>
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
