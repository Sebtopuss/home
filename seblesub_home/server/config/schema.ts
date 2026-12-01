export type DeviceType = 'light' | 'switch' | 'fan' | 'climate' | 'tv' | 'media' | 'vacuum' | 'scene' | 'script' | 'sensor' | 'binary_sensor' | 'oven' | 'dishwasher' | 'printer' | 'alarm' | 'pc' | 'console';
export type Audience = 'guest' | 'owner';
export interface Limits { minTemp?: number; maxTemp?: number; maxVolume?: number }
/** heatFrom: another room whose heating (and room sensors, when this room has none) this room shares. */
export interface Room { id: string; name: string; icon: string; heatFrom?: string }
export interface Device { id: string; entity: string; type: DeviceType; name: string; room: string; audience: Audience; limits?: Limits }
export interface QuickAction { id: string; entity: string; name: string; icon: string; audience: Audience }
export interface Config {
  version: number;
  rooms: Room[];
  devices: Device[];
  quickActions: QuickAction[];
  welcome: { en: string; nl: string };
  pup: { enabled: boolean; guestChat: boolean };
}

export class ConfigError extends Error {}

/** Which HA domains each device type may point at. Anything else (locks, alarms, cameras…) can never be added. */
export const DOMAINS: Record<DeviceType, string[]> = {
  light: ['light'],
  switch: ['switch', 'input_boolean'],
  fan: ['fan', 'switch'],
  climate: ['climate'],
  tv: ['media_player'],
  media: ['media_player'],
  vacuum: ['vacuum'],
  scene: ['scene'],
  script: ['script'],
  sensor: ['sensor', 'weather'],
  binary_sensor: ['binary_sensor'],
  oven: ['sensor'],
  dishwasher: ['sensor'],
  printer: ['sensor'],
  alarm: ['automation'],
  pc: ['media_player'],
  console: ['media_player'],
};
export const DEVICE_TYPES = Object.keys(DOMAINS) as DeviceType[];
const QUICK_DOMAINS = ['scene', 'script', 'input_boolean'];
const ID = /^[a-z0-9-]{1,40}$/;
const ENTITY = /^([a-z_]+)\.[a-z0-9_]{1,200}$/;

export function defaultLimits(type: DeviceType): Limits | undefined {
  if (type === 'climate') return { minTemp: 18, maxTemp: 22 };
  if (type === 'tv' || type === 'media' || type === 'pc') return { maxVolume: 60 };
  if (type === 'oven') return { minTemp: 50, maxTemp: 250 };
  return undefined;
}

export function emptyConfig(): Config {
  return { version: 0, rooms: [], devices: [], quickActions: [], welcome: { en: 'Make yourself at home.', nl: 'Voel je thuis.' }, pup: { enabled: true, guestChat: true } };
}

const fail = (message: string): never => { throw new ConfigError(message); };
const obj = (v: unknown, what: string) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : fail(`${what} must be an object`));
const onlyKeys = (o: Record<string, unknown>, keys: string[], what: string) => {
  const extra = Object.keys(o).filter(k => !keys.includes(k));
  if (extra.length) fail(`${what} has unknown setting "${extra[0]}"`);
};
const id = (v: unknown, what: string) => (typeof v === 'string' && ID.test(v) ? v : fail(`${what} id must be lowercase letters, digits or dashes`));
const name = (v: unknown, what: string) => (typeof v === 'string' && v.trim() && v.length <= 40 ? v.trim() : fail(`${what} name must be 1–40 characters`));
const text = (v: unknown, what: string, max: number) => (typeof v === 'string' && v.length <= max ? v : fail(`${what} must be text up to ${max} characters`));
const audience = (v: unknown, what: string): Audience => (v === 'guest' || v === 'owner' ? v : fail(`${what} must be for guests or owner only`));
const domainOf = (entity: unknown, what: string) => {
  const m = typeof entity === 'string' ? ENTITY.exec(entity) : null;
  return m ? m[1] : fail(`${what} has an invalid Home Assistant entity`);
};

function limits(type: DeviceType, raw: unknown, what: string): Limits | undefined {
  if (raw === undefined) return defaultLimits(type);
  const l = obj(raw, `${what} limits`);
  onlyKeys(l, ['minTemp', 'maxTemp', 'maxVolume'], `${what} limits`);
  const out: Limits = {};
  if (type === 'climate') {
    const min = l.minTemp ?? 18, max = l.maxTemp ?? 22;
    if (typeof min !== 'number' || typeof max !== 'number' || min < 5 || max > 30 || min > max) fail(`${what} temperature limits must be between 5 and 30 °C, lowest first`);
    out.minTemp = min as number; out.maxTemp = max as number;
  }
  if (type === 'oven') {
    const min = l.minTemp ?? 50, max = l.maxTemp ?? 250;
    if (typeof min !== 'number' || typeof max !== 'number' || min < 30 || max > 275 || min > max) fail(`${what} oven limits must be between 30 and 275 °C, lowest first`);
    out.minTemp = min as number; out.maxTemp = max as number;
  }
  if (type === 'tv' || type === 'media' || type === 'pc') {
    const v = l.maxVolume ?? 60;
    if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 100) fail(`${what} volume cap must be 0–100 %`);
    out.maxVolume = v as number;
  }
  return Object.keys(out).length ? out : undefined;
}

export function validateConfig(raw: unknown): Config {
  const c = obj(raw, 'Settings');
  onlyKeys(c, ['version', 'rooms', 'devices', 'quickActions', 'welcome', 'pup'], 'Settings');
  const version = Number.isInteger(c.version) && (c.version as number) >= 0 ? c.version as number : fail('Settings version is invalid');
  // Rooms have their own ids; devices and quick actions share one namespace because /api/action looks up both.
  const roomSeen = new Set<string>(), controlSeen = new Set<string>();
  const uniqueIn = (seen: Set<string>) => (v: string, what: string) => { if (seen.has(v)) fail(`${what} id "${v}" is used twice`); seen.add(v); return v; };
  const uniqueRoom = uniqueIn(roomSeen), unique = uniqueIn(controlSeen);

  const rooms = (Array.isArray(c.rooms) ? c.rooms : fail('rooms must be a list')).map((r, i): Room => {
    const o = obj(r, `Room ${i + 1}`); onlyKeys(o, ['id', 'name', 'icon', 'heatFrom'], `Room ${i + 1}`);
    const room: Room = { id: uniqueRoom(id(o.id, 'Room'), 'Room'), name: name(o.name, 'Room'), icon: text(o.icon ?? 'home', 'Room icon', 30) };
    if (o.heatFrom !== undefined && o.heatFrom !== '') room.heatFrom = id(o.heatFrom, 'Shared heating room');
    return room;
  });
  const roomIds = new Set(rooms.map(r => r.id));
  for (const r of rooms) if (r.heatFrom && (r.heatFrom === r.id || !roomIds.has(r.heatFrom))) fail(`${r.name} shares heating with a room that does not exist`);

  const devices = (Array.isArray(c.devices) ? c.devices : fail('devices must be a list')).map((d, i): Device => {
    const o = obj(d, `Device ${i + 1}`);
    onlyKeys(o, ['id', 'entity', 'type', 'name', 'room', 'audience', 'limits'], `Device ${i + 1}`);
    const label = typeof o.name === 'string' ? `"${o.name}"` : `Device ${i + 1}`;
    const type = DEVICE_TYPES.includes(o.type as DeviceType) ? o.type as DeviceType : fail(`${label} has an unknown type`);
    if (!DOMAINS[type].includes(domainOf(o.entity, label))) fail(`${label} entity does not fit type ${type}`);
    if (!roomIds.has(o.room as string)) fail(`${label} is in a room that does not exist`);
    const device: Device = { id: unique(id(o.id, label), 'Device'), entity: o.entity as string, type, name: name(o.name, label), room: o.room as string, audience: audience(o.audience, label) };
    const l = limits(type, o.limits, label);
    if (l) device.limits = l;
    return device;
  });

  const quickActions = (Array.isArray(c.quickActions) ? c.quickActions : fail('quickActions must be a list')).map((q, i): QuickAction => {
    const o = obj(q, `Quick action ${i + 1}`); onlyKeys(o, ['id', 'entity', 'name', 'icon', 'audience'], `Quick action ${i + 1}`);
    if (!QUICK_DOMAINS.includes(domainOf(o.entity, 'Quick action'))) fail('Quick actions can only run scenes or scripts, or flip a helper switch');
    return { id: unique(id(o.id, 'Quick action'), 'Quick action'), entity: o.entity as string, name: name(o.name, 'Quick action'), icon: text(o.icon ?? 'star', 'Quick action icon', 30), audience: audience(o.audience, 'Quick action') };
  });

  const w = obj(c.welcome ?? emptyConfig().welcome, 'welcome'); onlyKeys(w, ['en', 'nl'], 'welcome');
  const p = obj(c.pup ?? emptyConfig().pup, 'pup'); onlyKeys(p, ['enabled', 'guestChat'], 'pup');
  return {
    version, rooms, devices, quickActions,
    welcome: { en: text(w.en ?? '', 'Welcome text', 300), nl: text(w.nl ?? '', 'Welcome text', 300) },
    pup: { enabled: p.enabled !== false, guestChat: p.guestChat !== false },
  };
}
