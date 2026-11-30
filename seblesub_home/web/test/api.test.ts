import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, ApiError } from '../src/api.ts';

type Call = { url: string; init?: RequestInit };
function fakeFetch(responses: Array<[number, unknown]>) {
  const calls: Call[] = [];
  const fetcher = async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    const [status, body] = responses.shift() ?? [500, { error: 'no more' }];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  };
  return { calls, fetcher };
}

test('sends csrf header on writes', async () => {
  const { calls, fetcher } = fakeFetch([[200, { csrf: 'c1', role: 'guest' }], [200, { ok: true }]]);
  const api = createApi(fetcher);
  await api.session();
  await api.action('lamp', 'toggle', true);
  const headers = calls[1].init!.headers as Record<string, string>;
  assert.equal(headers['x-csrf'], 'c1');
  assert.deepEqual(JSON.parse(calls[1].init!.body as string), { device: 'lamp', action: 'toggle', value: true });
});

test('retries once after csrf refresh', async () => {
  const { calls, fetcher } = fakeFetch([
    [200, { csrf: 'old', role: 'guest' }],
    [403, { error: 'Refresh the page and try again.' }],
    [200, { csrf: 'new', role: 'guest' }],
    [200, { ok: true }],
  ]);
  const api = createApi(fetcher);
  await api.session();
  await api.action('lamp', 'toggle', false);
  assert.equal(calls.length, 4);
  assert.equal((calls[3].init!.headers as Record<string, string>)['x-csrf'], 'new');
});

test('does not retry twice', async () => {
  const { calls, fetcher } = fakeFetch([
    [200, { csrf: 'a', role: 'guest' }],
    [403, { error: 'Refresh the page and try again.' }],
    [200, { csrf: 'b', role: 'guest' }],
    [403, { error: 'Refresh the page and try again.' }],
  ]);
  const api = createApi(fetcher);
  await api.session();
  await assert.rejects(api.action('lamp', 'toggle', true), (e: ApiError) => e.status === 403);
  assert.equal(calls.length, 4);
});

test('surfaces server error text', async () => {
  const { fetcher } = fakeFetch([[200, { csrf: 'c', role: 'guest' }], [400, { error: 'Choose 18–22 °C.' }]]);
  const api = createApi(fetcher);
  await api.session();
  await assert.rejects(api.action('heat', 'temperature', 30), (e: ApiError) => e.message === 'Choose 18–22 °C.' && e.status === 400);
});

test('network failure gets a friendly message', async () => {
  const api = createApi(async () => { throw new TypeError('Failed to fetch'); });
  await assert.rejects(api.session(), (e: ApiError) => /Wi-Fi/.test(e.message) && e.status === 0);
});
