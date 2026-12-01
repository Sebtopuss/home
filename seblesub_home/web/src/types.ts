// The phone sees exactly what the server sends; types come straight from the server so they never drift.
export type { ViewModel } from '../../server/devices/view.ts';
export type { MusicPlayer, MusicItem } from '../../server/devices/music.ts';
export type { DeviceView, AttrValue } from '../../server/devices/adapters.ts';
export type { Config, Device, Room, QuickAction, DeviceType, Audience, Limits } from '../../server/config/schema.ts';

export interface Session { csrf: string; role: 'guest' | 'owner' }
export interface ChatMessage { from: 'you' | 'pup'; text: string; at: number }
export interface EntityRow { entity_id: string; name: string; domain: string; area: string | null; type: string }
export interface Backup { version: number; savedAt: string }
