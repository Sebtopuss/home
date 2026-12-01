/**
 * Things found automatically from Home Assistant's registry, so nothing extra has to be configured:
 * - a TV's companion device (same network MAC, e.g. an MQTT bridge) and its wake-on-LAN button;
 * - a PC's HASS.Agent buttons and sensors (same name);
 * - each room's temperature and humidity sensors (same HA area).
 */
import type { EntityInfo, EntityState } from '../ha/client.ts';
import type { Room } from '../config/schema.ts';
import { ActionError, type AttrValue, type ServiceCall } from './adapters.ts';

type Get = (id: string) => EntityState | undefined;
const ok = (s?: EntityState) => !!s && s.state !== 'unavailable' && s.state !== 'unknown' && s.state !== '';
const num = (v: unknown) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

// ── TV ──────────────────────────────────────────────────────────────────────────────────────────
export interface TvLink { wake: string | null; parts: Record<string, string> }
const TV_ROLES: [string, RegExp, string][] = [
  ['power', /^binary_sensor\..*_power$/, 'Power'],
  ['app', /^sensor\..*active_app$/, 'App'],
  ['play', /^sensor\..*play_state$/, 'Player'],
  ['picture', /^sensor\..*picture_mode$/, 'Picture mode'],
  ['range', /^sensor\..*dynamic_range$/, 'Dynamic range'],
  ['signal', /^sensor\..*video_signal$/, 'Video signal'],
  ['audio', /^sensor\..*audio_output$/, 'Sound output'],
  ['allm', /^binary_sensor\..*_allm$/, 'Game mode (ALLM)'],
  ['vrr', /^binary_sensor\..*_vrr$/, 'VRR'],
  ['wifi', /^sensor\..*wifi_signal$/, 'Wi-Fi signal'],
  ['soc', /^sensor\..*soc_temperature$/, 'Chip temperature'],
  ['cpu', /^sensor\..*cpu_load$/, 'Processor'],
  ['panel', /^sensor\..*oled_panel_hours$/, 'Panel hours'],
  ['refresh', /^sensor\..*oled_hours_until_refresher$/, 'Until pixel refresh'],
  ['remote', /^sensor\..*remote_battery$/, 'Remote battery'],
];
export const TV_INFO_ORDER = TV_ROLES.filter(([r]) => !['power', 'app', 'play'].includes(r));

const macId = (mac: string) => mac.toLowerCase().replace(/[^0-9a-f]/g, '_');

export function resolveTvLink(entity: string, rows: EntityInfo[]): TvLink | null {
  const me = rows.find(r => r.entity_id === entity);
  const macs = me?.macs ?? [];
  if (!macs.length) return null;
  const wake = rows.find(r => macs.some(m => r.entity_id === `button.wake_on_lan_${macId(m)}`))?.entity_id ?? null;
  const parts: Record<string, string> = {};
  for (const r of rows) {
    if (!r.device_id || r.device_id === me?.device_id || !r.macs?.some(m => macs.includes(m))) continue;
    const role = TV_ROLES.find(([, re]) => re.test(r.entity_id))?.[0];
    if (role && !parts[role]) parts[role] = r.entity_id;
  }
  return wake || Object.keys(parts).length ? { wake, parts } : null;
}

function show(s: EntityState | undefined): string | null {
  if (!ok(s)) return null;
  if (s!.entity_id.startsWith('binary_sensor.')) return s!.state === 'on' ? 'On' : 'Off';
  const unit = typeof s!.attributes.unit_of_measurement === 'string' ? s!.attributes.unit_of_measurement : '';
  const n = num(s!.state);
  const v = n !== null ? String(Math.round(n * 10) / 10) : s!.state.replace(/_/g, ' ');
  return `${v}${unit ? (unit === '%' || unit === '°C' ? unit : ' ' + unit) : ''}`.slice(0, 60);
}

export function tvLinkAttrs(link: TvLink, get: Get): Record<string, AttrValue> {
  const labels: string[] = [], values: string[] = [];
  for (const [role, , label] of TV_INFO_ORDER) {
    const v = show(get(link.parts[role] ?? ''));
    if (v !== null) { labels.push(label); values.push(v); }
  }
  const power = get(link.parts.power ?? '');
  return {
    canWake: !!link.wake,
    linkedPower: ok(power) ? power!.state : null,
    linkedApp: show(get(link.parts.app ?? '')),
    infoLabels: labels, infoValues: values,
  };
}

// ── PC (HASS.Agent) ─────────────────────────────────────────────────────────────────────────────
export interface PcParts { buttons: { id: string; label: string; kind: 'app' | 'media' | 'power' | 'other'; key: string }[]; perf: string | null; discord: string | null }
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const POWER = ['sleep', 'shutdown', 'restart', 'hibernate', 'lock', 'logoff'];
const MEDIA: Record<string, string> = { volume_up: 'volume_up', volume_down: 'volume_down', mute: 'mute', play_pause: 'play_pause', next_track: 'next', previous_track: 'previous' };

export function resolvePc(entity: string, rows: EntityInfo[]): PcParts {
  const me = rows.find(r => r.entity_id === entity);
  const token = slug(me?.name ?? entity.split('.')[1]);
  const mine = rows.filter(r => r.entity_id !== entity && r.entity_id.split('.')[1].includes(token));
  const buttons: PcParts['buttons'] = [];
  for (const r of mine.filter(x => x.domain === 'button')) {
    const obj = r.entity_id.split('.')[1];
    const cut = Math.max(obj.lastIndexOf('pc_') + 3, obj.lastIndexOf('satellite_') + 10, obj.indexOf(token) + token.length + 1);
    const tail = obj.slice(cut);
    const power = POWER.find(p => tail === p || tail.endsWith('_' + p));
    if (power) { if (!buttons.some(b => b.key === power)) buttons.push({ id: r.entity_id, label: power, kind: 'power', key: power }); continue; }
    if (/sleep|shutdown/.test(tail)) continue; // odd variants such as "sleepsda"
    const media = Object.keys(MEDIA).find(k => tail.endsWith(k));
    if (media) { buttons.push({ id: r.entity_id, label: media, kind: 'media', key: MEDIA[media] }); continue; }
    const open = /open_(.+)$/.exec(tail);
    const words = (open ? open[1] : tail).replace(/_/g, ' ');
    // App names in Title Case ("League of Legends"), other actions as a sentence ("Show on second monitor").
    const label = open ? words.replace(/\b\w/g, c => c.toUpperCase()).replace(/\bOf\b/g, 'of') : words.charAt(0).toUpperCase() + words.slice(1);
    buttons.push({ id: r.entity_id, label, kind: open ? 'app' : 'other', key: r.entity_id });
  }
  return {
    buttons,
    perf: mine.find(r => /performance$/.test(r.entity_id))?.entity_id ?? null,
    discord: mine.find(r => /discord_voice_state$/.test(r.entity_id))?.entity_id ?? null,
  };
}

export function pcAttrs(p: PcParts, get: Get): Record<string, AttrValue> {
  let gpu: number | null = null, vram: number | null = null, ai: boolean | null = null;
  const perf = get(p.perf ?? '');
  if (ok(perf)) { try { const j = JSON.parse(perf!.state); gpu = num(j.gpu); vram = num(j.vram); ai = typeof j.ollama === 'boolean' ? j.ollama : null; } catch { /* not JSON */ } }
  const pick = (k: PcParts['buttons'][number]['kind']) => p.buttons.filter(b => b.kind === k);
  const discord = get(p.discord ?? '');
  return {
    gpu, vram, aiLoaded: ai,
    voice: ok(discord) ? discord!.state : null,
    apps: pick('app').map(b => b.key), appLabels: pick('app').map(b => b.label),
    other: pick('other').map(b => b.key), otherLabels: pick('other').map(b => b.label),
    media: pick('media').map(b => b.key), power: pick('power').map(b => b.key),
  };
}

export function planPc(p: PcParts, action: string, value: unknown, owner: boolean): ServiceCall {
  const press = (id: string): ServiceCall => ({ domain: 'button', service: 'press', data: { entity_id: id } });
  if (action === 'media') { const b = p.buttons.find(x => x.kind === 'media' && x.key === value); if (b) return press(b.id); }
  if (action === 'open') { const b = p.buttons.find(x => (x.kind === 'app' || x.kind === 'other') && x.key === value); if (b) return press(b.id); }
  if (action === 'power') {
    if (!owner) throw new ActionError(403, 'Only the owner can do that.');
    const v = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
    if (v.confirmed !== true || Object.keys(v).some(k => k !== 'confirmed' && k !== 'key')) throw new ActionError(400, 'Confirm first.');
    const b = p.buttons.find(x => x.kind === 'power' && x.key === v.key);
    if (b) return press(b.id);
  }
  throw new ActionError(400, 'That control is not allowed.');
}

// ── Room climate ───────────────────────────────────────────────────────────────────────────────
export interface RoomClimate { temp: string | null; humidity: string | null }
const NOT_ROOM = /(cpu|soc|gpu|battery|nozzle|_bed_|chamber|oven|cavity|printer|cfs_|max_|target|setpoint|dew|feels|apparent|water|freezer|fridge|refrigerator|chip|internal|processor|camputor|lg_c1|webos|phone|watch|weather|forecast|dishwasher|vacuum|roborock|heat_index|outside_temp_feel)/;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Common names for the same place: config room → HA area. */
const SAME: Record<string, string[]> = { 'master bedroom': ['bedroom'], outside: ['backyard', 'garden', 'outside'], washroom: ['bathroom', 'toilet'], bathroom: ['washroom', 'toilet'], study: ['study room', 'study', 'office'], 'guest bedroom': ['guest bedroom', 'guest room'] };

export function roomArea(room: Room): string[] {
  const names = [norm(room.name), norm(room.id)];
  return [...new Set([...names, ...names.flatMap(n => SAME[n] ?? [])])];
}

export function resolveRoomClimate(room: Room, rows: EntityInfo[]): RoomClimate {
  const areas = roomArea(room);
  const inRoom = rows.filter(r => r.domain === 'sensor' && r.area && areas.includes(norm(r.area)) && !NOT_ROOM.test(r.entity_id));
  const best = (cls: string) => inRoom.filter(r => r.device_class === cls)
    .sort((a, b) => Number(/temp_sensor|climate|thermostat|tstat|air|presence|room/.test(b.entity_id)) - Number(/temp_sensor|climate|thermostat|tstat|air|presence|room/.test(a.entity_id)) || a.entity_id.localeCompare(b.entity_id))[0]?.entity_id ?? null;
  return { temp: best('temperature'), humidity: best('humidity') };
}

export function climateView(c: RoomClimate | undefined, get: Get): { temp: number | null; humidity: number | null } {
  const v = (id: string | null) => { const s = id ? get(id) : undefined; const n = ok(s) ? num(s!.state) : null; return n === null ? null : Math.round(n * 10) / 10; };
  return { temp: v(c?.temp ?? null), humidity: c?.humidity ? (v(c.humidity) === null ? null : Math.round(v(c.humidity)!)) : null };
}

// ── Game console (Xbox) ────────────────────────────────────────────────────────────────────────
/**
 * The Xbox integration puts the console (media_player + remote + storage sensors) on one device,
 * and the signed-in account (online, in game, now playing, gamerscore…) on another. The account is
 * still known when the console itself is unreachable, so it fills in the popup then.
 */
export interface ConsoleParts { remote: string | null; free: string | null; total: string | null; account: Record<string, string>; gamer: string | null }
export const CONSOLE_BUTTONS = ['A', 'B', 'X', 'Y', 'Up', 'Down', 'Left', 'Right', 'Nexus', 'View', 'Menu'];
const ACCOUNT_ROLES: [string, string][] = [
  ['online', 'binary_sensor.%'], ['inGame', 'binary_sensor.%_in_game'], ['playing', 'sensor.%_now_playing'], ['status', 'sensor.%_status'],
  ['gamerscore', 'sensor.%_gamerscore'], ['party', 'sensor.%_in_party'], ['lastOnline', 'sensor.%_last_online'],
];

export function resolveConsole(entity: string, rows: EntityInfo[]): ConsoleParts {
  const me = rows.find(r => r.entity_id === entity);
  const sameDevice = (r: EntityInfo) => !!me?.device_id && r.device_id === me.device_id && r.entity_id !== entity;
  const platform = me?.platform ?? null;
  const ids = new Set(rows.map(r => r.entity_id));
  const account: Record<string, string> = {};
  let gamer: string | null = null;
  // An account is the `<gamertag>` binary sensor that has a sibling `<gamertag>_in_game`.
  const inGame = rows.find(r => r.domain === 'binary_sensor' && r.entity_id.endsWith('_in_game') && (!platform || r.platform === platform) && ids.has(r.entity_id.slice(0, -'_in_game'.length)));
  if (inGame) {
    const prefix = inGame.entity_id.slice('binary_sensor.'.length, -'_in_game'.length);
    for (const [role, pattern] of ACCOUNT_ROLES) { const id = pattern.replace('%', prefix); if (ids.has(id)) account[role] = id; }
    gamer = rows.find(r => r.entity_id === `binary_sensor.${prefix}`)?.name ?? null;
  }
  return {
    remote: rows.find(r => r.domain === 'remote' && sameDevice(r))?.entity_id ?? null,
    free: rows.find(r => sameDevice(r) && /free_space/.test(r.entity_id))?.entity_id ?? null,
    total: rows.find(r => sameDevice(r) && /total_space/.test(r.entity_id))?.entity_id ?? null,
    account, gamer,
  };
}

const ago = (iso: string, now: number) => {
  const ms = now - Date.parse(iso);
  if (!Number.isFinite(ms) || ms < 0) return null;
  const m = Math.round(ms / 60_000), h = Math.round(ms / 3_600_000), d = Math.round(ms / 86_400_000);
  return m < 60 ? `${m} min ago` : h < 48 ? `${h} h ago` : `${d} days ago`;
};

export function consoleAttrs(p: ConsoleParts, get: Get, now = Date.now()): Record<string, AttrValue> {
  const a = (role: string) => get(p.account[role] ?? '');
  const st = (role: string) => { const x = a(role); return ok(x) ? x!.state : null; };
  const gb = (id: string | null) => { const x = get(id ?? ''); const v = ok(x) ? num(x!.state) : null; if (v === null) return null; const u = String(x!.attributes.unit_of_measurement ?? 'GB'); return Math.round((u === 'MB' ? v / 1024 : u === 'TB' ? v * 1024 : v) * 10) / 10; };
  const last = st('lastOnline');
  const labels: string[] = [], values: string[] = [];
  const add = (l: string, v: string | null) => { if (v) { labels.push(l); values.push(v); } };
  const free = gb(p.free), total = gb(p.total);
  add('Storage free', free !== null ? `${free} GB${total !== null ? ` of ${total} GB` : ''}` : null);
  add('Gamerscore', st('gamerscore'));
  add('In a party', st('party') === null ? null : Number(st('party')) > 0 ? `Yes (${st('party')})` : 'No');
  add('Last online', st('online') === 'on' ? null : last ? ago(last, now) : null);
  return {
    canRemote: !!p.remote && ok(get(p.remote)),
    gamer: p.gamer, gamerOnline: st('online') === null ? null : st('online') === 'on',
    inGame: st('inGame') === null ? null : st('inGame') === 'on',
    game: st('playing'), presence: st('status'),
    lastSeen: last ? ago(last, now) : null,
    infoLabels: labels, infoValues: values,
  };
}

export function planConsole(p: ConsoleParts, action: string, value: unknown): ServiceCall {
  if (action === 'button') {
    if (typeof value !== 'string' || !CONSOLE_BUTTONS.includes(value)) throw new ActionError(400, 'That control is not allowed.');
    if (!p.remote) throw new ActionError(409, 'The controller is not available right now.');
    return { domain: 'remote', service: 'send_command', data: { entity_id: p.remote, command: value } };
  }
  throw new ActionError(400, 'That control is not allowed.');
}

// ── Android TV (androidtv_remote) ──────────────────────────────────────────────────────────────
/**
 * Android / Google TVs have no webOS buttons and no source list. Their remote entity takes key
 * names, and opens apps by package name. Apps can't be listed, so a set of common ones is offered.
 */
export const ANDROID_KEYS: Record<string, string> = {
  UP: 'DPAD_UP', DOWN: 'DPAD_DOWN', LEFT: 'DPAD_LEFT', RIGHT: 'DPAD_RIGHT', ENTER: 'DPAD_CENTER', BACK: 'BACK', HOME: 'HOME',
  MENU: 'MENU', INFO: 'INFO', EXIT: 'BACK', CHANNELUP: 'CHANNEL_UP', CHANNELDOWN: 'CHANNEL_DOWN',
};
export const ANDROID_APPS: [string, string][] = [
  ['YouTube', 'com.google.android.youtube.tv'], ['Netflix', 'com.netflix.ninja'], ['Prime Video', 'com.amazon.amazonvideo.livingroom'],
  ['Disney+', 'com.disney.disneyplus'], ['Stremio', 'com.stremio.one'], ['Plex', 'com.plexapp.android'], ['Spotify', 'com.spotify.tv.android'],
  ['Pup', 'ai.pup.ambient'],
];
export const ANDROID_INPUTS: [string, string][] = [['HDMI 1', 'TV_INPUT_HDMI_1'], ['HDMI 2', 'TV_INPUT_HDMI_2'], ['HDMI 3', 'TV_INPUT_HDMI_3'], ['Inputs menu', 'TV_INPUT']];

export function resolveAndroidRemote(entity: string, rows: EntityInfo[]): string | null {
  const me = rows.find(r => r.entity_id === entity);
  if (me?.platform !== 'androidtv_remote' || !me.device_id) return null;
  return rows.find(r => r.domain === 'remote' && r.device_id === me.device_id)?.entity_id ?? null;
}

/** A package name like "com.netflix.ninja" becomes "Netflix"; unknown ones read as their last word. */
export function androidAppName(id: string | null): string | null {
  if (!id) return null;
  const known = ANDROID_APPS.find(([, pkg]) => pkg === id);
  if (known) return known[0];
  if (!/^[a-z0-9_]+(\.[a-z0-9_]+)+$/i.test(id)) return id;
  const last = id.split('.').filter(p => !/^(com|tv|android|app|ai|google|livingroom|ninja|one)$/i.test(p)).pop() ?? id;
  return last.charAt(0).toUpperCase() + last.slice(1);
}

export function planAndroid(remote: string, action: string, value: unknown): { domain: string; service: string; data: Record<string, unknown> } {
  if (action === 'button' && typeof value === 'string' && ANDROID_KEYS[value]) return { domain: 'remote', service: 'send_command', data: { entity_id: remote, command: ANDROID_KEYS[value] } };
  if (action === 'source' && typeof value === 'string') {
    const app = ANDROID_APPS.find(([label]) => label === value);
    if (app) return { domain: 'remote', service: 'turn_on', data: { entity_id: remote, activity: app[1] } };
    const input = ANDROID_INPUTS.find(([label]) => label === value);
    if (input) return { domain: 'remote', service: 'send_command', data: { entity_id: remote, command: input[1] } };
  }
  throw new ActionError(400, 'That app or input is not available on this TV.');
}
