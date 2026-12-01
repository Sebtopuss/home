/**
 * Mirror mode (development only): runs the app against a snapshot of the real house, so the
 * screens can be checked with real names, real unavailable devices and real states.
 *   node --experimental-strip-types server/mirror.ts <snapshot dir> <import.json>
 * The snapshot dir holds states.json, entities.json (entity_registry/list_for_display) and
 * devices.json (device_registry/list). Nothing here talks to the real Home Assistant.
 */
import { readFileSync, mkdtempSync, writeFileSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Options } from './options.ts';
import { ConfigStore } from './config/store.ts';
import { Sessions } from './auth/sessions.ts';
import { HaClient, type EntityState } from './ha/client.ts';
import { startFakeHa } from './ha/fake.ts';
import { PupClient, PupThreads } from './pup/client.ts';
import { createApp } from './http/app.ts';
import { demoPupFetch } from './demo.ts';

const [dir, importFile] = process.argv.slice(2);
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const states = read('states.json') as EntityState[];
const entities = read('entities.json') as { ei: string; pl?: string; di?: string; ai?: string }[];
const devices = read('devices.json') as { id: string; area_id: string | null; connections?: [string, string][] }[];
const areas = read('areas.json') as { area_id: string; name: string }[];

const deviceArea = new Map(devices.map(d => [d.id, d.area_id]));
const entityAreas: Record<string, string> = {}, entityDevices: Record<string, string> = {}, entityPlatforms: Record<string, string> = {}, entityConfigEntries: Record<string, string> = {};
for (const e of entities) {
  const area = e.ai ?? (e.di ? deviceArea.get(e.di) : null);
  if (area) entityAreas[e.ei] = area;
  if (e.di) entityDevices[e.ei] = e.di;
  if (e.pl) entityPlatforms[e.ei] = e.pl;
  if (e.pl === 'music_assistant') entityConfigEntries[e.ei] = 'mirror-ma';
}
const deviceMacs = Object.fromEntries(devices.map(d => [d.id, (d.connections ?? []).filter(c => c[0] === 'mac').map(c => c[1])]).filter(([, m]) => (m as string[]).length));

const port = Number(process.env.PORT ?? 8101);
const dataDir = mkdtempSync(join(tmpdir(), 'seblesub-mirror-'));
copyFileSync(importFile, join(dataDir, 'import.json'));
writeFileSync(join(dataDir, 'x'), '');
const fake = await startFakeHa(states, { token: 'mirror', areas, entityAreas, entityDevices, entityPlatforms, entityConfigEntries, deviceMacs });
const options: Options = { networks: [], hosts: [`127.0.0.1:${port}`, `localhost:${port}`], ownerPassword: 'mirror-owner' };
const ha = new HaClient(fake.url, 'mirror');
const app = createApp({
  options, ha, publicDir: join(import.meta.dirname, '..', 'dist'), allowLoopback: true, wwwDir: join(dataDir, 'www'),
  store: new ConfigStore(dataDir, join(dataDir, 'import.json')),
  sessions: new Sessions(join(dataDir, 'sessions.json'), options.ownerPassword),
  pup: new PupClient('http://mirror-pup', demoPupFetch),
  threads: new PupThreads(join(dataDir, 'pup-threads.json')),
  fetchExternal: async () => { throw new Error('offline mirror'); },
});
ha.start();
app.listen(port, '127.0.0.1', () => console.log(`Mirror: http://127.0.0.1:${port}  (owner password: mirror-owner)`));
