import type { IncomingMessage } from 'node:http';
import { isAllowedAddress, type Options } from '../options.ts';

export type Check = { ok: true } | { ok: false; status: number; error: string };

export function clientIp(req: IncomingMessage): string {
  return (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}

/** LAN-only, exact Host (DNS-rebinding guard), same-origin only. */
export function checkRequest(req: IncomingMessage, opts: Options): Check {
  if (!isAllowedAddress(clientIp(req), opts.networks)) return { ok: false, status: 403, error: 'Connect to the home Wi-Fi.' };
  const host = req.headers.host;
  if (!host || !opts.hosts.includes(host)) return { ok: false, status: 403, error: 'Unrecognized address.' };
  const origin = req.headers.origin;
  if (origin !== undefined && origin !== `http://${host}`) return { ok: false, status: 403, error: 'Origin not allowed.' };
  if (req.headers['sec-fetch-site'] === 'cross-site') return { ok: false, status: 403, error: 'Cross-site requests are not allowed.' };
  return { ok: true };
}

export class RateLimiter {
  private windows = new Map<string, { count: number; until: number }>();
  private limit: number;
  private windowMs: number;
  private now: () => number;

  constructor(limit: number, windowMs: number, now: () => number = Date.now) {
    this.limit = limit; this.windowMs = windowMs; this.now = now;
  }

  hit(key: string): boolean {
    const now = this.now();
    const w = this.windows.get(key);
    if (!w || w.until < now) {
      this.windows.set(key, { count: 1, until: now + this.windowMs });
      if (this.windows.size > 5000) this.sweep(now);
      return true;
    }
    w.count++;
    return w.count <= this.limit;
  }

  private sweep(now: number) {
    for (const [k, w] of this.windows) if (w.until < now) this.windows.delete(k);
  }
}
