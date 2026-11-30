import type { Audience, Config } from '../config/schema.ts';
import type { EntityState } from '../ha/client.ts';
import { toView, type DeviceView } from './adapters.ts';

export interface PupState { line: string | null; mood: string | null; expression: string | null; guestChatReady: boolean }
export interface ViewModel {
  role: Audience;
  connected: boolean;
  rooms: { id: string; name: string; icon: string; devices: DeviceView[] }[];
  quickActions: { id: string; name: string; icon: string }[];
  welcome: { en: string; nl: string };
  pup: { enabled: boolean; guestChat: boolean } & PupState;
}

const NO_PUP: PupState = { line: null, mood: null, expression: null, guestChatReady: false };

export function buildView(config: Config, get: (id: string) => EntityState | undefined, role: Audience, connected: boolean, pup: PupState = NO_PUP): ViewModel {
  const visible = (audience: Audience) => role === 'owner' || audience === 'guest';
  const rooms = config.rooms
    .map(r => ({ id: r.id, name: r.name, icon: r.icon, devices: config.devices.filter(d => d.room === r.id && visible(d.audience)).map(d => toView(d, get(d.entity))) }))
    .filter(r => r.devices.length > 0);
  return {
    role,
    connected,
    rooms,
    quickActions: config.quickActions.filter(q => visible(q.audience)).map(q => ({ id: q.id, name: q.name, icon: q.icon })),
    welcome: config.welcome,
    pup: { ...config.pup, ...pup },
  };
}
