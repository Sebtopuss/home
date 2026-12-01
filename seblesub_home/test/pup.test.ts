import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PupClient, PupUnavailable, PupThreads } from '../server/pup/client.ts';

type Call = { url: string; method: string; body: unknown; headers: Record<string, string> };
function fakeFetch(routes: Record<string, (body: unknown) => { status: number; json?: unknown }>) {
  const calls: Call[] = [];
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ url, method, body, headers: (init.headers ?? {}) as Record<string, string> });
    const route = routes[`${method} ${new URL(url).pathname}${new URL(url).search}`] ?? routes[`${method} ${new URL(url).pathname}`];
    const r = route ? route(body) : { status: 404 };
    return new Response(r.json === undefined ? null : JSON.stringify(r.json), { status: r.status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { fetcher, calls };
}

test('guest uses the companion endpoint with audience guest and the shared key', async () => {
  const f = fakeFetch({ 'POST /api/companion/chat': () => ({ status: 200, json: { reply: 'Woof! Hi guest.' } }) });
  const pup = new PupClient('http://pup:8099', f.fetcher, 'k3y');
  assert.deepEqual(await pup.chat('hello', 'guest', 't1'), { reply: 'Woof! Hi guest.' });
  assert.deepEqual(f.calls[0].body, { message: 'hello', audience: 'guest', thread: 't1' });
  assert.equal(f.calls[0].headers['x-companion-key'], 'k3y');
});
test('guest gets PupUnavailable when the companion endpoint is missing', async () => {
  const pup = new PupClient('http://pup:8099', fakeFetch({}).fetcher);
  await assert.rejects(pup.chat('hello', 'guest', 't1'), PupUnavailable);
  assert.equal(pup.guestChatReady, false);
});
test('owner falls back to Pup web chat on 404 and returns his latest reply', async () => {
  const f = fakeFetch({
    'POST /api/chat': () => ({ status: 200, json: { ok: true } }),
    'GET /api/chat?channel=web': () => ({ status: 200, json: [{ role: 'user', text: 'hello' }, { role: 'pup', text: 'Hi Seb!' }] }),
  });
  const pup = new PupClient('http://pup:8099', f.fetcher);
  assert.deepEqual(await pup.chat('hello', 'owner', 't1'), { reply: 'Hi Seb!' });
  assert.deepEqual(f.calls.find(c => c.url.endsWith('/api/chat'))!.body, { text: 'hello' });
});
test('a rejected companion key is logged once, guests get napping and the owner falls back to web chat', async () => {
  const f = fakeFetch({
    'GET /api/companion/chat': () => ({ status: 401 }),
    'POST /api/companion/chat': () => ({ status: 401 }),
    'POST /api/chat': () => ({ status: 200, json: { ok: true } }),
    'GET /api/chat?channel=web': () => ({ status: 200, json: [{ role: 'user', text: 'hello' }, { role: 'pup', text: 'Hi Seb!' }] }),
  });
  const pup = new PupClient('http://pup:8099', f.fetcher, 'wrong');
  const logs: string[] = []; pup.log = m => logs.push(m);
  assert.equal(await pup.probe(), false);
  await assert.rejects(pup.chat('hello', 'guest', 't1'), PupUnavailable);
  assert.deepEqual(await pup.chat('hello', 'owner', 't1'), { reply: 'Hi Seb!' });
  assert.equal(logs.length, 1);
  assert.match(logs[0], /pup_companion_key/);
  assert.equal(pup.keyRejected, true);
});
test('companion 200 marks guest chat ready', async () => {
  const f = fakeFetch({ 'GET /api/companion/chat': () => ({ status: 200, json: { ready: true } }) });
  const pup = new PupClient('http://pup:8099', f.fetcher);
  assert.equal(await pup.probe(), true);
  assert.equal(pup.guestChatReady, true);
});
test('server errors become PupUnavailable', async () => {
  const f = fakeFetch({ 'POST /api/companion/chat': () => ({ status: 500, json: { error: 'secret stack trace' } }) });
  await assert.rejects(new PupClient('http://pup:8099', f.fetcher).chat('x', 'guest', 't'), (e: Error) => e instanceof PupUnavailable && !e.message.includes('stack'));
});
test('threads keep the last 30 messages and survive reload', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'sh-')), 'threads.json');
  const t = new PupThreads(file);
  for (let i = 0; i < 40; i++) t.add('s1', i % 2 ? 'pup' : 'you', `m${i}`);
  assert.equal(t.get('s1').length, 30);
  assert.equal(new PupThreads(file).get('s1').at(-1)!.text, 'm39');
  assert.deepEqual(t.get('other'), []);
});
