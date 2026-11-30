import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Sessions } from '../server/auth/sessions.ts';
import { hashPassword, verifyPassword } from '../server/auth/password.ts';

const file = () => join(mkdtempSync(join(tmpdir(), 'sh-')), 'sessions.json');
const PW = 'correct horse';

test('password hash verifies the right password only', () => {
  const h = hashPassword(PW);
  assert.equal(verifyPassword(PW, h), true);
  assert.equal(verifyPassword('wrong one', h), false);
  assert.notEqual(hashPassword(PW), h);
});
test('new session gets a csrf token; same cookie returns same session', () => {
  const s = new Sessions(file(), PW);
  const a = s.getOrCreate();
  assert.equal(a.created, true);
  const b = s.getOrCreate(a.id);
  assert.equal(b.created, false);
  assert.equal(b.csrf, a.csrf);
});
test('csrf mismatch is rejected', () => {
  const s = new Sessions(file(), PW);
  const a = s.getOrCreate();
  assert.equal(s.checkCsrf(a.id, a.csrf), true);
  assert.equal(s.checkCsrf(a.id, 'x'.repeat(a.csrf.length)), false);
  assert.equal(s.checkCsrf('unknown', a.csrf), false);
});
test('unlock with the right password makes the session owner', () => {
  const s = new Sessions(file(), PW);
  const a = s.getOrCreate();
  assert.equal(s.isOwner(a.id), false);
  assert.equal(s.unlock(a.id, '192.168.1.2', PW), 'ok');
  assert.equal(s.isOwner(a.id), true);
});
test('owner expires after 30 minutes', () => {
  let now = 1_000_000; const s = new Sessions(file(), PW, () => now);
  const a = s.getOrCreate();
  s.unlock(a.id, 'ip', PW);
  now += 30 * 60_000 + 1;
  assert.equal(s.isOwner(a.id), false);
});
test('6th try within 15 minutes is locked even with the right password', () => {
  let now = 0; const s = new Sessions(file(), PW, () => now);
  const a = s.getOrCreate();
  for (let i = 0; i < 5; i++) assert.equal(s.unlock(a.id, 'ip', 'nope nope'), 'wrong');
  assert.equal(s.unlock(a.id, 'ip', PW), 'locked');
  now += 15 * 60_000 + 1;
  assert.equal(s.unlock(a.id, 'ip', PW), 'ok');
});
test('lock() ends owner mode', () => {
  const s = new Sessions(file(), PW);
  const a = s.getOrCreate(); s.unlock(a.id, 'ip', PW); s.lock(a.id);
  assert.equal(s.isOwner(a.id), false);
});
test('sessions survive reload from file and ids are stored hashed', () => {
  const f = file();
  const s = new Sessions(f, PW);
  const a = s.getOrCreate(); s.unlock(a.id, 'ip', PW);
  assert.equal(readFileSync(f, 'utf8').includes(a.id), false);
  const again = new Sessions(f, PW);
  assert.equal(again.getOrCreate(a.id).created, false);
  assert.equal(again.isOwner(a.id), true);
});
test('sessions expire after 12 hours', () => {
  let now = 0; const s = new Sessions(file(), PW, () => now);
  const a = s.getOrCreate();
  now += 12 * 3600_000 + 1;
  assert.equal(s.getOrCreate(a.id).created, true);
});
