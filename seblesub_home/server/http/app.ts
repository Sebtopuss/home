import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { Options } from '../options.ts';
import type { ConfigStore } from '../config/store.ts';
import { VersionConflict } from '../config/store.ts';
import { ConfigError, DOMAINS, DEVICE_TYPES, type Audience, type Config, type DeviceType } from '../config/schema.ts';
import type { Sessions } from '../auth/sessions.ts';
import type { HaClient, EntityState, EntityInfo } from '../ha/client.ts';
import { PupUnavailable, type PupClient, type PupThreads } from '../pup/client.ts';
import { planAction, ActionError } from '../devices/adapters.ts';
import { resolveOven, ovenView, planOven, type OvenParts } from '../devices/oven.ts';
import { resolveSiblings, resolveVacuum, dishwasherView, printerView, planPrinter, vacuumView, planVacuum, DISHWASHER_ROLES, PRINTER_ROLES, isAppliance, type Parts } from '../devices/appliances.ts';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { Alarms, wakeCalls } from '../devices/alarm.ts';
import { adaptiveFor, lightingItems, lightingView, type LightingItem } from '../devices/lighting.ts';
import { resolveExtras, extrasEntities, homeExtras, ringActive, cameraList, parseItems, type Extras } from '../devices/extras.ts';
import { resolveAndroidRemote, androidAppName, planAndroid, ANDROID_APPS, ANDROID_INPUTS, resolveTvLink, tvLinkAttrs, resolvePc, resolveConsole, consoleAttrs, planConsole, type ConsoleParts, pcAttrs, planPc, resolveRoomClimate, climateView, type TvLink, type PcParts, type RoomClimate } from '../devices/links.ts';
import type { DeviceView, AttrValue } from '../devices/adapters.ts';
import { buildView, type PupState } from '../devices/view.ts';
import { areasOf, canCleanArea } from '../devices/areas.ts';
import { resolveMusic, musicPlayers, searchResults, libraryItems, isMusicUri, MUSIC_TYPES, type MusicParts } from '../devices/music.ts';
import { checkRequest, clientIp, RateLimiter } from './guards.ts';
import { serveStatic, SECURITY_HEADERS } from './static.ts';

export interface AppDeps {
  options: Options;
  store: ConfigStore;
  ha: HaClient;
  sessions: Sessions;
  pup: PupClient;
  threads: PupThreads;
  publicDir: string;
  allowLoopback?: boolean;
  pupEntity?: string;
  /** Pup's live picture: a sensor whose entity_picture is a /local/… file in HA's www folder. */
  avatarEntity?: string;
  wwwDir?: string;
  fetchExternal?: (url: string, signal: AbortSignal) => Promise<Response>;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** decodeURIComponent that turns a garbled address into a 400 instead of a crash-shaped 502. */
function decodePart(part: string): string {
  try { return decodeURIComponent(part); } catch { throw new HttpError(400, 'Invalid address.'); }
}

const COOKIE = 'sh_sid';
const SUGGESTED: Record<string, DeviceType> = { light: 'light', switch: 'switch', input_boolean: 'switch', fan: 'fan', climate: 'climate', media_player: 'media', vacuum: 'vacuum', scene: 'scene', script: 'script', sensor: 'sensor', weather: 'sensor', binary_sensor: 'binary_sensor', automation: 'alarm' };
const IMAGE_TYPES: Record<string, string> = { '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml' };
const MAX_IMAGE = 4 * 1024 * 1024;
const suggestType = (domain: string, entity: string): DeviceType | undefined => {
  if (domain === 'sensor' && /operation_state$/.test(entity)) { if (/oven/.test(entity)) return 'oven'; if (/dishwasher/.test(entity)) return 'dishwasher'; }
  if (domain === 'sensor' && /print_status$/.test(entity)) return 'printer';
  return SUGGESTED[domain];
};
const PICKABLE = new Set(DEVICE_TYPES.flatMap(t => DOMAINS[t]));

export function createApp(deps: AppDeps): Server {
  const { options, store, ha, sessions, pup, threads, publicDir } = deps;
  const pupEntity = deps.pupEntity ?? 'sensor.pup_ai_app_thought';
  const apiLimiter = new RateLimiter(180, 60_000);
  const pupLimiter = new RateLimiter(20, 10 * 60_000);
  const listLimiter = new RateLimiter(30, 10 * 60_000);
  const musicLimiter = new RateLimiter(120, 10 * 60_000);
  const clients = new Set<{ res: ServerResponse; sid: string; last: string }>();
  let entityCache: { at: number; rows: EntityInfo[] } | null = null;

  const avatarEntity = deps.avatarEntity ?? 'sensor.pup_ai_avatar';
  const wwwDir = normalize(deps.wwwDir ?? '/homeassistant/www');
  const fetchExternal = deps.fetchExternal ?? ((url: string, signal: AbortSignal) => fetch(url, { signal, redirect: 'error' }));

  // Ovens, dishwashers and printers: the sibling entities (door, program, camera…) are looked up from HA's registry.
  let ovens = new Map<string, OvenParts>();
  let appliances = new Map<string, Parts>();
  let tvLinks = new Map<string, TvLink>();
  let pcs = new Map<string, PcParts>();
  let consoles = new Map<string, ConsoleParts>();
  let androidTvs = new Map<string, string>();
  let climates = new Map<string, RoomClimate>();
  let climateLog = '';
  let extras: Extras | null = null;
  let lighting = new Map<string, LightingItem[]>();
  let haAreas: { id: string; name: string }[] = [];
  let music: MusicParts | null = null;
  /** Artwork URLs Music Assistant gave us; only these are proxied. */
  const musicImages = new Set<string>();
  const rememberImages = (items: { image: string | null }[]) => {
    for (const i of items) if (i.image) { musicImages.delete(i.image); musicImages.add(i.image); }
    while (musicImages.size > 3000) musicImages.delete(musicImages.values().next().value!);
  };
  const refreshOvens = async () => {
    const config = store.get();
    const list = config.devices.filter(d => isAppliance(d) || d.type === 'vacuum');
    if (!ha.connected) return;
    try {
      const rows = await ha.listEntities();
      const nextAndroid = new Map<string, string>(), nextTv = new Map<string, TvLink>(), nextPc = new Map<string, PcParts>(), nextConsole = new Map<string, ConsoleParts>(), nextClimate = new Map<string, RoomClimate>();
      for (const d of config.devices) {
        if (d.type === 'tv') { const l = resolveTvLink(d.entity, rows); if (l) nextTv.set(d.id, l); const r = resolveAndroidRemote(d.entity, rows); if (r) nextAndroid.set(d.id, r); }
        if (d.type === 'pc') nextPc.set(d.id, resolvePc(d.entity, rows));
        if (d.type === 'console') nextConsole.set(d.id, resolveConsole(d.entity, rows));
      }
      for (const r of config.rooms) { const c = resolveRoomClimate(r, rows); if (c.temp || c.humidity) nextClimate.set(r.id, c); }
      // A room that shares its heating borrows the other room's sensors for whatever it can't measure itself.
      for (const r of config.rooms) {
        const from = r.heatFrom ? nextClimate.get(r.heatFrom) : undefined;
        if (!from) continue;
        const own = nextClimate.get(r.id);
        nextClimate.set(r.id, { temp: own?.temp ?? from.temp, humidity: own?.humidity ?? from.humidity });
      }
      const nextLighting = new Map<string, LightingItem[]>();
      for (const r of config.rooms) {
        const automations: string[] = [];
        for (const d of config.devices.filter(x => x.room === r.id && x.type === 'light')) {
          try { automations.push(...((await ha.related(d.entity)).automation ?? [])); } catch { /* older HA: no related search */ }
        }
        const items = lightingItems(adaptiveFor(r, rows), automations);
        if (items.length) nextLighting.set(r.id, items);
      }
      lighting = nextLighting;
      haAreas = areasOf(rows, config.rooms.map(r => r.name));
      music = resolveMusic(rows);
      tvLinks = nextTv; androidTvs = nextAndroid; pcs = nextPc; consoles = nextConsole; extras = resolveExtras(rows); climates = nextClimate;
      const log = config.rooms.map(r => `${r.id}: ${climates.get(r.id)?.temp ?? '–'} / ${climates.get(r.id)?.humidity ?? '–'}`).join('; ');
      if (log !== climateLog) { climateLog = log; console.log(`Room climate sensors: ${log}`); }
      const nextOvens = new Map<string, OvenParts>();
      const next = new Map<string, Parts>();
      for (const d of list) {
        if (d.type === 'oven') { const r = resolveOven(d.entity, rows); if (r) nextOvens.set(d.id, r); continue; }
        const r = d.type === 'vacuum' ? resolveVacuum(d.entity, rows) : resolveSiblings(d.entity, rows, d.type === 'printer' ? PRINTER_ROLES : DISHWASHER_ROLES);
        if (r) next.set(d.id, r);
      }
      ovens = nextOvens; appliances = next;
      watchAll(store.get());
      schedulePush();
    } catch { /* retried on the next change or reconnect */ }
  };

  // Wake-up alarms: kept in /data, checked every 15 seconds.
  const alarms = new Alarms(join(store.dir, 'alarms.json'));
  const roomLights = (d: Config['devices'][number]) => store.get().devices.filter(x => x.room === d.room && x.type === 'light').map(x => x.entity);
  const fireAlarms = async () => {
    if (!ha.connected) return;
    for (const due of alarms.due()) {
      const d = store.get().devices.find(x => x.id === due.id && x.type === 'alarm');
      if (!d) { alarms.done(due.id); continue; }
      try {
        for (const c of wakeCalls(d.entity, due.automationWasOn, roomLights(d), due.late)) await ha.callService(c.domain, c.service, c.data);
        alarms.done(due.id);
        schedulePush();
      } catch { /* HA hiccup: try again on the next tick */ }
    }
  };
  const alarmTimer = setInterval(() => { void fireAlarms(); if (extras?.doorbell) schedulePush(); }, 15_000);
  alarmTimer.unref();

  const watchAll = (c: Config) => ha.watch([
    ...c.devices.map(d => d.entity), ...c.quickActions.map(q => q.entity), pupEntity, avatarEntity,
    ...[...ovens.values()].flatMap(o => [...Object.values(o.parts) as string[], ...(o.dash ? [...Object.values(o.dash).filter((x): x is string => typeof x === 'string'), ...o.dash.recipes] : [])]),
    ...[...appliances.values()].flatMap(o => Object.values(o.parts)),
    ...[...tvLinks.values()].flatMap(l => Object.values(l.parts)),
    ...[...pcs.values()].flatMap(p => [p.perf, p.discord].filter((x): x is string => !!x)),
    ...[...consoles.values()].flatMap(p => [p.remote, p.free, p.total, ...Object.values(p.account)].filter((x): x is string => !!x)),
    ...[...climates.values()].flatMap(c => [c.temp, c.humidity].filter((x): x is string => !!x)),
    ...extrasEntities(extras),
    ...[...lighting.values()].flatMap(items => items.map(i => i.entity)),
    ...(music?.players.map(p => p.entity) ?? []),
  ]);
  watchAll(store.get());

  const pupState = (): PupState => {
    const s = ha.get(pupEntity);
    const ok = s && s.state !== 'unknown' && s.state !== 'unavailable';
    const str = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 300) : null);
    const av = ha.get(avatarEntity);
    const pic = typeof av?.attributes.entity_picture === 'string' ? av.attributes.entity_picture : '';
    const avatar = pic.startsWith('/local/') ? pic.split('/').slice(-2).join('/').replace(/[^a-z0-9._/-]/gi, '').slice(0, 80) : null;
    return {
      line: ok ? s.state.slice(0, 300) : str(av?.attributes.thought),
      mood: (ok ? str(s.attributes.mood) : null) ?? str(av?.attributes.mood),
      expression: (ok ? str(s.attributes.expression) : null) ?? (av && av.state !== 'unavailable' ? str(av.state) : null),
      avatar, guestChatReady: pup.guestChatReady,
    };
  };
  const roleOf = (sid: string): Audience => (sessions.isOwner(sid) ? 'owner' : 'guest');
  const extraFor = (d: Config['devices'][number], v: DeviceView): DeviceView | undefined => {
    const get = (id: string) => ha.get(id);
    if (d.type === 'tv' && androidTvs.has(d.id)) {
      if (!v.available) return undefined;
      const app = androidAppName(typeof ha.get(d.entity)?.attributes.app_id === 'string' ? ha.get(d.entity)!.attributes.app_id as string : null);
      return { ...v, attrs: { ...v.attrs, app, source: app, sources: [...ANDROID_APPS.map(a => a[0]), ...ANDROID_INPUTS.map(i => i[0])], android: true } };
    }
    if (d.type === 'tv') {
      const l = tvLinks.get(d.id);
      if (!l) return undefined;
      const la = tvLinkAttrs(l, get);
      if (v.available) return { ...v, attrs: { ...v.attrs, ...la } };
      // The TV's own integration drops out when it is off; the companion device still knows.
      if (l.wake || la.linkedPower) return { ...v, available: true, state: la.linkedPower === 'on' ? 'on' : 'off', attrs: la };
      return undefined;
    }
    if (d.type === 'pc') {
      const p = pcs.get(d.id);
      if (!p) return undefined;
      return v.available ? { ...v, attrs: { ...v.attrs, ...pcAttrs(p, get) } } : { ...v, available: true, state: 'off', attrs: pcAttrs(p, get) };
    }
    if (d.type === 'console') {
      const p = consoles.get(d.id);
      if (!p) return undefined;
      const ca = consoleAttrs(p, get);
      // When HA cannot reach the console, the Xbox account still says whether you're online and what you play.
      if (v.available) return { ...v, attrs: { ...v.attrs, ...ca } };
      return ca.gamer ? { ...v, available: true, state: 'unreachable', attrs: ca } : undefined;
    }
    if (d.type === 'vacuum' && v.available) {
      const p = appliances.get(d.id);
      const more = p ? vacuumView(p, id => ha.get(id)) : {};
      const attrs: Record<string, AttrValue> = { ...v.attrs, ...more };
      // The vacuum entity's own battery attribute is gone in newer HA; the battery sensor fills it in.
      attrs.battery = (typeof v.attrs.battery === 'number' ? v.attrs.battery : null) ?? (typeof more.battery === 'number' ? more.battery : null);
      if (canCleanArea(ha.get(d.entity)) && haAreas.length) { attrs.areaIds = haAreas.map(a => a.id); attrs.areaNames = haAreas.map(a => a.name); }
      return { ...v, attrs };
    }
    const attrs = v.available ? extraAttrs(d) : undefined;
    return attrs ? { ...v, attrs } : undefined;
  };
  const extraAttrs = (d: Config['devices'][number]) => {
    const get = (id: string) => ha.get(id);
    if (d.type === 'alarm') return alarms.view(d.id, roomLights(d).length);
    if (d.type === 'oven') { const o = ovens.get(d.id); return o ? ovenView(d, o, get) : undefined; }
    const p = appliances.get(d.id);
    if (!p) return undefined;
    if (d.type === 'dishwasher') return dishwasherView(p, get);
    if (d.type === 'printer') return printerView(p, get);
    return undefined;
  };
  /** Room sensors first; a thermostat or weather entity in the room fills any gap. */
  const roomClimate = (roomId: string) => {
    const c = climateView(climates.get(roomId), id => ha.get(id));
    for (const d of store.get().devices.filter(x => x.room === roomId && (x.type === 'climate' || x.entity.startsWith('weather.')))) {
      const a = ha.get(d.entity)?.attributes ?? {};
      const t = Number(d.type === 'climate' ? a.current_temperature : a.temperature), h = Number(d.type === 'climate' ? a.current_humidity : a.humidity);
      if (c.temp === null && a[d.type === 'climate' ? 'current_temperature' : 'temperature'] != null && Number.isFinite(t)) c.temp = Math.round(t * 10) / 10;
      if (c.humidity === null && a[d.type === 'climate' ? 'current_humidity' : 'humidity'] != null && Number.isFinite(h)) c.humidity = Math.round(h);
    }
    return c.temp === null && c.humidity === null ? undefined : c;
  };
  const viewFor = (role: Audience) => {
    const get = (id: string) => ha.get(id);
    const v = buildView(store.get(), get, role, ha.connected, pupState(), extraFor, roomClimate);
    if (role === 'owner') v.rooms = v.rooms.map(r => (lighting.has(r.id) ? { ...r, lighting: lightingView(lighting.get(r.id)!, get) } : r));
    const roomNames = store.get().rooms.map(r => r.name.toLowerCase());
    const rank = (area: string | null) => { const i = area ? roomNames.indexOf(area.toLowerCase()) : -1; return i < 0 ? roomNames.length : i; };
    return {
      ...v, home: { ...homeExtras(extras, get), ...(role === 'owner' ? { cameras: cameraList(extras, get) } : {}) },
      ...(music ? { music: { players: musicPlayers(music, get, rank) } } : {}),
    };
  };

  let pushTimer: NodeJS.Timeout | null = null;
  const pushAll = () => {
    pushTimer = null;
    const cache = new Map<Audience, string>();
    for (const c of clients) {
      const role = roleOf(c.sid);
      if (!cache.has(role)) cache.set(role, JSON.stringify(viewFor(role)));
      const data = cache.get(role)!;
      if (data === c.last) continue;
      c.last = data;
      c.res.write(`event: view\ndata: ${data}\n\n`);
    }
  };
  const schedulePush = () => { if (!pushTimer) pushTimer = setTimeout(pushAll, 100); };
  ha.addEventListener('state', schedulePush);
  ha.addEventListener('connection', () => { schedulePush(); void refreshOvens(); });
  const linkTimer = setInterval(() => void refreshOvens(), 10 * 60_000);
  linkTimer.unref();
  store.onChange(c => { watchAll(c); schedulePush(); void refreshOvens(); alarms.prune(new Set(c.devices.filter(d => d.type === 'alarm').map(d => d.id))); });
  void refreshOvens();
  // A named event rather than an SSE comment, so phones can tell a live stream from a frozen one.
  const keepAlive = setInterval(() => { for (const c of clients) c.res.write('event: ping\ndata: 1\n\n'); pushAll(); void pup.probe(); }, 25_000);
  keepAlive.unref();
  void pup.probe();

  const json = (res: ServerResponse, status: number, body: unknown) => {
    res.writeHead(status, { ...SECURITY_HEADERS, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const cookieOf = (req: IncomingMessage) => req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);

  async function readJson(req: IncomingMessage, max: number): Promise<Record<string, unknown>> {
    if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) throw new HttpError(415, 'JSON required.');
    let size = 0; const chunks: Buffer[] = [];
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > max) throw new HttpError(413, 'Request too large.');
      chunks.push(chunk as Buffer);
    }
    try {
      const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error();
      return v;
    } catch { throw new HttpError(400, 'Invalid request.'); }
  }
  const only = (body: Record<string, unknown>, keys: string[]) => {
    if (Object.keys(body).some(k => !keys.includes(k))) throw new HttpError(400, 'That control is not allowed.');
  };

  const image = (res: ServerResponse, type: string, data: Buffer, maxAge: number) => {
    res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': type, 'cache-control': `private, max-age=${maxAge}`, 'content-length': data.length, 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" });
    res.end(data);
  };

  async function serveAvatar(res: ServerResponse) {
    const pic = ha.get(avatarEntity)?.attributes.entity_picture;
    if (typeof pic !== 'string' || !pic.startsWith('/local/')) throw new HttpError(404, 'Pup has no picture right now.');
    let rel: string;
    try { rel = decodeURIComponent(pic.slice(7).split('?')[0]); } catch { throw new HttpError(404, 'Pup has no picture right now.'); }
    const file = normalize(join(wwwDir, rel));
    const type = IMAGE_TYPES[extname(file).toLowerCase()];
    if (!file.startsWith(wwwDir + sep) || !type) throw new HttpError(404, 'Pup has no picture right now.');
    let data: Buffer;
    try { data = await readFile(file); } catch { throw new HttpError(404, 'Pup has no picture right now.'); }
    if (data.length > MAX_IMAGE) throw new HttpError(404, 'Pup has no picture right now.');
    image(res, type, data, 3600);
  }

  async function serveRemoteImage(res: ServerResponse, u: string) {
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const r = u.startsWith('https://') ? await fetchExternal(u, ac.signal) : null;
      const type = r?.headers.get('content-type')?.split(';')[0].trim() ?? '';
      if (!r || !r.ok || !/^image\/(png|jpeg|webp|gif)$/.test(type)) throw new Error();
      const data = Buffer.from(await r.arrayBuffer());
      if (data.length > MAX_IMAGE) throw new Error();
      image(res, type, data, 86_400);
    } catch { throw new HttpError(404, 'No artwork.'); }
    finally { clearTimeout(timer); }
  }

  async function serveArt(res: ServerResponse, deviceId: string, role: Audience) {
    const d = store.get().devices.find(x => x.id === deviceId);
    const player = !d && music?.players.some(p => p.entity === deviceId) ? deviceId : null;
    if (!player && (!d || (d.type !== 'tv' && d.type !== 'media') || (d.audience === 'owner' && role !== 'owner'))) throw new HttpError(404, 'No artwork.');
    const pic = ha.get(player ?? d!.entity)?.attributes.entity_picture;
    if (typeof pic !== 'string') throw new HttpError(404, 'No artwork.');
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const r = pic.startsWith('/api/') ? await ha.fetchPath(pic, ac.signal) : pic.startsWith('https://') ? await fetchExternal(pic, ac.signal) : null;
      const type = r?.headers.get('content-type')?.split(';')[0].trim() ?? '';
      if (!r || !r.ok || !/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(type)) throw new Error();
      const data = Buffer.from(await r.arrayBuffer());
      if (data.length > MAX_IMAGE) throw new Error();
      image(res, type, data, 300);
    } catch { throw new HttpError(404, 'No artwork.'); }
    finally { clearTimeout(timer); }
  }

  /** A still from a printer's camera, fetched by the server so HA's token never reaches the phone. */
  async function serveCamera(res: ServerResponse, deviceId: string, role: Audience) {
    let cam: string | undefined;
    if (deviceId === 'doorbell') {
      // Everyone in the house may see who is at the door right after a ring; otherwise only the owner.
      if (role === 'owner' || ringActive(extras, id => ha.get(id))) cam = extras?.doorbell?.camera ?? undefined;
    } else if (deviceId.startsWith('camera.')) {
      if (role === 'owner' && extras?.cameras.includes(deviceId)) cam = deviceId;
    } else {
      const d = store.get().devices.find(x => x.id === deviceId);
      if (d?.type === 'printer' && !(d.audience === 'owner' && role !== 'owner')) cam = appliances.get(d.id)?.parts.camera;
      if (d?.type === 'vacuum' && !(d.audience === 'owner' && role !== 'owner')) cam = appliances.get(d.id)?.parts.map;
    }
    if (!cam) throw new HttpError(404, 'No camera.');
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 8000);
    try {
      const r = await ha.fetchPath(`/api/${cam.startsWith('image.') ? 'image_proxy' : 'camera_proxy'}/${cam}`, ac.signal);
      const type = r.headers.get('content-type')?.split(';')[0].trim() ?? '';
      if (!r.ok || !/^image\/(png|jpeg|webp|gif|svg\+xml)$/.test(type)) throw new Error();
      const data = Buffer.from(await r.arrayBuffer());
      if (data.length > MAX_IMAGE) throw new Error();
      image(res, type, data, 0);
    } catch { throw new HttpError(404, 'No camera.'); }
    finally { clearTimeout(timer); }
  }

  async function handleApi(req: IncomingMessage, res: ServerResponse, url: URL) {
    const ip = clientIp(req);
    if (!apiLimiter.hit(ip)) throw new HttpError(429, 'Please wait a moment.');
    const path = url.pathname, method = req.method ?? 'GET';

    if (method === 'GET' && path === '/api/session') {
      const s = sessions.getOrCreate(cookieOf(req));
      if (s.created) res.setHeader('set-cookie', `${COOKIE}=${s.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200`);
      return json(res, 200, { csrf: s.csrf, role: roleOf(s.id) });
    }

    const sid = cookieOf(req);
    if (!sid || !sessions.exists(sid)) throw new HttpError(403, 'Refresh the page and try again.');

    if (method === 'GET' && path === '/api/events') {
      res.writeHead(200, { ...SECURITY_HEADERS, 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      const client = { res, sid, last: JSON.stringify(viewFor(roleOf(sid))) };
      res.write(`retry: 3000\nevent: view\ndata: ${client.last}\n\n`);
      clients.add(client);
      req.on('close', () => clients.delete(client));
      return;
    }
    if (method === 'GET' && path === '/api/pup/thread') return json(res, 200, { messages: threads.get(sessions.key(sid)) });
    if (method === 'GET' && path === '/api/pup/avatar') return serveAvatar(res);
    if (method === 'GET' && path.startsWith('/api/art/')) return serveArt(res, decodePart(path.slice(9)), roleOf(sid));
    if (method === 'GET' && path.startsWith('/api/camera/')) return serveCamera(res, decodePart(path.slice(12)), roleOf(sid));
    if (method === 'GET' && path === '/api/list') {
      const entity = extras?.shopping;
      if (!entity) throw new HttpError(404, 'No shopping list.');
      const items = parseItems(await ha.callServiceResponse('todo', 'get_items', { entity_id: entity, status: ['needs_action', 'completed'] }), entity);
      return json(res, 200, { items: [...items.filter(i => !i.done), ...items.filter(i => i.done).slice(-10)] });
    }
    if (method === 'GET' && path.startsWith('/api/music/')) {
      if (!music) throw new HttpError(404, 'Music Assistant is not set up.');
      if (path === '/api/music/img') {
        const u = url.searchParams.get('u') ?? '';
        if (!musicImages.has(u)) throw new HttpError(404, 'No artwork.');
        return serveRemoteImage(res, u);
      }
      if (!musicLimiter.hit(sessions.key(sid))) throw new HttpError(429, 'Easy there, DJ. Try again in a few minutes.');
      if (path === '/api/music/search') {
        const q = (url.searchParams.get('q') ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
        if (!q) throw new HttpError(400, 'Type something to search for.');
        const results = searchResults(await ha.callServiceResponse('music_assistant', 'search', { config_entry_id: music.entry, name: q, media_type: [...MUSIC_TYPES], search_options: { limit: 8 } }, 20_000));
        rememberImages(Object.values(results).flat());
        return json(res, 200, { results });
      }
      if (path === '/api/music/library') {
        const kind = url.searchParams.get('kind') ?? 'playlist';
        if (!(MUSIC_TYPES as readonly string[]).includes(kind)) throw new HttpError(400, 'Unknown kind of music.');
        const items = libraryItems(await ha.callServiceResponse('music_assistant', 'get_library', {
          config_entry_id: music.entry, media_type: kind, pagination: { limit: 40 },
          ...(url.searchParams.get('fav') === '1' ? { favorite: true } : {}),
          order_by: kind === 'radio' || kind === 'artist' ? 'sort_name' : 'last_played_desc',
        }, 20_000));
        rememberImages(items);
        return json(res, 200, { items });
      }
      throw new HttpError(404, 'Not found.');
    }
    if (method === 'GET' && path === '/api/view') {
      if (!sessions.isOwner(sid)) throw new HttpError(403, 'Unlock owner mode first.');
      return json(res, 200, viewFor(url.searchParams.get('as') === 'guest' ? 'guest' : 'owner'));
    }
    if (path.startsWith('/api/settings') && method === 'GET') {
      if (!sessions.isOwner(sid)) throw new HttpError(403, 'Unlock owner mode first.');
      if (path === '/api/settings') {
        const config = store.get();
        const missing = ha.connected ? config.devices.filter(d => !ha.get(d.entity)).map(d => d.id) : [];
        return json(res, 200, { config, missing });
      }
      if (path === '/api/settings/backups') return json(res, 200, { backups: store.backups() });
      if (path === '/api/settings/entities') {
        if (!entityCache || Date.now() - entityCache.at > 30_000) entityCache = { at: Date.now(), rows: await ha.listEntities() };
        const q = (url.searchParams.get('q') ?? '').toLowerCase().slice(0, 80);
        const entities = entityCache.rows
          .filter(e => PICKABLE.has(e.domain))
          .filter(e => !q || e.entity_id.includes(q) || e.name.toLowerCase().includes(q) || (e.area ?? '').toLowerCase().includes(q))
          .slice(0, 50)
          .map(({ device_id: _d, ...e }) => ({ ...e, type: suggestType(e.domain, e.entity_id) }));
        return json(res, 200, { entities });
      }
    }

    if (method !== 'POST' && method !== 'PUT') throw new HttpError(404, 'Not found.');
    const csrf = req.headers['x-csrf'];
    if (typeof csrf !== 'string' || !sessions.checkCsrf(sid, csrf)) throw new HttpError(403, 'Refresh the page and try again.');

    if (method === 'PUT' && path === '/api/settings') {
      if (!sessions.isOwner(sid)) throw new HttpError(403, 'Unlock owner mode first.');
      const body = await readJson(req, 64 * 1024);
      only(body, ['config']);
      const next = body.config as Config;
      const saved = store.save(next, typeof next?.version === 'number' ? next.version : -1);
      return json(res, 200, { config: saved });
    }

    const body = await readJson(req, path === '/api/settings/restore' ? 1024 : 2048);
    switch (path) {
      case '/api/owner/unlock': {
        only(body, ['password']);
        const result = sessions.unlock(sid, ip, typeof body.password === 'string' ? body.password : '');
        if (result === 'locked') throw new HttpError(429, 'Too many tries. Wait 15 minutes.');
        if (result === 'wrong') throw new HttpError(403, 'Wrong password.');
        schedulePush();
        return json(res, 200, { role: 'owner' });
      }
      case '/api/owner/lock':
        sessions.lock(sid); schedulePush();
        return json(res, 200, { role: 'guest' });
      case '/api/settings/restore': {
        if (!sessions.isOwner(sid)) throw new HttpError(403, 'Unlock owner mode first.');
        only(body, ['version']);
        return json(res, 200, { config: store.restore(Number(body.version)) });
      }
      case '/api/action': {
        only(body, ['device', 'action', 'value']);
        const role = roleOf(sid);
        const config = store.get();
        const device = config.devices.find(d => d.id === body.device);
        const quick = device ? undefined : config.quickActions.find(q => q.id === body.device);
        const target = device ?? quick;
        if (!target || typeof body.action !== 'string') throw new HttpError(400, 'That control is not allowed.');
        if (target.audience === 'owner' && role !== 'owner') throw new HttpError(403, 'This control is for the owner.');
        if (!ha.connected) throw new HttpError(503, 'Home Assistant is offline. Try again in a moment.');
        if (device?.type === 'oven') {
          const o = ovens.get(device.id);
          if (!o) { void refreshOvens(); throw new HttpError(409, 'Oven details are still loading. Try again in a moment.'); }
          const call = planOven(device, o, id => ha.get(id), body.action, body.value);
          await ha.callService(call.domain, call.service, call.data);
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'alarm') {
          const autoOn = ha.get(device.entity)?.state === 'on';
          const setValue = body.value as { at?: unknown; sleep?: unknown } | number;
          const calls = body.action === 'set'
            ? (typeof setValue === 'object' && setValue !== null
              ? alarms.set(device.id, device.entity, autoOn, setValue.at, Date.now(), setValue.sleep !== false)
              : alarms.set(device.id, device.entity, autoOn, body.value))
            : body.action === 'sleep' ? alarms.sleep(device.id, device.entity, autoOn, body.value)
            : body.action === 'cancel' && (body.value === undefined || body.value === null) ? alarms.cancel(device.id, device.entity) : (() => { throw new HttpError(400, 'That control is not allowed.'); })();
          for (const c of calls) await ha.callService(c.domain, c.service, c.data);
          schedulePush();
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'tv' && androidTvs.has(device.id) && (body.action === 'button' || body.action === 'source')) {
          const call = planAndroid(androidTvs.get(device.id)!, body.action, body.value);
          await ha.callService(call.domain, call.service, call.data);
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'tv' && body.action === 'power') {
          const l = tvLinks.get(device.id);
          const reachable = ha.get(device.entity) && ha.get(device.entity)!.state !== 'unavailable';
          if (body.value === true && l?.wake && (!reachable || ['off', 'standby'].includes(ha.get(device.entity)!.state))) {
            await ha.callService('button', 'press', { entity_id: l.wake });
            return json(res, 200, { ok: true });
          }
          if (body.value === false && !reachable) return json(res, 200, { ok: true });
        }
        if (device?.type === 'pc' && ['media', 'open', 'power'].includes(body.action)) {
          const p = pcs.get(device.id);
          if (!p) { void refreshOvens(); throw new HttpError(409, 'PC details are still loading. Try again in a moment.'); }
          const call = planPc(p, body.action, body.value, role === 'owner');
          await ha.callService(call.domain, call.service, call.data);
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'console' && ['unavailable', 'unknown', undefined].includes(ha.get(device.entity)?.state)) throw new HttpError(409, 'Home Assistant can’t reach the Xbox right now.');
        if (device?.type === 'console' && body.action === 'button') {
          const p = consoles.get(device.id);
          if (!p) { void refreshOvens(); throw new HttpError(409, 'Xbox details are still loading. Try again in a moment.'); }
          const call = planConsole(p, body.action, body.value);
          await ha.callService(call.domain, call.service, call.data);
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'vacuum' && body.action === 'clean_area') {
          if (!canCleanArea(ha.get(device.entity))) throw new HttpError(400, 'This vacuum can’t clean single rooms.');
          if (typeof body.value !== 'string' || !haAreas.some(a => a.id === body.value)) throw new HttpError(400, 'That room isn’t known to Home Assistant.');
          await ha.callService('vacuum', 'clean_area', { entity_id: device.entity, cleaning_area_id: [body.value] });
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'vacuum' && (body.action === 'mode' || body.action === 'mop')) {
          const p = appliances.get(device.id);
          if (!p) { void refreshOvens(); throw new HttpError(409, 'Vacuum details are still loading. Try again in a moment.'); }
          const call = planVacuum(p, id => ha.get(id), body.action, body.value);
          await ha.callService(call.domain, call.service, call.data);
          return json(res, 200, { ok: true });
        }
        if (device?.type === 'dishwasher') throw new HttpError(400, 'The dishwasher is started on the machine itself.');
        if (device?.type === 'printer') {
          const p = appliances.get(device.id);
          if (!p) { void refreshOvens(); throw new HttpError(409, 'Printer details are still loading. Try again in a moment.'); }
          const call = planPrinter(p, id => ha.get(id), body.action, body.value, role === 'owner');
          await ha.callService(call.domain, call.service, call.data);
          return json(res, 200, { ok: true });
        }
        const plan = device
          ? planAction(device, ha.get(device.entity), body.action, body.value)
          : planAction({ id: quick!.id, entity: quick!.entity, type: quick!.entity.startsWith('scene.') ? 'scene' : quick!.entity.startsWith('input_boolean.') ? 'switch' : 'script', name: quick!.name, room: '', audience: quick!.audience }, ha.get(quick!.entity) ?? ({ entity_id: quick!.entity, state: 'off', attributes: {} } as EntityState), body.action, body.value);
        await ha.callService(plan.domain, plan.service, plan.data);
        return json(res, 200, { ok: true });
      }
      case '/api/lighting': {
        only(body, ['room', 'entity', 'on']);
        if (!sessions.isOwner(sid)) throw new HttpError(403, 'Unlock owner mode first.');
        const item = lighting.get(String(body.room))?.find(i => i.entity === body.entity);
        if (!item || typeof body.on !== 'boolean') throw new HttpError(400, 'That control is not allowed.');
        await ha.callService(item.kind === 'automation' ? 'automation' : 'switch', body.on ? 'turn_on' : 'turn_off', { entity_id: item.entity });
        return json(res, 200, { ok: true });
      }
      case '/api/music': {
        only(body, ['player', 'action', 'uri', 'type', 'value']);
        if (!music) throw new HttpError(404, 'Music Assistant is not set up.');
        if (!ha.connected) throw new HttpError(503, 'Home Assistant is offline. Try again in a moment.');
        const player = music.players.find(p => p.entity === body.player);
        if (!player) throw new HttpError(400, 'That speaker is not known.');
        if (!musicLimiter.hit(sessions.key(sid))) throw new HttpError(429, 'Easy there, DJ. Try again in a few minutes.');
        const entity_id = player.entity;
        const simple: Record<string, string> = { play_pause: 'media_play_pause', next: 'media_next_track', previous: 'media_previous_track', stop: 'media_stop' };
        if (body.action === 'play' || body.action === 'next_up' || body.action === 'queue' || body.action === 'radio') {
          if (!isMusicUri(body.uri) || typeof body.type !== 'string' || !(MUSIC_TYPES as readonly string[]).includes(body.type)) throw new HttpError(400, 'That can’t be played.');
          const enqueue = body.action === 'next_up' ? 'next' : body.action === 'queue' ? 'add' : 'replace';
          await ha.callService('music_assistant', 'play_media', { entity_id, media_id: body.uri, media_type: body.type, enqueue, ...(body.action === 'radio' ? { radio_mode: true } : {}) });
        } else if (typeof body.action === 'string' && simple[body.action]) {
          await ha.callService('media_player', simple[body.action], { entity_id });
        } else if (body.action === 'volume') {
          const v = Number(body.value);
          if (!Number.isFinite(v) || v < 0 || v > 100) throw new HttpError(400, 'Volume goes from 0 to 100.');
          await ha.callService('media_player', 'volume_set', { entity_id, volume_level: Math.round(v) / 100 });
        } else if (body.action === 'shuffle') {
          if (typeof body.value !== 'boolean') throw new HttpError(400, 'That control is not allowed.');
          await ha.callService('media_player', 'shuffle_set', { entity_id, shuffle: body.value });
        } else if (body.action === 'repeat') {
          if (!['off', 'all', 'one'].includes(String(body.value))) throw new HttpError(400, 'That control is not allowed.');
          await ha.callService('media_player', 'repeat_set', { entity_id, repeat: body.value });
        } else if (body.action === 'transfer') {
          const from = music.players.find(p => p.entity === body.value);
          if (!from || from.entity === entity_id) throw new HttpError(400, 'Pick another speaker to move the music from.');
          await ha.callService('music_assistant', 'transfer_queue', { entity_id, source_player: from.entity, auto_play: true });
        } else throw new HttpError(400, 'That control is not allowed.');
        return json(res, 200, { ok: true });
      }
      case '/api/list': {
        only(body, ['action', 'text', 'uid']);
        const entity = extras?.shopping;
        if (!entity) throw new HttpError(404, 'No shopping list.');
        if (body.action === 'add') {
          const text = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : '';
          if (!text || text.length > 80) throw new HttpError(400, 'Items can be up to 80 characters.');
          if (roleOf(sid) === 'guest' && !listLimiter.hit(sessions.key(sid))) throw new HttpError(429, 'That’s a lot of shopping. Try again in a few minutes.');
          await ha.callService('todo', 'add_item', { entity_id: entity, item: text });
        } else if (body.action === 'done' || body.action === 'undo') {
          if (typeof body.uid !== 'string' || !body.uid || body.uid.length > 100) throw new HttpError(400, 'That item does not exist.');
          await ha.callService('todo', 'update_item', { entity_id: entity, item: body.uid, status: body.action === 'done' ? 'completed' : 'needs_action' });
        } else throw new HttpError(400, 'That control is not allowed.');
        return json(res, 200, { ok: true });
      }
      case '/api/pup/chat': {
        only(body, ['text']);
        const text = typeof body.text === 'string' ? body.text.trim() : '';
        if (!text || text.length > 500) throw new HttpError(400, 'Messages to Pup can be up to 500 characters.');
        const config = store.get();
        const role = roleOf(sid);
        if (!config.pup.enabled || (role === 'guest' && !config.pup.guestChat)) throw new HttpError(403, 'Chatting with Pup is switched off.');
        if (role === 'guest' && !pupLimiter.hit(sessions.key(sid))) throw new HttpError(429, 'Pup needs a breather. Try again in a few minutes.');
        const key = sessions.key(sid);
        try {
          const { reply } = await pup.chat(text, role, key);
          threads.add(key, 'you', text);
          threads.add(key, 'pup', reply);
          return json(res, 200, { reply });
        } catch (error) {
          if (error instanceof PupUnavailable) throw new HttpError(503, error.message);
          throw error;
        }
      }
    }
    throw new HttpError(404, 'Not found.');
  }

  const server = createServer(async (req, res) => {
    try {
      const loopback = deps.allowLoopback && ['127.0.0.1', '::1'].includes(clientIp(req)) && options.hosts.includes(req.headers.host ?? '');
      if (!loopback) {
        const check = checkRequest(req, options);
        if (!check.ok) return json(res, check.status, { error: check.error });
      }
      const url = new URL(req.url ?? '/', 'http://local');
      if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed.' });
      return serveStatic(publicDir, url.pathname, res);
    } catch (error) {
      if (res.headersSent) { res.end(); return; }
      if (error instanceof HttpError || error instanceof ActionError) return json(res, error.status, { error: error.message });
      if (error instanceof VersionConflict) return json(res, 409, { error: error.message });
      if (error instanceof ConfigError) return json(res, 400, { error: error.message });
      if ((error as Error)?.message?.includes('offline')) return json(res, 503, { error: 'Home Assistant is offline. Try again in a moment.' });
      return json(res, 502, { error: 'The device did not respond. Check it and try again.' });
    }
  });
  server.requestTimeout = 60_000;
  server.headersTimeout = 10_000;
  server.on('close', () => { clearInterval(keepAlive); clearInterval(alarmTimer); clearInterval(linkTimer); if (pushTimer) clearTimeout(pushTimer); for (const c of clients) c.res.end(); });
  return server;
}
