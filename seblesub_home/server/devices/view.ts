import type { MusicPlayer } from './music.ts';
import type { Audience, Config } from '../config/schema.ts';
import type { EntityState } from '../ha/client.ts';
import { toView, type DeviceView } from './adapters.ts';
import type { Device } from '../config/schema.ts';

export interface PupState { line: string | null; mood: string | null; expression: string | null; avatar?: string | null; guestChatReady: boolean }
import type { HomeExtras } from './extras.ts';
export interface ViewModel {
  role: Audience;
  connected: boolean;
  rooms: { id: string; name: string; icon: string; devices: DeviceView[]; climate?: { temp: number | null; humidity: number | null }; lighting?: { entity: string; kind: 'adaptive' | 'automation'; name: string; on: boolean }[] }[];
  quickActions: { id: string; name: string; icon: string; on?: boolean }[];
  welcome: { en: string; nl: string };
  pup: { enabled: boolean; guestChat: boolean } & PupState;
  home?: HomeExtras;
  music?: { players: MusicPlayer[] };
}

const NO_PUP: PupState = { line: null, mood: null, expression: null, avatar: null, guestChatReady: false };

export function buildView(config: Config, get: (id: string) => EntityState | undefined, role: Audience, connected: boolean, pup: PupState = NO_PUP,
  extra: (d: Device, v: DeviceView) => DeviceView | undefined = () => undefined,
  climate: (roomId: string) => { temp: number | null; humidity: number | null } | undefined = () => undefined): ViewModel {
  const visible = (audience: Audience) => role === 'owner' || audience === 'guest';
  const rooms = config.rooms
    .map(r => ({ id: r.id, name: r.name, icon: r.icon, devices: config.devices.filter(d => (d.room === r.id || (d.type === 'climate' && !!r.heatFrom && d.room === r.heatFrom)) && visible(d.audience)).map(d => { const v = toView(d, get(d.entity)); return extra(d, v) ?? v; }), climate: climate(r.id) }))
    .filter(r => r.devices.length > 0);
  return {
    role,
    connected,
    rooms,
    quickActions: config.quickActions.filter((q, i, all) => visible(q.audience) && all.findIndex(x => x.entity === q.entity && visible(x.audience)) === i).map(q => ({ id: q.id, name: q.name, icon: q.icon, ...(q.entity.startsWith('input_boolean.') ? { on: get(q.entity)?.state === 'on' } : {}) })),
    welcome: config.welcome,
    pup: { ...config.pup, ...pup },
  };
}
