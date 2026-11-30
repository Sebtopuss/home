import { createServer, type IncomingMessage, type ServerResponse, type Server } from 'node:http';
import type { Options } from '../options.ts';
import type { ConfigStore } from '../config/store.ts';
import { VersionConflict } from '../config/store.ts';
import { ConfigError, DOMAINS, DEVICE_TYPES, type Audience, type Config, type DeviceType } from '../config/schema.ts';
import type { Sessions } from '../auth/sessions.ts';
import type { HaClient, EntityState, EntityInfo } from '../ha/client.ts';
import { PupUnavailable, type PupClient, type PupThreads } from '../pup/client.ts';
import { planAction, ActionError } from '../devices/adapters.ts';
import { buildView, type PupState } from '../devices/view.ts';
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
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const COOKIE = 'sh_sid';
const SUGGESTED: Record<string, DeviceType> = { light: 'light', switch: 'switch', input_boolean: 'switch', fan: 'fan', climate: 'climate', media_player: 'media', vacuum: 'vacuum', scene: 'scene', script: 'script', sensor: 'sensor', weather: 'sensor', binary_sensor: 'binary_sensor' };
const PICKABLE = new Set(DEVICE_TYPES.flatMap(t => DOMAINS[t]));

export function createApp(deps: AppDeps): Server {
  const { options, store, ha, sessions, pup, threads, publicDir } = deps;
  const pupEntity = deps.pupEntity ?? 'sensor.pup_ai_app_thought';
  const apiLimiter = new RateLimiter(180, 60_000);
  const pupLimiter = new RateLimiter(20, 10 * 60_000);
  const clients = new Set<{ res: ServerResponse; sid: string; last: string }>();
  let entityCache: { at: number; rows: EntityInfo[] } | null = null;

  const watchAll = (c: Config) => ha.watch([...c.devices.map(d => d.entity), ...c.quickActions.map(q => q.entity), pupEntity]);
  watchAll(store.get());

  const pupState = (): PupState => {
    const s = ha.get(pupEntity);
    const ok = s && s.state !== 'unknown' && s.state !== 'unavailable';
    const str = (v: unknown) => (typeof v === 'string' && v ? v.slice(0, 300) : null);
    return { line: ok ? s.state.slice(0, 300) : null, mood: ok ? str(s.attributes.mood) : null, expression: ok ? str(s.attributes.expression) : null, guestChatReady: pup.guestChatReady };
  };
  const roleOf = (sid: string): Audience => (sessions.isOwner(sid) ? 'owner' : 'guest');
  const viewFor = (role: Audience) => buildView(store.get(), id => ha.get(id), role, ha.connected, pupState());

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
  ha.addEventListener('connection', schedulePush);
  store.onChange(c => { watchAll(c); schedulePush(); });
  const keepAlive = setInterval(() => { for (const c of clients) c.res.write(': ping\n\n'); pushAll(); void pup.probe(); }, 25_000);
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
          .map(e => ({ ...e, type: SUGGESTED[e.domain] }));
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
        const plan = device
          ? planAction(device, ha.get(device.entity), body.action, body.value)
          : planAction({ id: quick!.id, entity: quick!.entity, type: quick!.entity.startsWith('scene.') ? 'scene' : 'script', name: quick!.name, room: '', audience: quick!.audience }, ha.get(quick!.entity) ?? ({ entity_id: quick!.entity, state: 'off', attributes: {} } as EntityState), body.action, body.value);
        await ha.callService(plan.domain, plan.service, plan.data);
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
  server.on('close', () => { clearInterval(keepAlive); if (pushTimer) clearTimeout(pushTimer); for (const c of clients) c.res.end(); });
  return server;
}
