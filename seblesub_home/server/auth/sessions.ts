import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { hashPassword, verifyPassword } from './password.ts';

const SESSION_MS = 12 * 3600_000;
const OWNER_MS = 30 * 60_000;
const MAX_TRIES = 5;
const LOCKOUT_MS = 15 * 60_000;
const MAX_SESSIONS = 2000;

interface Saved { csrf: string; expires: number; ownerUntil: number }

const digest = (id: string) => createHash('sha256').update(id).digest('hex');

export class Sessions {
  private sessions = new Map<string, Saved>();
  private tries = new Map<string, { count: number; until: number }>();
  private passwordHash: string;
  private file: string;
  private now: () => number;

  constructor(file: string, ownerPassword: string, now: () => number = Date.now) {
    this.file = file; this.now = now;
    this.passwordHash = hashPassword(ownerPassword);
    if (existsSync(file)) {
      try {
        for (const [k, v] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as Record<string, Saved>)) this.sessions.set(k, v);
      } catch { /* a damaged file just means everyone gets a fresh session */ }
    }
  }

  getOrCreate(cookie?: string): { id: string; csrf: string; created: boolean } {
    const now = this.now();
    if (cookie) {
      const saved = this.sessions.get(digest(cookie));
      if (saved && saved.expires > now) return { id: cookie, csrf: saved.csrf, created: false };
    }
    if (this.sessions.size >= MAX_SESSIONS) this.sweep(now);
    const id = randomBytes(24).toString('hex');
    const csrf = randomBytes(24).toString('hex');
    this.sessions.set(digest(id), { csrf, expires: now + SESSION_MS, ownerUntil: 0 });
    this.persist();
    return { id, csrf, created: true };
  }

  exists(id: string): boolean {
    const saved = this.sessions.get(digest(id));
    return !!saved && saved.expires > this.now();
  }

  checkCsrf(id: string, token: string): boolean {
    const saved = this.sessions.get(digest(id));
    if (!saved || saved.expires <= this.now() || typeof token !== 'string' || token.length !== saved.csrf.length) return false;
    return timingSafeEqual(Buffer.from(token), Buffer.from(saved.csrf));
  }

  isOwner(id: string): boolean {
    const saved = this.sessions.get(digest(id));
    return !!saved && saved.expires > this.now() && saved.ownerUntil > this.now();
  }

  unlock(id: string, ip: string, password: string): 'ok' | 'wrong' | 'locked' {
    const now = this.now();
    const t = this.tries.get(ip);
    if (t && t.until > now && t.count >= MAX_TRIES) return 'locked';
    const saved = this.sessions.get(digest(id));
    if (!saved || typeof password !== 'string' || password.length > 200 || !verifyPassword(password, this.passwordHash)) {
      const fresh = !t || t.until <= now;
      this.tries.set(ip, { count: fresh ? 1 : t!.count + 1, until: fresh ? now + LOCKOUT_MS : t!.until });
      return 'wrong';
    }
    this.tries.delete(ip);
    saved.ownerUntil = now + OWNER_MS;
    this.persist();
    return 'ok';
  }

  lock(id: string) {
    const saved = this.sessions.get(digest(id));
    if (saved) { saved.ownerUntil = 0; this.persist(); }
  }

  /** Stable per-session key for things like chat threads, without exposing the cookie. */
  key(id: string): string { return digest(id).slice(0, 32); }

  private sweep(now: number) {
    for (const [k, v] of this.sessions) if (v.expires <= now) this.sessions.delete(k);
  }

  private persist() {
    this.sweep(this.now());
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.sessions)), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}
