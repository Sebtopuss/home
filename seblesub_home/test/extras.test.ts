import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveExtras, homeExtras, binsText, parseItems, RING_MS } from '../server/devices/extras.ts';
import type { EntityInfo, EntityState } from '../server/ha/client.ts';

const row = (entity_id: string, extra: Partial<EntityInfo> = {}): EntityInfo => ({ entity_id, name: entity_id, area: null, domain: entity_id.split('.')[0], ...extra });
const st = (entity_id: string, state: string): EntityState => ({ entity_id, state, attributes: {} });

const rows = [
  row('event.front_door_doorbell_chime', { device_id: 'bell' }), row('event.front_door_doorbell_motion', { device_id: 'bell' }), row('camera.front_door_doorbell', { device_id: 'bell' }),
  row('camera.printer_camera', { device_id: 'p' }), row('sensor.afvalwijzer_today'), row('sensor.afvalwijzer_tomorrow'),
  row('binary_sensor.kitchen_refrigerator_open_refrigerator_door_alarm'), row('input_select.pup_ai_rain_forecast'), row('todo.shopping_list'),
];

test('extras are found by name and device', () => {
  const x = resolveExtras(rows);
  assert.deepEqual(x.doorbell, { event: 'event.front_door_doorbell_chime', camera: 'camera.front_door_doorbell' });
  assert.equal(x.binsTomorrow, 'sensor.afvalwijzer_tomorrow');
  assert.deepEqual(x.fridge, ['binary_sensor.kitchen_refrigerator_open_refrigerator_door_alarm']);
  assert.equal(x.shopping, 'todo.shopping_list');
});

test('home notices: bins, fridge, rain, and a ring only for a few minutes', () => {
  const x = resolveExtras(rows);
  const now = Date.parse('2026-12-01T18:00:00Z');
  const states = [
    st('sensor.afvalwijzer_today', 'geen'), st('sensor.afvalwijzer_tomorrow', 'gft, papier'), st('binary_sensor.kitchen_refrigerator_open_refrigerator_door_alarm', 'on'),
    st('input_select.pup_ai_rain_forecast', 'dry'), st('todo.shopping_list', '4'), st('event.front_door_doorbell_chime', new Date(now - 60_000).toISOString()),
  ];
  const get = (id: string) => states.find(s => s.entity_id === id);
  const h = homeExtras(x, get, now);
  assert.deepEqual(h.notices.map(n => [n.kind, n.text, n.when]), [['bins', 'Organic waste + Paper', 'tomorrow'], ['fridge', 'The fridge door is open', undefined]]);
  assert.equal(h.shopping, 4);
  assert.ok(h.doorbell?.camera);
  assert.equal(homeExtras(x, get, now + RING_MS).doorbell, null, 'gone after a few minutes');
  assert.equal(binsText('geen'), null);
});

test('shopping list items are read from the todo response', () => {
  const items = parseItems({ 'todo.shopping_list': { items: [{ uid: 'a', summary: 'Milk', status: 'needs_action' }, { uid: 'b', summary: 'Bread', status: 'completed' }, { summary: 'no uid' }] } }, 'todo.shopping_list');
  assert.deepEqual(items, [{ uid: 'a', summary: 'Milk', done: false }, { uid: 'b', summary: 'Bread', done: true }]);
});
