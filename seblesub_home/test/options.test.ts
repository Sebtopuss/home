import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadOptions, isAllowedAddress } from '../server/options.ts';

const ok = { allowed_networks: ['192.168.1.0/24'], allowed_hosts: ['homeassistant.local:8098'], owner_password: 'correct horse' };

test('rejects empty networks', () => {
  assert.throws(() => loadOptions({ ...ok, allowed_networks: [] }), /allowed_networks/);
});
test('rejects public CIDR 8.8.8.0/24', () => {
  assert.throws(() => loadOptions({ ...ok, allowed_networks: ['8.8.8.0/24'] }), /private/);
});
test('rejects prefix wider than private range (10.0.0.0/7)', () => {
  assert.throws(() => loadOptions({ ...ok, allowed_networks: ['10.0.0.0/7'] }), /private/);
});
test('accepts 192.168.1.0/24', () => {
  const o = loadOptions(ok);
  assert.deepEqual(o.networks, [{ address: '192.168.1.0', prefix: 24 }]);
  assert.deepEqual(o.hosts, ['homeassistant.local:8098']);
});
test('rejects empty hosts', () => {
  assert.throws(() => loadOptions({ ...ok, allowed_hosts: [] }), /allowed_hosts/);
});
test('rejects password shorter than 8', () => {
  assert.throws(() => loadOptions({ ...ok, owner_password: 'short' }), /8 characters/);
});
test('isAllowedAddress matches inside subnet', () => {
  assert.equal(isAllowedAddress('192.168.1.87', loadOptions(ok).networks), true);
});
test('isAllowedAddress rejects outside subnet', () => {
  assert.equal(isAllowedAddress('192.168.2.1', loadOptions(ok).networks), false);
});
test('isAllowedAddress handles IPv4-mapped IPv6', () => {
  assert.equal(isAllowedAddress('::ffff:192.168.1.5', loadOptions(ok).networks), true);
});
test('isAllowedAddress rejects garbage', () => {
  assert.equal(isAllowedAddress('', loadOptions(ok).networks), false);
});
