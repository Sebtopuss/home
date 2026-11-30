import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { validateConfig, DEVICE_TYPES } from '../server/config/schema.ts';
import { demoConfig, demoStates } from '../server/demo.ts';
import { HaClient } from '../server/ha/client.ts';
import { startFakeHa } from '../server/ha/fake.ts';
import { makeImport } from '../tools/make-import.ts';

test('demo config validates and covers every device type', () => {
  const c = validateConfig(demoConfig());
  const types = new Set(c.devices.map(d => d.type));
  for (const t of DEVICE_TYPES) assert.ok(types.has(t), `demo is missing ${t}`);
});

test('every demo device has a demo state', () => {
  const ids = new Set(demoStates().map(s => s.entity_id));
  for (const d of demoConfig().devices) assert.ok(ids.has(d.entity), d.entity);
});

test('demo HA applies a light toggle', async () => {
  const ha = await startFakeHa(demoStates());
  const c = new HaClient(ha.url, 'test-token');
  const light = demoConfig().devices.find(d => d.type === 'light')!;
  c.watch([light.entity]); c.start();
  const end = Date.now() + 3000;
  while (!c.get(light.entity)) { if (Date.now() > end) throw new Error('timeout'); await new Promise(r => setTimeout(r, 10)); }
  const before = c.get(light.entity)!.state;
  await c.callService('light', before === 'on' ? 'turn_off' : 'turn_on', { entity_id: light.entity });
  while (c.get(light.entity)!.state === before) { if (Date.now() > end) throw new Error('timeout'); await new Promise(r => setTimeout(r, 10)); }
  c.stop(); await ha.close();
});

test('make-import turns the legacy setup into a valid config', () => {
  const c = validateConfig(makeImport(join(import.meta.dirname, 'fixtures', 'legacy')));
  const byEntity = new Map(c.devices.map(d => [d.entity, d]));
  assert.equal(byEntity.get('light.fixture_couch')!.audience, 'guest');
  assert.equal(byEntity.get('light.fixture_strip')!.audience, 'owner');
  assert.equal(byEntity.get('media_player.fixture_bedroom_tv')!.type, 'tv');
  assert.equal(byEntity.get('media_player.fixture_bedroom_tv')!.limits!.maxVolume, 50);
  assert.deepEqual(byEntity.get('climate.fixture_thermostat')!.limits, { minTemp: 18, maxTemp: 22 });
  assert.equal(byEntity.get('switch.fixture_fan_socket')!.type, 'fan');
  assert.equal(byEntity.get('media_player.fixture_master_speaker')!.audience, 'owner');
  assert.equal(byEntity.get('sensor.fixture_bedroom_temp')!.audience, 'owner');
  assert.deepEqual(c.quickActions.map(q => q.entity), ['scene.fixture_movie']);
  assert.ok(c.rooms.some(r => r.name === 'Master bedroom'));
  assert.equal(c.rooms[0].name, 'Living room');
});
