/**
 * The lighting "settings" of a room, for the owner: Adaptive Lighting switches that cover the room
 * and the automations that control its lights (found with HA's own "related" search). Each can be
 * switched on or off from the room screen.
 */
import type { EntityInfo, EntityState } from '../ha/client.ts';
import type { Room } from '../config/schema.ts';
import { roomArea } from './links.ts';

type Get = (id: string) => EntityState | undefined;
export interface LightingItem { entity: string; kind: 'adaptive' | 'automation' }

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Adaptive Lighting zones that are usually named after a floor rather than a room. */
const FLOOR: Record<string, string[]> = { 'living room': ['downstairs'], kitchen: ['downstairs'], 'dining room': ['downstairs'], downstairs: ['downstairs'], hallway: ['downstairs', 'hallway'], '2nd floor hallway': ['upstairs hallway'], 'upstairs hallway': ['upstairs hallway'] };

export function adaptiveFor(room: Room, rows: EntityInfo[]): string[] {
  const names = [...roomArea(room), ...(FLOOR[norm(room.name)] ?? []), ...(FLOOR[norm(room.id)] ?? [])];
  return rows
    .filter(r => r.domain === 'switch' && r.entity_id.startsWith('switch.adaptive_lighting_'))
    .filter(r => {
      const zone = norm(r.entity_id.slice('switch.adaptive_lighting_'.length).replace(/_/g, ' ')).replace(/\b(adapt brightness|adapt color|sleep mode)\b/g, '').replace(/\s+/g, ' ').trim();
      return names.some(n => zone === n) || (!!r.area && names.includes(norm(r.area)));
    })
    .map(r => r.entity_id)
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
const rank = (id: string) => (/adapt_brightness/.test(id) ? 1 : /adapt_color/.test(id) ? 2 : /sleep_mode/.test(id) ? 3 : 0);

export function lightingItems(adaptive: string[], automations: string[]): LightingItem[] {
  return [...adaptive.map(entity => ({ entity, kind: 'adaptive' as const })), ...[...new Set(automations)].sort().map(entity => ({ entity, kind: 'automation' as const }))];
}

export function lightingLabel(item: LightingItem, get: Get): string {
  const name = String(get(item.entity)?.attributes.friendly_name ?? item.entity.split('.')[1].replace(/_/g, ' ')).trim();
  if (item.kind === 'automation') return name.slice(0, 80);
  const tail = /adapt_brightness/.test(item.entity) ? 'Adapt brightness' : /adapt_color/.test(item.entity) ? 'Adapt colour' : /sleep_mode/.test(item.entity) ? 'Sleep mode' : null;
  const zone = name.replace(/^.*Adaptive Lighting:\s*/i, '').replace(/\s*(Adapt Brightness|Adapt Color|Sleep Mode)$/i, '');
  return tail ? `${tail} (${zone})` : `Adaptive lighting (${zone})`;
}

export function lightingView(items: LightingItem[], get: Get) {
  return items.filter(i => get(i.entity) && get(i.entity)!.state !== 'unavailable')
    .map(i => ({ entity: i.entity, kind: i.kind, name: lightingLabel(i, get), on: get(i.entity)!.state === 'on' }));
}
