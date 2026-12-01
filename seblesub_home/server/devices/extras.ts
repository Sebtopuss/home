/**
 * House-wide things found in Home Assistant's registry, shown on the Home screen without any setup:
 * the doorbell (a ring shows a camera snapshot for a few minutes), bin collection (Afvalwijzer),
 * a fridge door left open, Pup's "rain in the coming hour" and the shared shopping list.
 */
import type { EntityInfo, EntityState } from '../ha/client.ts';

type Get = (id: string) => EntityState | undefined;
const ok = (s?: EntityState) => !!s && !['unavailable', 'unknown', ''].includes(s.state);

export interface Extras {
  doorbell: { event: string; camera: string | null } | null;
  binsToday: string | null; binsTomorrow: string | null;
  fridge: string[];
  rain: string | null;
  shopping: string | null;
  cameras: string[];
}

/** How long a ring stays on the Home screen. */
export const RING_MS = 3 * 60_000;

export function resolveExtras(rows: EntityInfo[]): Extras {
  const find = (re: RegExp) => rows.find(r => re.test(r.entity_id))?.entity_id ?? null;
  const event = rows.find(r => r.domain === 'event' && /doorbell.*(chime|ring|press)|(chime|ring)$/.test(r.entity_id) && r.entity_id.includes('door'));
  let camera: string | null = null;
  if (event) {
    camera = rows.find(r => r.domain === 'camera' && event.device_id && r.device_id === event.device_id)?.entity_id
      ?? rows.find(r => r.domain === 'camera' && /doorbell/.test(r.entity_id))?.entity_id ?? null;
  }
  return {
    doorbell: event ? { event: event.entity_id, camera } : null,
    binsToday: find(/^sensor\.afvalwijzer.*_today$/), binsTomorrow: find(/^sensor\.afvalwijzer.*_tomorrow$/),
    fridge: rows.filter(r => r.domain === 'binary_sensor' && /(refrigerator|fridge|freezer).*door.*(alarm|open)|door.*(refrigerator|fridge|freezer)/.test(r.entity_id)).map(r => r.entity_id),
    rain: find(/^input_select\..*rain_forecast$/),
    shopping: rows.some(r => r.entity_id === 'todo.shopping_list') ? 'todo.shopping_list' : null,
    // Every camera in the house, except the printer's own and mail "delivery" image feeds.
    cameras: rows.filter(r => r.domain === 'camera' && !/printer|mail_|delivery/.test(r.entity_id)).map(r => r.entity_id),
  };
}

export function extrasEntities(x: Extras | null): string[] {
  if (!x) return [];
  return [x.doorbell?.event, x.doorbell?.camera, x.binsToday, x.binsTomorrow, ...x.fridge, x.rain, x.shopping, ...x.cameras].filter((e): e is string => !!e);
}

const BIN_NAMES: Record<string, string> = { restafval: 'Residual waste', gft: 'Organic waste', papier: 'Paper', pmd: 'Plastic', plastic: 'Plastic', kerstbomen: 'Christmas trees', textiel: 'Textiles', glas: 'Glass' };
export function binsText(state: string | undefined): string | null {
  if (!state || ['geen', 'none', 'unknown', 'unavailable', ''].includes(state.toLowerCase())) return null;
  return state.split(/\s*[,&]\s*|\s+en\s+/).filter(Boolean).map(x => BIN_NAMES[x.toLowerCase()] ?? x.charAt(0).toUpperCase() + x.slice(1)).join(' + ');
}

export interface Notice { kind: 'bins' | 'fridge' | 'rain'; text: string; when?: string }
export interface HomeExtras { notices: Notice[]; doorbell: { at: string; camera: boolean } | null; shopping: number | null; cameras?: { id: string; name: string }[] }

export function homeExtras(x: Extras | null, get: Get, now = Date.now()): HomeExtras {
  if (!x) return { notices: [], doorbell: null, shopping: null };
  const notices: Notice[] = [];
  const today = binsText(get(x.binsToday ?? '')?.state), tomorrow = binsText(get(x.binsTomorrow ?? '')?.state);
  if (today) notices.push({ kind: 'bins', text: today, when: 'today' });
  else if (tomorrow) notices.push({ kind: 'bins', text: tomorrow, when: 'tomorrow' });
  if (x.fridge.some(id => get(id)?.state === 'on')) notices.push({ kind: 'fridge', text: 'The fridge door is open' });
  if (get(x.rain ?? '')?.state === 'rain') notices.push({ kind: 'rain', text: 'Rain expected within the hour' });
  let doorbell: HomeExtras['doorbell'] = null;
  const ring = get(x.doorbell?.event ?? '');
  if (ok(ring)) {
    const at = Date.parse(ring!.state);
    if (Number.isFinite(at) && now - at >= -60_000 && now - at < RING_MS) doorbell = { at: ring!.state, camera: !!x.doorbell?.camera };
  }
  const list = get(x.shopping ?? '');
  return { notices, doorbell, shopping: ok(list) && Number.isFinite(Number(list!.state)) ? Number(list!.state) : null };
}

/** For the owner: the house's cameras that are online, with their names. */
export function cameraList(x: Extras | null, get: Get) {
  return (x?.cameras ?? []).filter(id => ok(get(id))).map(id => ({ id, name: String(get(id)!.attributes.friendly_name ?? id).replace(/\s*PROFILE_\d+$/i, '').slice(0, 60) }));
}

export function ringActive(x: Extras | null, get: Get, now = Date.now()) {
  return homeExtras(x, get, now).doorbell !== null;
}

export interface ListItem { uid: string; summary: string; done: boolean }
export function parseItems(response: unknown, entity: string): ListItem[] {
  const r = response as Record<string, { items?: { uid?: unknown; summary?: unknown; status?: unknown }[] }> | null;
  const items = r?.[entity]?.items ?? [];
  return items
    .filter(i => typeof i.uid === 'string' && typeof i.summary === 'string')
    .map(i => ({ uid: String(i.uid).slice(0, 100), summary: String(i.summary).slice(0, 200), done: i.status === 'completed' }))
    .slice(0, 200);
}
