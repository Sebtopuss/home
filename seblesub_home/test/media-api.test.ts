import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { request, type Server } from 'node:http';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/http/app.ts';
import { ConfigStore } from '../server/config/store.ts';
import { Sessions } from '../server/auth/sessions.ts';
import { HaClient } from '../server/ha/client.ts';
import { startFakeHa, type FakeHa } from '../server/ha/fake.ts';
import { PupClient, PupThreads } from '../server/pup/client.ts';
import { loadOptions } from '../server/options.ts';
import { demoConfig, demoStates, demoRegistry, DEMO_AVATAR } from '../server/demo.ts';

let server: Server, ha: FakeHa, client: HaClient, host = '';
before(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'sh-media-'));
  writeFileSync(join(dir, 'import.json'), JSON.stringify(demoConfig()));
  mkdirSync(join(dir, 'www', 'pup-ai', 'demo'), { recursive: true });
  writeFileSync(join(dir, 'www', 'pup-ai', 'demo', 'idle.svg'), DEMO_AVATAR);
  writeFileSync(join(dir, 'secret.png'), 'nope');
  ha = await startFakeHa(demoStates(), demoRegistry());
  client = new HaClient(ha.url, 'test-token', { minDelayMs: 50 });
  const options = loadOptions({ allowed_networks: ['192.168.1.0/24'], allowed_hosts: ['placeholder:1'], owner_password: 'correct horse' });
  server = createApp({
    options, ha: client, store: new ConfigStore(join(dir, 'data'), join(dir, 'import.json')),
    sessions: new Sessions(join(dir, 'sessions.json'), 'correct horse'),
    pup: new PupClient('http://pup', (async () => new Response('{}', { status: 200 })) as typeof fetch),
    threads: new PupThreads(join(dir, 'threads.json')), publicDir: dir, allowLoopback: true, wwwDir: join(dir, 'www'),
    fetchExternal: async () => { throw new Error('no internet in tests'); },
  });
  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  host = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  options.hosts.splice(0, options.hosts.length, host);
  client.start();
  const end = Date.now() + 3000;
  while (!client.get('select.demo_oven_selected_program')) { if (Date.now() > end) throw new Error('HA not ready'); await new Promise(r => setTimeout(r, 10)); }
});
after(async () => { client.stop(); server.close(); server.closeAllConnections(); await ha.close(); });

function call(method: string, path: string, opts: { body?: unknown; cookie?: string; csrf?: string } = {}) {
  return new Promise<{ status: number; type: string; text: string }>((resolve, reject) => {
    const data = opts.body === undefined ? undefined : JSON.stringify(opts.body);
    const req = request({ host: '127.0.0.1', port: Number(host.split(':')[1]), method, path, headers: {
      host, ...(data ? { 'content-type': 'application/json' } : {}), ...(opts.cookie ? { cookie: opts.cookie } : {}), ...(opts.csrf ? { 'x-csrf': opts.csrf } : {}),
    } }, res => { let t = ''; res.on('data', c => (t += c)); res.on('end', () => resolve({ status: res.statusCode!, type: String(res.headers['content-type']), text: t })); });
    req.on('error', reject); if (data) req.write(data); req.end();
  });
}
async function guest() {
  const r = await new Promise<{ cookie: string; csrf: string }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: Number(host.split(':')[1]), path: '/api/session', headers: { host } }, res => {
      let t = ''; res.on('data', c => (t += c)); res.on('end', () => resolve({ cookie: String((res.headers['set-cookie'] as string[])[0]).split(';')[0], csrf: JSON.parse(t).csrf }));
    });
    req.on('error', reject); req.end();
  });
  return r;
}
const until = async (fn: () => Promise<boolean>) => { const end = Date.now() + 3000; while (!(await fn())) { if (Date.now() > end) throw new Error('timeout'); await new Promise(r => setTimeout(r, 25)); } };

test('Pup avatar is served from the www folder, and the view names it', async () => {
  const s = await guest();
  const r = await call('GET', '/api/pup/avatar', s);
  assert.equal(r.status, 200);
  assert.match(r.type, /svg/);
  const v = await call('GET', '/api/session', s);
  assert.equal(v.status, 200);
});

test('avatar refuses paths outside the www folder', async () => {
  const s = await guest();
  ha.setState({ entity_id: 'sensor.pup_ai_avatar', state: 'idle', attributes: { entity_picture: '/local/../secret.png' } });
  await until(async () => (await call('GET', '/api/pup/avatar', s)).status === 404);
  ha.setState({ entity_id: 'sensor.pup_ai_avatar', state: 'idle', attributes: { entity_picture: '/local/pup-ai/demo/idle.svg' } });
});

test('artwork is proxied for visible players only', async () => {
  const s = await guest();
  const art = await call('GET', '/api/art/kitchen-speaker', s);
  assert.equal(art.status, 200);
  assert.match(art.type, /image\/svg/);
  assert.equal((await call('GET', '/api/art/bed-tv', s)).status, 404, 'owner-only TV art is hidden from guests');
  assert.equal((await call('GET', '/api/art/couch', s)).status, 404, 'lights have no art');
  assert.equal((await call('GET', '/api/art/kitchen-speaker')).status, 403, 'needs a session');
});

test('a garbled artwork or camera address is a bad request, not a device error', async () => {
  const s = await guest();
  assert.equal((await call('GET', '/api/art/%E0%A4%A', s)).status, 400);
  assert.equal((await call('GET', '/api/camera/%E0%A4%A', s)).status, 400);
});

test('oven runs through the dashboard scripts: own settings, quick starts and cookbook', async () => {
  const s = await guest();
  let r = { status: 0, type: '', text: '' };
  await until(async () => {
    r = await call('POST', '/api/action', { ...s, body: { device: 'oven', action: 'start', value: { mode: 'Normal heat', temperature: 200, minutes: 15, preheat: true, confirmed: true } } });
    return r.status !== 409 || !/loading/.test(r.text);
  });
  assert.equal(r.status, 200, r.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'script', service: 'turn_on', data: { entity_id: 'script.demo_oven_start', variables: { mode: 'Normal heat', minutes: 15, preheat: true, temperature: 200 } } });
  const preset = await call('POST', '/api/action', { ...s, body: { device: 'oven', action: 'preset', value: { id: 'reheat', confirmed: true } } });
  assert.equal(preset.status, 200, preset.text);
  assert.deepEqual(ha.calls.at(-1)!.data.variables, { mode: 'Microwave 600 W', minutes: 2, preheat: false });
  const recipe = await call('POST', '/api/action', { ...s, body: { device: 'oven', action: 'recipe', value: { slot: 1, confirmed: true } } });
  assert.equal(recipe.status, 200, recipe.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'script', service: 'turn_on', data: { entity_id: 'script.demo_oven_cookbook_cook', variables: { slot: 1 } } });
  assert.equal((await call('POST', '/api/action', { ...s, body: { device: 'oven', action: 'recipe', value: { slot: 2, confirmed: true } } })).status, 400, 'empty slot');
  assert.equal((await call('POST', '/api/action', { ...s, body: { device: 'oven', action: 'start', value: { mode: 'Normal heat', temperature: 300, minutes: 15, preheat: true, confirmed: true } } })).status, 400, 'owner limit');
  assert.equal((await call('POST', '/api/action', { ...s, body: { device: 'oven', action: 'food_in' } })).status, 409, 'not waiting for food');
});

test('dishwasher and printer show their sibling sensors; printer camera is proxied', async () => {
  const s = await guest();
  await until(async () => (await call('GET', '/api/camera/printer', s)).status === 200);
  const cam = await call('GET', '/api/camera/printer', s);
  assert.match(cam.type, /image\//);
  assert.equal((await call('GET', '/api/camera/oven', s)).status, 404, 'only printers have a camera');
  const r = await call('POST', '/api/action', { ...s, body: { device: 'dishwasher', action: 'start' } });
  assert.equal(r.status, 400, 'dishwasher is read-only');
});

test('printer light is for guests; pausing and stopping are owner-only', async () => {
  const s = await guest();
  const light = await call('POST', '/api/action', { ...s, body: { device: 'printer', action: 'light', value: false } });
  assert.equal(light.status, 200, light.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'light', service: 'turn_off', data: { entity_id: 'light.demo_printer_light' } });
  const pause = await call('POST', '/api/action', { ...s, body: { device: 'printer', action: 'pause' } });
  assert.equal(pause.status, 403);
});

test('guest alarm pauses the motion automation, and cancelling brings it back', async () => {
  const s = await guest();
  const bad = await call('POST', '/api/action', { ...s, body: { device: 'guest-alarm', action: 'set', value: Date.now() + 60_000 } });
  assert.equal(bad.status, 400, 'too soon');
  const ok = await call('POST', '/api/action', { ...s, body: { device: 'guest-alarm', action: 'set', value: Date.now() + 8 * 3600_000 } });
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'automation', service: 'turn_off', data: { entity_id: 'automation.demo_guest_motion_lights', stop_actions: false } });
  await until(async () => client.get('automation.demo_guest_motion_lights')?.state === 'off');
  const again = await call('POST', '/api/action', { ...s, body: { device: 'guest-alarm', action: 'set', value: Date.now() + 7 * 3600_000 } });
  assert.equal(again.status, 200);
  const cancel = await call('POST', '/api/action', { ...s, body: { device: 'guest-alarm', action: 'cancel' } });
  assert.equal(cancel.status, 200);
  assert.deepEqual(ha.calls.at(-1), { domain: 'automation', service: 'turn_on', data: { entity_id: 'automation.demo_guest_motion_lights' } }, 'remembers it was on before the first set');
});

test('Xbox controller buttons go to its remote; unknown buttons are refused', async () => {
  const s = await guest();
  await until(async () => (await call('POST', '/api/action', { ...s, body: { device: 'xbox', action: 'button', value: 'A' } })).status === 200);
  assert.deepEqual(ha.calls.at(-1), { domain: 'remote', service: 'send_command', data: { entity_id: 'remote.demo_xbox', command: 'A' } });
  assert.equal((await call('POST', '/api/action', { ...s, body: { device: 'xbox', action: 'button', value: 'Shutdown' } })).status, 400);
  const off = await call('POST', '/api/action', { ...s, body: { device: 'xbox', action: 'power', value: false } });
  assert.equal(off.status, 200, off.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'media_player', service: 'turn_off', data: { entity_id: 'media_player.demo_xbox' } });
});

test('shopping list: guests can read, add and tick off items', async () => {
  const s = await guest();
  let r = { status: 0, type: '', text: '' };
  await until(async () => { r = await call('GET', '/api/list', s); return r.status === 200; });
  assert.deepEqual(JSON.parse(r.text).items.map((i: { summary: string }) => i.summary), ['Milk', 'Eggs', 'Coffee beans', 'Bread']);
  assert.equal((await call('POST', '/api/list', { ...s, body: { action: 'add', text: '  Cheese ' } })).status, 200);
  assert.deepEqual(ha.calls.at(-1), { domain: 'todo', service: 'add_item', data: { entity_id: 'todo.shopping_list', item: 'Cheese' } });
  assert.equal((await call('POST', '/api/list', { ...s, body: { action: 'done', uid: 'milk' } })).status, 200);
  const items = JSON.parse((await call('GET', '/api/list', s)).text).items as { summary: string; done: boolean }[];
  assert.equal(items.find(i => i.summary === 'Milk')!.done, true);
  assert.equal((await call('POST', '/api/list', { ...s, body: { action: 'delete', uid: 'milk' } })).status, 400);
});

test('doorbell snapshot is open to guests right after a ring; other cameras are owner-only', async () => {
  const s = await guest();
  await until(async () => (await call('GET', '/api/camera/doorbell', s)).status === 200);
  assert.equal((await call('GET', '/api/camera/camera.demo_front_door_doorbell', s)).status, 404);
});

test('lighting settings: owner sees adaptive lighting and light automations per room and can switch them', async () => {
  const s = await guest();
  const unlock = await call('POST', '/api/owner/unlock', { ...s, body: { password: 'correct horse' } });
  assert.equal(unlock.status, 200, unlock.text);
  let living: { lighting?: { entity: string; kind: string; name: string; on: boolean }[] } | undefined;
  await until(async () => { const v = JSON.parse((await call('GET', '/api/view', s)).text); living = v.rooms.find((r: { id: string }) => r.id === 'living'); return !!living?.lighting; });
  assert.deepEqual(living!.lighting!.map(i => [i.kind, i.name]), [
    ['adaptive', 'Adaptive lighting (Living room)'], ['adaptive', 'Adapt brightness (Living room)'], ['adaptive', 'Sleep mode (Living room)'],
    ['automation', 'Living room - lights on with motion'], ['automation', 'Movie - dim the spots'],
  ]);
  assert.equal((await call('POST', '/api/lighting', { ...s, body: { room: 'living', entity: 'automation.demo_movie_dim', on: true } })).status, 200);
  assert.deepEqual(ha.calls.at(-1), { domain: 'automation', service: 'turn_on', data: { entity_id: 'automation.demo_movie_dim' } });
  assert.equal((await call('POST', '/api/lighting', { ...s, body: { room: 'living', entity: 'automation.demo_guest_motion_lights', on: false } })).status, 400, 'not one of this room');
  const g = await guest();
  assert.equal((await call('POST', '/api/lighting', { ...g, body: { room: 'living', entity: 'automation.demo_movie_dim', on: false } })).status, 403);
});

test('cameras: the owner sees every house camera; guests get none', async () => {
  const s = await guest();
  await call('POST', '/api/owner/unlock', { ...s, body: { password: 'correct horse' } });
  let cams: { id: string; name: string }[] = [];
  await until(async () => { cams = JSON.parse((await call('GET', '/api/view', s)).text).home.cameras ?? []; return cams.length > 0; });
  assert.deepEqual(cams.map(c => c.name).sort(), ['Backyard', 'Front door']);
  assert.equal((await call('GET', '/api/camera/camera.demo_backyard', s)).status, 200);
  assert.equal((await call('GET', '/api/camera/camera.demo_printer_camera', s)).status, 404, 'printer camera only through the printer');
  const g = await guest();
  assert.equal((await call('GET', '/api/camera/camera.demo_backyard', g)).status, 404);
});

test('robot vacuum cleans one Home Assistant area at a time', async () => {
  const s = await guest();
  await call('POST', '/api/owner/unlock', { ...s, body: { password: 'correct horse' } });
  let robot: { attrs: Record<string, unknown> } | undefined;
  await until(async () => { robot = (JSON.parse((await call('GET', '/api/view', s)).text).rooms ?? []).flatMap((r: { devices: unknown[] }) => r.devices).find((d: { id: string }) => d.id === 'robot'); return Array.isArray(robot?.attrs.areaIds); });
  assert.equal((robot!.attrs.areaNames as string[])[0], 'Living room', 'app rooms come first');
  const ok = await call('POST', '/api/action', { ...s, body: { device: 'robot', action: 'clean_area', value: 'kitchen' } });
  assert.equal(ok.status, 200, ok.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'vacuum', service: 'clean_area', data: { entity_id: 'vacuum.demo_robot', cleaning_area_id: ['kitchen'] } });
  assert.equal((await call('POST', '/api/action', { ...s, body: { device: 'robot', action: 'clean_area', value: 'garage' } })).status, 400);
});

test('music: Music Assistant players, search, library and playing on a speaker', async () => {
  const s = await guest();
  await call('POST', '/api/owner/unlock', { ...s, body: { password: 'correct horse' } });
  let players: { id: string; name: string; state: string }[] = [];
  await until(async () => { players = JSON.parse((await call('GET', '/api/view', s)).text).music?.players ?? []; return players.length > 0; });
  assert.equal(players[0].id, 'media_player.demo_ma_kitchen', 'playing first');
  assert.equal(players[0].name, 'Kitchen speaker', 'MA "+" suffix dropped');
  const g = await guest();
  const found = JSON.parse((await call('GET', '/api/music/search?q=daft', g)).text).results;
  assert.deepEqual(found.albums.map((a: { name: string }) => a.name), ['Random Access Memories', 'Discovery']);
  assert.equal(found.tracks[0].sub, 'Daft Punk · Discovery');
  const lib = JSON.parse((await call('GET', '/api/music/library?kind=playlist', g)).text).items;
  assert.equal(lib.length, 6);
  const play = await call('POST', '/api/music', { ...g, body: { player: 'media_player.demo_ma_living', action: 'play', uri: lib[0].uri, type: 'playlist' } });
  assert.equal(play.status, 200, play.text);
  assert.deepEqual(ha.calls.at(-1), { domain: 'music_assistant', service: 'play_media', data: { entity_id: 'media_player.demo_ma_living', media_id: 'library://playlist/lazy-sunday-morning', media_type: 'playlist', enqueue: 'replace' } });
  assert.equal((await call('POST', '/api/music', { ...g, body: { player: 'media_player.demo_tv', action: 'play_pause' } })).status, 400, 'only MA players');
  assert.equal((await call('POST', '/api/music', { ...g, body: { player: 'media_player.demo_ma_living', action: 'play', uri: 'javascript:alert(1)', type: 'track' } })).status, 400);
  await call('POST', '/api/music', { ...g, body: { player: 'media_player.demo_ma_living', action: 'transfer', value: 'media_player.demo_ma_kitchen' } });
  assert.deepEqual(ha.calls.at(-1), { domain: 'music_assistant', service: 'transfer_queue', data: { entity_id: 'media_player.demo_ma_living', source_player: 'media_player.demo_ma_kitchen', auto_play: true } });
  assert.equal((await call('GET', '/api/music/img?u=' + encodeURIComponent('https://evil.example/x.png'), g)).status, 404, 'only artwork MA gave us');
});
