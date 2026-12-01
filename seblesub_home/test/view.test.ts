import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildView } from '../server/devices/view.ts';
import type { Config } from '../server/config/schema.ts';
import type { EntityState } from '../server/ha/client.ts';

const config: Config = {
  version: 3,
  rooms: [{ id: 'living', name: 'Living room', icon: 'sofa' }, { id: 'master', name: 'Bedroom', icon: 'bed' }],
  devices: [
    { id: 'couch', entity: 'light.demo_couch', type: 'light', name: 'Couch', room: 'living', audience: 'guest' },
    { id: 'tv', entity: 'media_player.demo_tv', type: 'tv', name: 'TV', room: 'living', audience: 'owner', limits: { maxVolume: 60 } },
    { id: 'bed', entity: 'light.demo_bed', type: 'light', name: 'Bed', room: 'master', audience: 'owner' },
  ],
  quickActions: [
    { id: 'movie', entity: 'scene.demo_movie', name: 'Movie', icon: 'film', audience: 'guest' },
    { id: 'night', entity: 'script.demo_night', name: 'Night', icon: 'moon', audience: 'owner' },
  ],
  welcome: { en: 'Hi', nl: 'Hoi' },
  pup: { enabled: true, guestChat: true },
};
const states = new Map<string, EntityState>([['light.demo_couch', { entity_id: 'light.demo_couch', state: 'on', attributes: { brightness: 255 } }]]);
const get = (id: string) => states.get(id);

test('guest view excludes owner devices, owner quick actions and empty rooms', () => {
  const v = buildView(config, get, 'guest', true);
  assert.equal(v.role, 'guest');
  assert.deepEqual(v.rooms.map(r => r.id), ['living']);
  assert.deepEqual(v.rooms[0].devices.map(d => d.id), ['couch']);
  assert.deepEqual(v.quickActions.map(q => q.id), ['movie']);
});
test('owner view has everything in room order', () => {
  const v = buildView(config, get, 'owner', true);
  assert.deepEqual(v.rooms.map(r => r.id), ['living', 'master']);
  assert.deepEqual(v.rooms[0].devices.map(d => d.id), ['couch', 'tv']);
  assert.equal(v.quickActions.length, 2);
});
test('missing entity shows as unavailable, not an error', () => {
  const v = buildView(config, get, 'owner', true);
  assert.equal(v.rooms[1].devices[0].available, false);
});
test('connected flag and pup block pass through', () => {
  const v = buildView(config, get, 'guest', false, { line: 'Woof', mood: 'happy', expression: 'smile', guestChatReady: false });
  assert.equal(v.connected, false);
  assert.deepEqual(v.pup, { enabled: true, guestChat: true, line: 'Woof', mood: 'happy', expression: 'smile', guestChatReady: false });
  assert.deepEqual(v.welcome, { en: 'Hi', nl: 'Hoi' });
});
test('quick actions never expose entity ids', () => {
  const v = buildView(config, get, 'owner', true);
  assert.equal(JSON.stringify(v.quickActions).includes('scene.'), false);
});

test('a room that shares heating shows the other room’s thermostat', () => {
  const c: Config = { ...config,
    rooms: [...config.rooms, { id: 'dining', name: 'Dining room', icon: 'table', heatFrom: 'living' }],
    devices: [...config.devices,
      { id: 'heat', entity: 'climate.demo_heat', type: 'climate', name: 'Heating', room: 'living', audience: 'guest' },
      { id: 'table', entity: 'light.demo_table', type: 'light', name: 'Table', room: 'dining', audience: 'guest' }],
  };
  const v = buildView(c, () => undefined, 'guest', true);
  assert.deepEqual(v.rooms.find(r => r.id === 'dining')!.devices.map(d => d.id), ['heat', 'table']);
  assert.deepEqual(v.rooms.find(r => r.id === 'living')!.devices.map(d => d.id), ['couch', 'heat']);
});
