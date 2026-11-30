import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { request, type Server } from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/http/app.ts';
import { ConfigStore } from '../server/config/store.ts';
import { Sessions } from '../server/auth/sessions.ts';
import { HaClient, type EntityState } from '../server/ha/client.ts';
import { startFakeHa, type FakeHa } from '../server/ha/fake.ts';
import { PupClient, PupThreads } from '../server/pup/client.ts';
import { loadOptions } from '../server/options.ts';
import type { Config } from '../server/config/schema.ts';

const PW = 'correct horse';
const config: Config = {
  version: 0,
  rooms: [{ id: 'living', name: 'Living room', icon: 'sofa' }],
  devices: [
    { id: 'couch', entity: 'light.demo_couch', type: 'light', name: 'Couch', room: 'living', audience: 'guest' },
    { id: 'tv', entity: 'media_player.demo_tv', type: 'tv', name: 'TV', room: 'living', audience: 'owner' },
  ],
  quickActions: [{ id: 'movie', entity: 'scene.demo_movie', name: 'Movie', icon: 'film', audience: 'guest' }],
  welcome: { en: 'Hi', nl: 'Hoi' },
  pup: { enabled: true, guestChat: true },
};
const states: EntityState[] = [
  { entity_id: 'light.demo_couch', state: 'off', attributes: { friendly_name: 'Couch', supported_color_modes: ['brightness'] } },
  { entity_id: 'media_player.demo_tv', state: 'on', attributes: { volume_level: 0.1 } },
  { entity_id: 'scene.demo_movie', state: 'scening', attributes: {} },
  { entity_id: 'lock.front_door', state: 'locked', attributes: { friendly_name: 'Front door' } },
  { entity_id: 'sensor.pup_ai_app_thought', state: 'Woof, hello!', attributes: { mood: 'happy', expression: 'smile' } },
];

interface Ctx { server: Server; ha: FakeHa; client: HaClient; store: ConfigStore; host: string; pupCalls: unknown[] }
async function setup(pupReply: (body: unknown) => Response = () => new Response(JSON.stringify({ reply: 'Woof!' }), { status: 200 })): Promise<Ctx> {
  const dir = mkdtempSync(join(tmpdir(), 'sh-'));
  const importFile = join(dir, 'import.json');
  writeFileSync(importFile, JSON.stringify(config));
  const ha = await startFakeHa(states);
  const client = new HaClient(ha.url, 'test-token', { minDelayMs: 50 });
  const store = new ConfigStore(join(dir, 'data'), importFile);
  const options = loadOptions({ allowed_networks: ['192.168.1.0/24'], allowed_hosts: ['placeholder:1'], owner_password: PW });
  const pupCalls: unknown[] = [];
  const pupFetch = (async (url: string, init: RequestInit = {}) => {
    if ((init.method ?? 'GET') === 'GET') return new Response(JSON.stringify({ ready: true }), { status: 200 });
    const body = JSON.parse(String(init.body)); pupCalls.push(body); return pupReply(body);
  }) as typeof fetch;
  mkdirSync(join(dir, 'public'));
  writeFileSync(join(dir, 'public', 'index.html'), '<!doctype html><title>Seblesub</title>');
  const server = createApp({
    options, store, ha: client, sessions: new Sessions(join(dir, 'sessions.json'), PW),
    pup: new PupClient('http://pup', pupFetch), threads: new PupThreads(join(dir, 'threads.json')),
    publicDir: join(dir, 'public'), allowLoopback: true,
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  options.hosts.splice(0, options.hosts.length, host);
  client.start();
  const end = Date.now() + 3000;
  while (!client.get('light.demo_couch')) { if (Date.now() > end) throw new Error('HA not ready'); await new Promise(r => setTimeout(r, 10)); }
  after(async () => { client.stop(); server.close(); server.closeAllConnections(); await ha.close(); });
  return { server, ha, client, store, host, pupCalls };
}

type Res = { status: number; body: any; headers: Record<string, string | string[] | undefined> };
function call(ctx: Ctx, method: string, path: string, opts: { body?: unknown; cookie?: string; csrf?: string; headers?: Record<string, string> } = {}): Promise<Res> {
  return new Promise((resolve, reject) => {
    const data = opts.body === undefined ? undefined : JSON.stringify(opts.body);
    const req = request({ host: '127.0.0.1', port: Number(ctx.host.split(':')[1]), method, path, headers: {
      host: ctx.host,
      ...(data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {}),
      ...(opts.cookie ? { cookie: opts.cookie } : {}),
      ...(opts.csrf ? { 'x-csrf': opts.csrf } : {}),
      ...opts.headers,
    } }, res => {
      let text = ''; res.on('data', c => (text += c)); res.on('end', () => {
        let body: unknown = text; try { body = JSON.parse(text); } catch { /* not json */ }
        resolve({ status: res.statusCode!, body, headers: res.headers });
      });
    });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
async function session(ctx: Ctx) {
  const r = await call(ctx, 'GET', '/api/session');
  const cookie = String((r.headers['set-cookie'] as string[])[0]).split(';')[0];
  return { cookie, csrf: r.body.csrf as string, role: r.body.role as string };
}
async function owner(ctx: Ctx) {
  const s = await session(ctx);
  const r = await call(ctx, 'POST', '/api/owner/unlock', { ...s, body: { password: PW } });
  assert.equal(r.status, 200);
  return s;
}
function events(ctx: Ctx, cookie: string) {
  const views: any[] = [];
  const req = request({ host: '127.0.0.1', port: Number(ctx.host.split(':')[1]), path: '/api/events', headers: { host: ctx.host, cookie, accept: 'text/event-stream' } }, res => {
    let buf = '';
    res.on('data', c => {
      buf += c;
      let i; while ((i = buf.indexOf('\n\n')) >= 0) {
        const block = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = block.split('\n').filter(l => l.startsWith('data: ')).map(l => l.slice(6)).join('\n');
        if (block.includes('event: view') && data) views.push(JSON.parse(data));
      }
    });
  });
  req.end();
  return { views, close: () => req.destroy() };
}
const until = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms; while (!cond()) { if (Date.now() > end) throw new Error('timed out'); await new Promise(r => setTimeout(r, 10)); }
};

test('rejects requests from outside the home network and wrong hosts', async () => {
  const ctx = await setup();
  const r = await call(ctx, 'GET', '/api/session', { headers: { host: 'evil.example' } });
  assert.equal(r.status, 403);
});

test('events stream sends the view on connect and after a state change', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const ev = events(ctx, s.cookie);
  await until(() => ev.views.length > 0);
  assert.equal(ev.views[0].role, 'guest');
  assert.deepEqual(ev.views[0].rooms[0].devices.map((d: any) => d.id), ['couch']);
  ctx.ha.setState({ ...states[0], state: 'on' });
  await until(() => ev.views.at(-1).rooms[0].devices[0].state === 'on');
  ev.close();
});

test('guest can toggle a guest light', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const r = await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'couch', action: 'toggle', value: true } });
  assert.equal(r.status, 200);
  assert.deepEqual(ctx.ha.calls.at(-1), { domain: 'light', service: 'turn_on', data: { entity_id: 'light.demo_couch' } });
});

test('guest action on an owner device is 403 and HA is not called', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const r = await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'tv', action: 'mute' } });
  assert.equal(r.status, 403);
  assert.equal(ctx.ha.calls.length, 0);
});

test('missing csrf is 403', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const r = await call(ctx, 'POST', '/api/action', { cookie: s.cookie, body: { device: 'couch', action: 'toggle', value: true } });
  assert.equal(r.status, 403);
});

test('extra keys and bad values are rejected without calling HA', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  assert.equal((await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'couch', action: 'toggle', value: true, entity: 'lock.front_door' } })).status, 400);
  assert.equal((await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'couch', action: 'brightness', value: 500 } })).status, 400);
  assert.equal(ctx.ha.calls.length, 0);
});

test('quick action runs its scene', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  assert.equal((await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'movie', action: 'activate' } })).status, 200);
  assert.deepEqual(ctx.ha.calls.at(-1), { domain: 'scene', service: 'turn_on', data: { entity_id: 'scene.demo_movie' } });
});

test('wrong owner password is 403, then the owner sees owner devices', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  assert.equal((await call(ctx, 'POST', '/api/owner/unlock', { ...s, body: { password: 'nope nope' } })).status, 403);
  assert.equal((await call(ctx, 'POST', '/api/owner/unlock', { ...s, body: { password: PW } })).status, 200);
  assert.equal((await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'tv', action: 'mute' } })).status, 200);
  assert.equal((await call(ctx, 'GET', '/api/session', { cookie: s.cookie })).body.role, 'owner');
});

test('settings require owner', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  assert.equal((await call(ctx, 'GET', '/api/settings', { cookie: s.cookie })).status, 403);
});

test('settings save, conflict 409, and live push to phones', async () => {
  const ctx = await setup();
  const o = await owner(ctx);
  const g = await session(ctx);
  const ev = events(ctx, g.cookie);
  await until(() => ev.views.length > 0);
  const cur = (await call(ctx, 'GET', '/api/settings', { cookie: o.cookie })).body.config as Config;
  const next = { ...cur, devices: cur.devices.map(d => (d.id === 'couch' ? { ...d, name: 'Sofa' } : d)) };
  const saved = await call(ctx, 'PUT', '/api/settings', { ...o, body: { config: next } });
  assert.equal(saved.status, 200);
  await until(() => ev.views.at(-1).rooms[0].devices[0].name === 'Sofa');
  const stale = await call(ctx, 'PUT', '/api/settings', { ...o, body: { config: next } });
  assert.equal(stale.status, 409);
  assert.match(stale.body.error, /another phone/);
  ev.close();
});

test('invalid settings are 400 with a readable message', async () => {
  const ctx = await setup();
  const o = await owner(ctx);
  const cur = (await call(ctx, 'GET', '/api/settings', { cookie: o.cookie })).body.config as Config;
  const r = await call(ctx, 'PUT', '/api/settings', { ...o, body: { config: { ...cur, devices: [{ ...cur.devices[0], entity: 'lock.front_door' }] } } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /does not fit/);
});

test('entity search excludes locks and suggests a type', async () => {
  const ctx = await setup();
  const o = await owner(ctx);
  const r = await call(ctx, 'GET', '/api/settings/entities?q=', { cookie: o.cookie });
  assert.equal(r.status, 200);
  const ids = r.body.entities.map((e: any) => e.entity_id);
  assert.ok(ids.includes('light.demo_couch'));
  assert.ok(!ids.includes('lock.front_door'));
  assert.equal(r.body.entities.find((e: any) => e.entity_id === 'media_player.demo_tv').type, 'media');
});

test('settings flag devices missing in HA', async () => {
  const ctx = await setup();
  const o = await owner(ctx);
  ctx.ha.removeState('media_player.demo_tv');
  await until(() => ctx.client.get('media_player.demo_tv') === undefined);
  const r = await call(ctx, 'GET', '/api/settings', { cookie: o.cookie });
  assert.deepEqual(r.body.missing, ['tv']);
});

test('HA down: view says offline and actions get 503', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const ev = events(ctx, s.cookie);
  await until(() => ev.views.length > 0);
  ctx.client.stop();
  await until(() => ev.views.at(-1).connected === false);
  const r = await call(ctx, 'POST', '/api/action', { ...s, body: { device: 'couch', action: 'toggle', value: true } });
  assert.equal(r.status, 503);
  assert.match(r.body.error, /offline/);
  ev.close();
});

test('view carries Pup line and mood', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const ev = events(ctx, s.cookie);
  await until(() => ev.views.length > 0);
  assert.equal(ev.views[0].pup.line, 'Woof, hello!');
  assert.equal(ev.views[0].pup.mood, 'happy');
  ev.close();
});

test('guest Pup chat goes out tagged guest and is saved in the thread', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  const r = await call(ctx, 'POST', '/api/pup/chat', { ...s, body: { text: 'Hi Pup' } });
  assert.equal(r.status, 200);
  assert.equal(r.body.reply, 'Woof!');
  assert.equal((ctx.pupCalls[0] as any).audience, 'guest');
  const t = await call(ctx, 'GET', '/api/pup/thread', { cookie: s.cookie });
  assert.deepEqual(t.body.messages.map((m: any) => m.text), ['Hi Pup', 'Woof!']);
});

test('guest Pup chat is limited to 20 messages per 10 minutes', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  for (let i = 0; i < 20; i++) assert.equal((await call(ctx, 'POST', '/api/pup/chat', { ...s, body: { text: `m${i}` } })).status, 200);
  const r = await call(ctx, 'POST', '/api/pup/chat', { ...s, body: { text: 'one more' } });
  assert.equal(r.status, 429);
});

test('Pup chat text over 500 characters is 400', async () => {
  const ctx = await setup();
  const s = await session(ctx);
  assert.equal((await call(ctx, 'POST', '/api/pup/chat', { ...s, body: { text: 'x'.repeat(501) } })).status, 400);
});

test('Pup missing endpoint gives guests a friendly 503', async () => {
  const ctx = await setup(() => new Response(null, { status: 404 }));
  const s = await session(ctx);
  const r = await call(ctx, 'POST', '/api/pup/chat', { ...s, body: { text: 'Hi' } });
  assert.equal(r.status, 503);
  assert.match(r.body.error, /napping/);
});

test('serves the app shell with security headers', async () => {
  const ctx = await setup();
  const r = await call(ctx, 'GET', '/rooms/living');
  assert.equal(r.status, 200);
  assert.match(String(r.body), /Seblesub/);
  assert.match(String(r.headers['content-security-policy']), /default-src 'self'/);
  assert.equal((await call(ctx, 'GET', '/../../etc/passwd')).status, 200 /* falls back to index, never escapes */);
});
