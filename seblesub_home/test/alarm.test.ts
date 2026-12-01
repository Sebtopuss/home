import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Alarms, wakeCalls } from '../server/devices/alarm.ts';

const file = () => join(mkdtempSync(join(tmpdir(), 'sh-alarm-')), 'alarms.json');

test('alarms survive a restart and fire once', () => {
  const f = file(), now = 1_000_000_000;
  const a = new Alarms(f);
  assert.equal(a.set('g', 'automation.x', true, now + 3600_000, now).length, 1);
  const b = new Alarms(f);
  assert.equal(b.get('g')?.automationWasOn, true);
  assert.deepEqual(b.due(now + 1000), []);
  assert.deepEqual(b.due(now + 3600_000), [{ id: 'g', late: false, automationWasOn: true }]);
  b.done('g');
  assert.deepEqual(new Alarms(f).due(now + 7200_000), []);
});

test('times must be 5 minutes to 24 hours ahead', () => {
  const a = new Alarms(file()), now = 5_000_000;
  assert.throws(() => a.set('g', 'automation.x', true, now + 60_000, now), /5 minutes/);
  assert.throws(() => a.set('g', 'automation.x', true, now + 25 * 3600_000, now), /24 hours/);
  assert.throws(() => a.set('g', 'automation.x', true, 'tomorrow', now), /wake-up time/);
});

test('an automation that was off stays off', () => {
  const a = new Alarms(file()), now = 5_000_000;
  assert.deepEqual(a.set('g', 'automation.x', false, now + 3600_000, now), []);
  assert.deepEqual(a.cancel('g', 'automation.x'), []);
  assert.deepEqual(wakeCalls('automation.x', false, ['light.a'], false), [{ domain: 'light', service: 'turn_on', data: { entity_id: ['light.a'], brightness_pct: 40, transition: 300 } }]);
});

test('a very late alarm only restores the automation, no lights', () => {
  assert.deepEqual(wakeCalls('automation.x', true, ['light.a'], true), [{ domain: 'automation', service: 'turn_on', data: { entity_id: 'automation.x' } }]);
});

test('alarms of deleted devices are forgotten', () => {
  const a = new Alarms(file()), now = 5_000_000;
  a.set('g', 'automation.x', true, now + 3600_000, now);
  a.prune(new Set());
  assert.equal(a.get('g'), undefined);
});
