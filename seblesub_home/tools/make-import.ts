/**
 * One-off: turn the old Seblesub Home 0.16 sources into a day-one import.json.
 * Usage: node --experimental-strip-types tools/make-import.ts <legacy-dir> <out.json>
 * Reads entity ids from the legacy files themselves, so this repo never contains them.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { validateConfig, type Config, type Device, type Room } from '../server/config/schema.ts';

const read = (dir: string, file: string) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');
const constant = (src: string, name: string) => new RegExp(`const ${name}\\s*=\\s*'([a-z_]+\\.[a-z0-9_]+)'`).exec(src)?.[1];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
const OWNER_ROOMS = ['Master bedroom', 'Washroom', 'Attic', 'Whole home'];
const ICONS: Record<string, string> = { 'Living room': 'sofa', Kitchen: 'cooking', 'Dining room': 'table', Hallway: 'door', 'Guest bedroom': 'bed', Outside: 'tree', 'Master bedroom': 'moon', Downstairs: 'speaker', Washroom: 'drop', Attic: 'stairs', 'Whole home': 'home' };

export function makeImport(dir: string): Config {
  const rooms: Room[] = [];
  const devices: Device[] = [];
  const ids = new Set<string>();
  const room = (name: string) => {
    const id = slug(name);
    if (!rooms.some(r => r.id === id)) rooms.push({ id, name, icon: ICONS[name] ?? 'home' });
    return id;
  };
  const add = (d: Omit<Device, 'id' | 'room'> & { room: string; id?: string }) => {
    if (devices.some(x => x.entity === d.entity)) return;
    let id = slug(d.id ?? d.name); while (ids.has(id)) id = `${id}-2`.slice(-40);
    ids.add(id);
    devices.push({ ...d, id, room: room(d.room) });
  };

  room('Living room');
  for (const l of JSON.parse(read(dir, 'lights.json') || '[]') as { id: string; entity: string; name: string; room: string }[]) {
    add({ id: l.id, entity: l.entity, type: 'light', name: l.name, room: l.room, audience: 'guest' });
  }
  const extras = read(dir, 'extras.mjs'), appliances = read(dir, 'appliances.mjs'), priv = read(dir, 'private.mjs');
  const thermostat = constant(extras, 'THERMOSTAT');
  if (thermostat) add({ entity: thermostat, type: 'climate', name: 'Heating', room: 'Living room', audience: 'guest', limits: { minTemp: 18, maxTemp: 22 } });
  const fan = constant(extras, 'FAN');
  if (fan) add({ entity: fan, type: 'fan', name: 'Fan', room: 'Living room', audience: 'guest' });
  const tv = constant(appliances, 'TV');
  if (tv) add({ entity: tv, type: 'tv', name: 'LG TV', room: 'Living room', audience: 'guest', limits: { maxVolume: 60 } });
  const vacuum = constant(extras, 'VACUUM');
  if (vacuum) add({ entity: vacuum, type: 'vacuum', name: 'Robot vacuum', room: 'Living room', audience: 'guest' });
  const weather = constant(extras, 'WEATHER');
  if (weather) add({ entity: weather, type: 'sensor', name: 'Weather', room: 'Outside', audience: 'guest' });

  for (const m of read(dir, 'rooms.mjs').matchAll(/\['([^']+)',\s*'(sensor\.[a-z0-9_]+)',\s*(true|false)\]/g)) {
    add({ entity: m[2], type: 'sensor', name: 'Temperature', room: m[1], audience: m[3] === 'true' ? 'owner' : 'guest', id: `${slug(m[1])}-temp` });
  }
  for (const m of read(dir, 'music-players.mjs').matchAll(/\{id:'([a-z0-9-]+)',entity:'(media_player\.[a-z0-9_]+)',name:'([^']+)',room:'([^']+)'/g)) {
    add({ id: `${m[1]}-speaker`, entity: m[2], type: 'media', name: m[3], room: m[4], audience: OWNER_ROOMS.includes(m[4]) ? 'owner' : 'guest', limits: { maxVolume: 60 } });
  }
  for (const m of priv.matchAll(/\{id:'([a-z0-9-]+)',entity:'(light\.[a-z0-9_]+)',name:'([^']+)'\}/g)) {
    add({ id: m[1], entity: m[2], type: 'light', name: m[3], room: 'Master bedroom', audience: 'owner' });
  }
  const bedTv = constant(priv, 'TV');
  if (bedTv) add({ entity: bedTv, type: 'tv', name: 'Bedroom TV', room: 'Master bedroom', audience: 'owner', limits: { maxVolume: 50 } });

  const movie = constant(extras, 'MOVIE');
  return validateConfig({
    version: 1,
    rooms: rooms.filter(r => devices.some(d => d.room === r.id)),
    devices,
    quickActions: movie ? [{ id: 'movie', entity: movie, name: 'Movie time', icon: 'film', audience: 'guest' }] : [],
    welcome: { en: 'Make yourself at home. Everything here works on the home Wi-Fi.', nl: 'Voel je thuis. Alles hier werkt op de wifi thuis.' },
    pup: { enabled: true, guestChat: true },
  });
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const [dir, out] = process.argv.slice(2);
  if (!dir || !out) { console.error('Usage: make-import.ts <legacy-dir> <out.json>'); process.exit(1); }
  const config = makeImport(dir);
  writeFileSync(out, JSON.stringify(config, null, 2));
  console.log(`Wrote ${config.devices.length} devices in ${config.rooms.length} rooms to ${out}`);
}
