import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadOptions, type Options } from './options.ts';
import { ConfigStore } from './config/store.ts';
import { Sessions } from './auth/sessions.ts';
import { HaClient } from './ha/client.ts';
import { startFakeHa } from './ha/fake.ts';
import { PupClient, PupThreads } from './pup/client.ts';
import { createApp } from './http/app.ts';
import { timestampConsole } from './log.ts';
import { demoConfig, demoStates, demoPupFetch, demoRegistry, DEMO_AVATAR } from './demo.ts';

const demo = process.argv.includes('--demo');
const publicDir = process.env.SEBLESUB_PUBLIC ?? join(import.meta.dirname, '..', 'dist');

async function main() {
  if (!existsSync(join(publicDir, 'index.html'))) console.warn(`No built app in ${publicDir}; run the web build first.`);

  if (demo) {
    const port = Number(process.env.PORT ?? 8100);
    const dataDir = mkdtempSync(join(tmpdir(), 'seblesub-demo-'));
    writeFileSync(join(dataDir, 'import.json'), JSON.stringify(demoConfig()));
    const fake = await startFakeHa(demoStates(), { token: 'demo', ...demoRegistry() });
    mkdirSync(join(dataDir, 'www', 'pup-ai', 'demo'), { recursive: true });
    writeFileSync(join(dataDir, 'www', 'pup-ai', 'demo', 'idle.svg'), DEMO_AVATAR);
    const options: Options = { networks: [], hosts: [`127.0.0.1:${port}`, `localhost:${port}`], ownerPassword: 'demo-owner' };
    const ha = new HaClient(fake.url, 'demo');
    const app = createApp({
      options, ha, publicDir, allowLoopback: true, wwwDir: join(dataDir, 'www'),
      store: new ConfigStore(dataDir, join(dataDir, 'import.json')),
      sessions: new Sessions(join(dataDir, 'sessions.json'), options.ownerPassword),
      pup: new PupClient('http://demo-pup', demoPupFetch),
      threads: new PupThreads(join(dataDir, 'pup-threads.json')),
    });
    ha.start();
    app.listen(port, '127.0.0.1', () => console.log(`Seblesub Home demo: http://127.0.0.1:${port}  (owner password: demo-owner)`));
    return;
  }

  timestampConsole();
  const raw = JSON.parse(readFileSync('/data/options.json', 'utf8'));
  let options: Options;
  try { options = loadOptions(raw); } catch (error) { console.error(`Not starting: ${(error as Error).message}`); process.exit(1); }
  const token = process.env.SUPERVISOR_TOKEN;
  if (!token) { console.error('Not starting: no Supervisor token. Is homeassistant_api enabled?'); process.exit(1); }

  const ha = new HaClient('ws://supervisor/core/websocket', token);
  const app = createApp({
    options, ha, publicDir,
    store: new ConfigStore('/data', '/homeassistant/seblesub_home/import.json'),
    sessions: new Sessions('/data/sessions.json', options.ownerPassword),
    pup: new PupClient('http://local-pup-ai:8099', fetch, typeof raw.pup_companion_key === 'string' ? raw.pup_companion_key : ''),
    threads: new PupThreads('/data/pup-threads.json'),
  });
  let stopping = false;
  ha.addEventListener('connection', e => {
    if (stopping) return;
    console.log((e as CustomEvent<boolean>).detail ? 'Connected to Home Assistant.' : `Lost Home Assistant (${ha.lastCloseReason || 'unknown reason'}), retrying…`);
  });
  ha.start();
  app.listen(8099, '0.0.0.0', () => console.log('Seblesub Home listening on port 8099'));
  const stop = () => { stopping = true; console.log('Stopping.'); ha.stop(); app.close(); process.exit(0); };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

void main();
