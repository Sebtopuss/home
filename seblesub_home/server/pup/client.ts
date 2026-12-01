/**
 * Talks to the Pup AI add-on over Home Assistant's internal network.
 * Guests only ever reach Pup's guest-safe companion endpoint; the owner falls back to
 * Pup's own web chat until that endpoint exists. Phones never talk to Pup directly.
 */
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import type { Audience } from '../config/schema.ts';

export class PupUnavailable extends Error {
  constructor(message = 'Pup is napping. Chat comes back soon.') { super(message); }
}

export class PupClient {
  guestChatReady = false;
  /** How long to wait for Pup's reply, and how often to look. */
  replyWaitMs = 90_000;
  pollMs = 1500;
  private base: string;
  private fetcher: typeof fetch;
  private secret: string;

  constructor(baseUrl = 'http://local-pup-ai:8099', fetcher: typeof fetch = fetch, secret = '') {
    this.base = baseUrl.replace(/\/$/, ''); this.fetcher = fetcher; this.secret = secret;
  }

  private async send(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
    try {
      return await this.fetcher(this.base + path, {
        method: init.method ?? 'GET',
        headers: { 'content-type': 'application/json', ...(this.secret ? { 'x-companion-key': this.secret } : {}) },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        signal: AbortSignal.timeout(init.method === 'POST' ? 90_000 : 30_000),
        redirect: 'error',
      });
    } catch {
      throw new PupUnavailable();
    }
  }

  /** Set when Pup AI answers 401: the companion keys of the two add-ons don't match. */
  keyRejected = false;
  log: (msg: string) => void = msg => console.warn(msg);

  private rejected() {
    if (!this.keyRejected) this.log(this.secret
      ? 'Pup AI rejected the companion key. Make the pup_companion_key option match Pup AI\'s companion_key option.'
      : 'Pup AI needs a companion key. Copy Pup AI\'s companion_key option into this add-on\'s pup_companion_key option.');
    this.keyRejected = true; this.guestChatReady = false;
  }

  /** Checks whether Pup has the guest-safe endpoint yet. */
  async probe(): Promise<boolean> {
    try {
      const r = await this.send('/api/companion/chat');
      if (r.status === 401 || r.status === 403) { this.rejected(); return false; }
      this.keyRejected = false;
      this.guestChatReady = r.ok;
    } catch { this.guestChatReady = false; }
    return this.guestChatReady;
  }

  async chat(text: string, audience: Audience, thread: string): Promise<{ reply: string }> {
    const r = await this.send('/api/companion/chat', { method: 'POST', body: { message: text, audience, thread } });
    if (r.status === 401 || r.status === 403) {
      this.rejected();
      if (audience === 'guest') throw new PupUnavailable();
      return this.ownerFallback(text);
    }
    if (r.status === 404 || r.status === 405) {
      this.guestChatReady = false;
      if (audience === 'guest') throw new PupUnavailable();
      return this.ownerFallback(text);
    }
    if (!r.ok) throw new PupUnavailable();
    this.guestChatReady = true;
    const data = await r.json().catch(() => null) as { reply?: unknown } | null;
    if (typeof data?.reply !== 'string' || !data.reply.trim()) throw new PupUnavailable();
    return { reply: data.reply.slice(0, 2000) };
  }

  /** Pup's own web chat answers asynchronously: keep checking its history until our message has a reply. */
  private async ownerFallback(text: string): Promise<{ reply: string }> {
    const posted = await this.send('/api/chat', { method: 'POST', body: { text } });
    if (!posted.ok) throw new PupUnavailable();
    const deadline = Date.now() + this.replyWaitMs;
    for (;;) {
      const history = await this.send('/api/chat?channel=web');
      const list = history.ok ? await history.json().catch(() => []) as { role?: string; text?: string }[] : [];
      if (Array.isArray(list)) {
        const mine = list.map(m => m.role === 'user' && m.text?.trim() === text.trim()).lastIndexOf(true);
        const reply = mine >= 0 ? list.slice(mine + 1).find(m => m.role !== 'user' && typeof m.text === 'string' && m.text.trim()) : undefined;
        if (reply?.text) return { reply: reply.text.slice(0, 2000) };
      }
      if (Date.now() + this.pollMs > deadline) throw new PupUnavailable('Pup heard you but is still thinking. Check back in a moment.');
      await new Promise(r => setTimeout(r, this.pollMs));
    }
  }
}

export interface ChatMessage { from: 'you' | 'pup'; text: string; at: number }

/** Per-session chat threads, last 30 messages each, kept across restarts. */
export class PupThreads {
  private threads = new Map<string, ChatMessage[]>();
  private file: string;

  constructor(file: string) {
    this.file = file;
    if (existsSync(file)) {
      try { for (const [k, v] of Object.entries(JSON.parse(readFileSync(file, 'utf8')))) this.threads.set(k, v as ChatMessage[]); } catch { /* start fresh */ }
    }
  }

  get(key: string): ChatMessage[] { return this.threads.get(key) ?? []; }

  add(key: string, from: ChatMessage['from'], text: string) {
    const list = [...this.get(key), { from, text, at: Date.now() }].slice(-30);
    this.threads.set(key, list);
    if (this.threads.size > 500) this.threads.delete(this.threads.keys().next().value!);
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.threads)), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}
