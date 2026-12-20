import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HaClient, type EntityState } from '../server/ha/client.ts';
import { startFakeHa } from '../server/ha/fake.ts';

const lamp = (state = 'off'): EntityState => ({ entity_id: 'light.demo_couch', state, attributes: { friendly_name: 'Couch', brightness: 128 } });
const until = async (cond: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!cond()) { if (Date.now() > end) throw new Error('timed out'); await new Promise(r => setTimeout(r, 10)); }
};

test('auth then initial states for watched entities', async () => {
  const ha = await startFakeHa([lamp(), { entity_id: 'light.other', state: 'on', attributes: {} }]);
  const c = new HaClient(ha.url, 'test-token');
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.get('light.demo_couch') !== undefined);
  assert.equal(c.connected, true);
  assert.equal(c.get('light.demo_couch')!.attributes.brightness, 128);
  assert.equal(c.get('light.other'), undefined);
  c.stop(); await ha.close();
});

test('state change emits a state event and updates the cache', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token');
  const seen: string[] = [];
  c.addEventListener('state', e => seen.push((e as CustomEvent<EntityState>).detail.state));
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.get('light.demo_couch') !== undefined);
  ha.setState({ ...lamp('on'), attributes: { friendly_name: 'Couch', brightness: 255 } });
  await until(() => c.get('light.demo_couch')?.state === 'on');
  assert.equal(c.get('light.demo_couch')!.attributes.brightness, 255);
  assert.ok(seen.includes('on'));
  c.stop(); await ha.close();
});

test('removed entity disappears from the cache', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token');
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.get('light.demo_couch') !== undefined);
  ha.removeState('light.demo_couch');
  await until(() => c.get('light.demo_couch') === undefined);
  c.stop(); await ha.close();
});

test('callService sends the call to HA', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token');
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.connected);
  await c.callService('light', 'turn_on', { entity_id: 'light.demo_couch', brightness_pct: 50 });
  assert.deepEqual(ha.calls, [{ domain: 'light', service: 'turn_on', data: { entity_id: 'light.demo_couch', brightness_pct: 50 } }]);
  c.stop(); await ha.close();
});

test('callService failure rejects with a generic message', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token');
  c.start(); await until(() => c.connected);
  ha.failCalls = true;
  await assert.rejects(c.callService('light', 'turn_on', { entity_id: 'light.demo_couch' }), /did not respond|refused/);
  c.stop(); await ha.close();
});

test('watch() after start subscribes to the new entities', async () => {
  const ha = await startFakeHa([lamp(), { entity_id: 'switch.demo_fan', state: 'off', attributes: {} }]);
  const c = new HaClient(ha.url, 'test-token');
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.get('light.demo_couch') !== undefined);
  c.watch(['light.demo_couch', 'switch.demo_fan']);
  await until(() => c.get('switch.demo_fan') !== undefined);
  c.stop(); await ha.close();
});

test('reconnects after a drop, connected is false meanwhile, and calls reject while down', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token', { minDelayMs: 50 });
  const conn: boolean[] = [];
  c.addEventListener('connection', e => conn.push((e as CustomEvent<boolean>).detail));
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.connected);
  ha.drop();
  await until(() => !c.connected);
  assert.match(c.lastCloseReason, /^close code \d+/);
  await assert.rejects(c.callService('light', 'turn_on', { entity_id: 'light.demo_couch' }), /offline/);
  ha.setState(lamp('on'));
  await until(() => c.connected && c.get('light.demo_couch')?.state === 'on');
  assert.deepEqual(conn.slice(0, 3), [true, false, true]);
  c.stop(); await ha.close();
});

test('listEntities joins registry names and areas', async () => {
  const ha = await startFakeHa([lamp()], { areas: [{ area_id: 'living', name: 'Living room' }], entityAreas: { 'light.demo_couch': 'living' }, entityDevices: { 'light.demo_couch': 'dev1' }, deviceMacs: { dev1: ['AA:BB:CC:00:11:22'] } });
  const c = new HaClient(ha.url, 'test-token');
  c.start(); await until(() => c.connected);
  assert.deepEqual(await c.listEntities(), [{ entity_id: 'light.demo_couch', name: 'Couch', area: 'Living room', area_id: 'living', domain: 'light', device_id: 'dev1', macs: ['aa:bb:cc:00:11:22'], device_class: null, unit: null }]);
  const r = await c.fetchPath('/api/media_player_proxy/light.demo_couch');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type') ?? '', /svg/);
  await assert.rejects(c.fetchPath('/local/x.png'));
  c.stop(); await ha.close();
});

test('a connection that stops answering pings is dropped and reconnected', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token', { minDelayMs: 20, heartbeatMs: 50, pongTimeoutMs: 50, authTimeoutMs: 100 });
  const changes: boolean[] = [];
  c.addEventListener('connection', e => changes.push((e as CustomEvent<boolean>).detail));
  c.watch(['light.demo_couch']); c.start();
  await until(() => c.connected);
  ha.silent = true;
  await until(() => !c.connected, 2000);
  assert.equal(c.lastCloseReason, 'stopped answering pings');
  await assert.rejects(c.callService('light', 'turn_on', { entity_id: 'light.demo_couch' }), /offline/);
  ha.silent = false;
  await until(() => c.connected, 3000);
  ha.setState(lamp('on'));
  await until(() => c.get('light.demo_couch')?.state === 'on');
  assert.deepEqual(changes, [true, false, true]);
  c.stop(); await ha.close();
});

test('a healthy connection keeps answering pings and stays up', async () => {
  const ha = await startFakeHa([lamp()]);
  const c = new HaClient(ha.url, 'test-token', { heartbeatMs: 30, pongTimeoutMs: 100 });
  const changes: boolean[] = [];
  c.addEventListener('connection', e => changes.push((e as CustomEvent<boolean>).detail));
  c.start();
  await until(() => c.connected);
  await new Promise(r => setTimeout(r, 300));
  assert.deepEqual(changes, [true]);
  c.stop(); await ha.close();
});

test('a server that never finishes the login is given up on and retried', async () => {
  const ha = await startFakeHa([lamp()]);
  ha.silent = true;
  const c = new HaClient(ha.url, 'test-token', { minDelayMs: 20, authTimeoutMs: 80 });
  c.start();
  await new Promise(r => setTimeout(r, 150));
  assert.equal(c.connected, false);
  ha.silent = false;
  await until(() => c.connected, 3000);
  c.stop(); await ha.close();
});
