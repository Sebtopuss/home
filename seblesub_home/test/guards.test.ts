import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { IncomingMessage } from 'node:http';
import { checkRequest, RateLimiter } from '../server/http/guards.ts';
import { loadOptions } from '../server/options.ts';

const options = loadOptions({ allowed_networks: ['192.168.1.0/24'], allowed_hosts: ['homeassistant.local:8098'], owner_password: 'correct horse' });
const req = (ip: string, headers: Record<string, string>) => ({ socket: { remoteAddress: ip }, headers } as unknown as IncomingMessage);
const good = { host: 'homeassistant.local:8098' };

test('accepts a phone on the home network', () => {
  assert.deepEqual(checkRequest(req('192.168.1.20', good), options), { ok: true });
});
test('rejects an address outside the home network', () => {
  assert.deepEqual(checkRequest(req('10.0.0.5', good), options), { ok: false, status: 403, error: 'Connect to the home Wi-Fi.' });
});
test('rejects an unknown Host header', () => {
  assert.deepEqual(checkRequest(req('192.168.1.20', { host: 'evil.example:8098' }), options), { ok: false, status: 403, error: 'Unrecognized address.' });
});
test('rejects a foreign Origin', () => {
  assert.deepEqual(checkRequest(req('192.168.1.20', { ...good, origin: 'http://evil.example' }), options), { ok: false, status: 403, error: 'Origin not allowed.' });
});
test('accepts a matching Origin', () => {
  assert.deepEqual(checkRequest(req('192.168.1.20', { ...good, origin: 'http://homeassistant.local:8098' }), options), { ok: true });
});
test('rejects cross-site fetch metadata', () => {
  assert.deepEqual(checkRequest(req('192.168.1.20', { ...good, 'sec-fetch-site': 'cross-site' }), options), { ok: false, status: 403, error: 'Cross-site requests are not allowed.' });
});
test('rate limiter blocks the 181st hit in a minute', () => {
  let now = 0; const limiter = new RateLimiter(180, 60_000, () => now);
  for (let i = 0; i < 180; i++) assert.equal(limiter.hit('ip'), true);
  assert.equal(limiter.hit('ip'), false);
  now = 60_001;
  assert.equal(limiter.hit('ip'), true);
});
