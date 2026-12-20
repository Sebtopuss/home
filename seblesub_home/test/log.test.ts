import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stamp, timestampConsole } from '../server/log.ts';

test('stamp is a sortable local date and time', () => {
  assert.equal(stamp(new Date(2026, 0, 5, 7, 3, 9)), '2026-01-05 07:03:09');
  assert.equal(stamp(new Date(2026, 11, 20, 23, 41, 5)), '2026-12-20 23:41:05');
});

test('console lines get the time in front', () => {
  const saved = { log: console.log, warn: console.warn, error: console.error };
  const lines: unknown[][] = [];
  console.log = (...a: unknown[]) => lines.push(a);
  console.warn = (...a: unknown[]) => lines.push(a);
  try {
    timestampConsole(() => new Date(2026, 11, 20, 23, 41, 5));
    console.log('Connected to Home Assistant.');
    console.warn('careful', 2);
  } finally { Object.assign(console, saved); }
  assert.deepEqual(lines, [['2026-12-20 23:41:05', 'Connected to Home Assistant.'], ['2026-12-20 23:41:05', 'careful', 2]]);
});
