import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { validateConfig, defaultLimits, emptyConfig, ConfigError, type Config } from '../server/config/schema.ts';
import { ConfigStore, VersionConflict } from '../server/config/store.ts';

const base = (): Config => ({
  version: 1,
  rooms: [{ id: 'living', name: 'Living room', icon: 'sofa' }],
  devices: [{ id: 'couch', entity: 'light.demo_couch', type: 'light', name: 'Couch', room: 'living', audience: 'guest' }],
  quickActions: [{ id: 'movie', entity: 'scene.demo_movie', name: 'Movie', icon: 'film', audience: 'guest' }],
  welcome: { en: 'Welcome', nl: 'Welkom' },
  pup: { enabled: true, guestChat: true },
});
const tmp = () => mkdtempSync(join(tmpdir(), 'sh-'));

test('accepts a valid config', () => {
  assert.equal(validateConfig(base()).devices.length, 1);
});
test('rejects entity whose domain does not match type', () => {
  const c = base(); c.devices[0].entity = 'switch.demo_couch';
  assert.throws(() => validateConfig(c), ConfigError);
});
test('rejects device in unknown room', () => {
  const c = base(); c.devices[0].room = 'nowhere';
  assert.throws(() => validateConfig(c), /room/);
});
test('rejects duplicate ids', () => {
  const c = base(); c.devices.push({ ...c.devices[0] });
  assert.throws(() => validateConfig(c), /used twice/);
});
test('rejects climate limits outside 5–30', () => {
  const c = base();
  c.devices.push({ id: 'heat', entity: 'climate.demo', type: 'climate', name: 'Heating', room: 'living', audience: 'guest', limits: { minTemp: 4, maxTemp: 22 } });
  assert.throws(() => validateConfig(c), /temperature/);
});
test('rejects climate min above max', () => {
  const c = base();
  c.devices.push({ id: 'heat', entity: 'climate.demo', type: 'climate', name: 'Heating', room: 'living', audience: 'guest', limits: { minTemp: 23, maxTemp: 22 } });
  assert.throws(() => validateConfig(c), /temperature/);
});
test('rejects maxVolume > 100', () => {
  const c = base();
  c.devices.push({ id: 'tv', entity: 'media_player.demo_tv', type: 'tv', name: 'TV', room: 'living', audience: 'guest', limits: { maxVolume: 101 } });
  assert.throws(() => validateConfig(c), /volume/);
});
test('rejects ids not matching the id pattern', () => {
  const c = base(); c.devices[0].id = 'Bad Id';
  assert.throws(() => validateConfig(c), /id/);
});
test('rejects names longer than 40 characters', () => {
  const c = base(); c.devices[0].name = 'x'.repeat(41);
  assert.throws(() => validateConfig(c), /name/);
});
test('rejects unknown keys on a device', () => {
  const c = base(); (c.devices[0] as unknown as Record<string, unknown>).service = 'lock.unlock';
  assert.throws(() => validateConfig(c), /unknown/);
});
test('quick actions only accept scenes and scripts', () => {
  const c = base(); c.quickActions[0].entity = 'lock.front_door';
  assert.throws(() => validateConfig(c), ConfigError);
});
test('defaultLimits for climate is 18–22', () => {
  assert.deepEqual(defaultLimits('climate'), { minTemp: 18, maxTemp: 22 });
});
test('defaultLimits for media caps volume at 60', () => {
  assert.equal(defaultLimits('media')?.maxVolume, 60);
  assert.equal(defaultLimits('tv')?.maxVolume, 60);
});
test('missing limits get defaults filled in', () => {
  const c = base();
  c.devices.push({ id: 'heat', entity: 'climate.demo', type: 'climate', name: 'Heating', room: 'living', audience: 'guest' });
  assert.deepEqual(validateConfig(c).devices[1].limits, { minTemp: 18, maxTemp: 22 });
});

test('save bumps version', () => {
  const store = new ConfigStore(tmp());
  const first = store.load();
  const saved = store.save({ ...base(), version: first.version }, first.version);
  assert.equal(saved.version, first.version + 1);
  assert.equal(new ConfigStore(store.dir).load().version, saved.version);
});
test('save with stale version throws VersionConflict', () => {
  const store = new ConfigStore(tmp());
  const v = store.load().version;
  store.save(base(), v);
  assert.throws(() => store.save(base(), v), VersionConflict);
});
test('keeps only 10 backups', () => {
  const store = new ConfigStore(tmp());
  let v = store.load().version;
  for (let i = 0; i < 14; i++) v = store.save(base(), v).version;
  assert.equal(store.backups().length, 10);
  assert.equal(readdirSync(join(store.dir, 'backups')).length, 10);
});
test('restore brings back an older version as a new version', () => {
  const store = new ConfigStore(tmp());
  let v = store.load().version;
  v = store.save(base(), v).version;
  const changed = base(); changed.welcome.en = 'Changed';
  v = store.save(changed, v).version;
  const older = store.backups().find(b => b.version === v - 1)!;
  const restored = store.restore(older.version);
  assert.equal(restored.welcome.en, 'Welcome');
  assert.equal(restored.version, v + 1);
});
test('onChange fires after save', () => {
  const store = new ConfigStore(tmp());
  let seen = 0; store.onChange(() => seen++);
  store.save(base(), store.load().version);
  assert.equal(seen, 1);
});
test('load imports importPath once when no config exists', () => {
  const dir = tmp(), importFile = join(tmp(), 'import.json');
  writeFileSync(importFile, JSON.stringify(base()));
  const store = new ConfigStore(dir, importFile);
  assert.equal(store.load().devices[0].id, 'couch');
  assert.ok(existsSync(join(dir, 'config.json')));
  writeFileSync(importFile, JSON.stringify({ ...base(), devices: [] }));
  assert.equal(new ConfigStore(dir, importFile).load().devices.length, 1);
});
test('invalid import file gives empty default config without throwing', () => {
  const importFile = join(tmp(), 'import.json');
  writeFileSync(importFile, '{"rooms": "nope"}');
  const warnings: string[] = [];
  const store = new ConfigStore(tmp(), importFile, m => warnings.push(m));
  assert.deepEqual(store.load().devices, emptyConfig().devices);
  assert.equal(warnings.length, 1);
});
test('a room and a device may share an id', () => {
  const c = base(); c.devices[0].id = 'living';
  assert.equal(validateConfig(c).devices[0].id, 'living');
});
test('a device and a quick action may not share an id', () => {
  const c = base(); c.quickActions[0].id = 'couch';
  assert.throws(() => validateConfig(c), /used twice/);
});

test('a changed import file adds only devices never imported before', () => {
  const dir = tmp(), importFile = join(tmp(), 'import.json');
  writeFileSync(importFile, JSON.stringify(base()));
  const first = new ConfigStore(dir, importFile).load();
  // Owner deletes the couch light, then the import file gains a guest room and a printer.
  new ConfigStore(dir, importFile).save({ ...first, devices: [] }, first.version);
  const next = { ...base(), rooms: [...base().rooms, { id: 'guest', name: 'Guest room', icon: 'bed' }, { id: 'unused', name: 'Unused', icon: 'bed' }],
    devices: [...base().devices, { id: 'printer', entity: 'sensor.p_print_status', type: 'printer' as const, name: '3D printer', room: 'guest', audience: 'guest' as const }] };
  writeFileSync(importFile, JSON.stringify(next));
  const warnings: string[] = [];
  const merged = new ConfigStore(dir, importFile, m => warnings.push(m)).load();
  assert.deepEqual(merged.devices.map(d => d.id), ['printer'], 'the deleted couch light stays deleted');
  assert.deepEqual(merged.rooms.map(r => r.id), ['living', 'guest'], 'only rooms the new devices need');
  assert.equal(warnings.length, 1);
  assert.equal(new ConfigStore(dir, importFile).load().version, merged.version, 'same file is not merged twice');
});
test('merge skips devices whose entity is already configured', () => {
  const dir = tmp(), importFile = join(tmp(), 'import.json');
  writeFileSync(importFile, JSON.stringify(base()));
  new ConfigStore(dir, importFile).load();
  writeFileSync(importFile, JSON.stringify({ ...base(), devices: [{ ...base().devices[0], id: 'couch-2' }] }));
  assert.deepEqual(new ConfigStore(dir, importFile).load().devices.map(d => d.id), ['couch']);
});

test('shared heating must point at another existing room', () => {
  const c = base();
  c.rooms.push({ id: 'dining', name: 'Dining', icon: 'table', heatFrom: c.rooms[0].id });
  assert.equal(validateConfig(c).rooms.at(-1)!.heatFrom, c.rooms[0].id);
  assert.throws(() => validateConfig({ ...c, rooms: [...c.rooms.slice(0, -1), { id: 'dining', name: 'Dining', icon: 'table', heatFrom: 'nowhere' }] }), ConfigError);
  assert.throws(() => validateConfig({ ...c, rooms: [...c.rooms.slice(0, -1), { id: 'dining', name: 'Dining', icon: 'table', heatFrom: 'dining' }] }), ConfigError);
});

test('import file can set shared heating on an existing room once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sh-heat-'));
  const imp = join(dir, 'import.json');
  const c = base();
  c.rooms.push({ id: 'dining', name: 'Dining', icon: 'table' });
  writeFileSync(imp, JSON.stringify(c));
  new ConfigStore(join(dir, 'data'), imp).get();
  c.rooms[c.rooms.length - 1] = { id: 'dining', name: 'Dining', icon: 'table', heatFrom: c.rooms[0].id };
  writeFileSync(imp, JSON.stringify(c));
  const s = new ConfigStore(join(dir, 'data'), imp, () => {});
  assert.equal(s.get().rooms.find(r => r.id === 'dining')!.heatFrom, c.rooms[0].id);
});

test('import file can rename an existing room once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sh-name-'));
  const imp = join(dir, 'import.json');
  const c = base();
  c.rooms.push({ id: 'washroom', name: 'Washroom', icon: 'drop' });
  writeFileSync(imp, JSON.stringify(c));
  new ConfigStore(join(dir, 'data'), imp).get();
  c.rooms[c.rooms.length - 1] = { id: 'washroom', name: 'Bathroom', icon: 'drop' };
  writeFileSync(imp, JSON.stringify(c));
  assert.equal(new ConfigStore(join(dir, 'data'), imp, () => {}).get().rooms.find(r => r.id === 'washroom')!.name, 'Bathroom');
});

test('import file can move an existing device to another room once', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sh-move-'));
  const imp = join(dir, 'import.json');
  const c = base();
  writeFileSync(imp, JSON.stringify(c));
  new ConfigStore(join(dir, 'data'), imp).get();
  const d = c.devices[0];
  c.rooms.push({ id: 'upstairs', name: '2nd floor hallway', icon: 'stairs' });
  c.devices[0] = { ...d, room: 'upstairs' };
  writeFileSync(imp, JSON.stringify(c));
  const s = new ConfigStore(join(dir, 'data'), imp, () => {});
  assert.equal(s.get().devices.find(x => x.id === d.id)!.room, 'upstairs');
  assert.ok(s.get().rooms.some(r => r.id === 'upstairs'));
});

test('a room the import file moves every device out of is removed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sh-empty-'));
  const imp = join(dir, 'import.json');
  const c = base();
  c.rooms.push({ id: 'kitchen', name: 'Kitchen', icon: 'cooking' });
  writeFileSync(imp, JSON.stringify(c));
  new ConfigStore(join(dir, 'data'), imp).get();
  writeFileSync(imp, JSON.stringify({ ...c, rooms: [{ id: 'kitchen', name: 'Kitchen', icon: 'cooking' }], devices: [{ ...c.devices[0], room: 'kitchen' }] }));
  const s = new ConfigStore(join(dir, 'data'), imp, () => {});
  assert.deepEqual(s.get().rooms.map(r => r.id), ['kitchen']);
  assert.equal(s.get().devices[0].room, 'kitchen');
});
