import type { MusicItem, Config, Session, ChatMessage, EntityRow, Backup, ViewModel } from './types.ts';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;
const OFFLINE = 'Can’t reach the house. Check you’re on the home Wi-Fi.';

export function createApi(fetcher: Fetcher = (u, i) => fetch(u, i)) {
  let csrf = '';

  async function raw<T>(method: string, url: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetcher(url, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? { 'x-csrf': csrf } : { 'content-type': 'application/json', 'x-csrf': csrf },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new ApiError(0, OFFLINE); }
    let data: Record<string, unknown> = {};
    try { data = await res.json(); } catch { /* empty or not JSON */ }
    if (!res.ok) throw new ApiError(res.status, typeof data.error === 'string' ? data.error : 'Something went wrong. Try again.');
    return data as T;
  }

  async function session(): Promise<Session> {
    const s = await raw<Session>('GET', '/api/session');
    csrf = s.csrf;
    return s;
  }

  /** Any request; a stale session gets refreshed once and the request is tried again. */
  async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
    try { return await raw<T>(method, url, body); }
    catch (e) {
      if (!(e instanceof ApiError) || e.status !== 403 || !/refresh/i.test(e.message)) throw e;
      await session();
      return raw<T>(method, url, body);
    }
  }

  return {
    session,
    action: (device: string, action: string, value?: unknown) => call<{ ok: true }>('POST', '/api/action', value === undefined ? { device, action } : { device, action, value }),
    pupThread: () => call<{ messages: ChatMessage[] }>('GET', '/api/pup/thread'),
    pupChat: (text: string) => call<{ reply: string }>('POST', '/api/pup/chat', { text }),
    unlock: (password: string) => call<{ role: 'owner' }>('POST', '/api/owner/unlock', { password }),
    lock: () => call<{ role: 'guest' }>('POST', '/api/owner/lock', {}),
    settings: () => call<{ config: Config; missing: string[] }>('GET', '/api/settings'),
    saveSettings: (config: Config) => call<{ config: Config }>('PUT', '/api/settings', { config }),
    entities: (q: string) => call<{ entities: EntityRow[] }>('GET', `/api/settings/entities?q=${encodeURIComponent(q)}`),
    backups: () => call<{ backups: Backup[] }>('GET', '/api/settings/backups'),
    restore: (version: number) => call<{ config: Config }>('POST', '/api/settings/restore', { version }),
    viewAsGuest: () => call<ViewModel>('GET', '/api/view?as=guest'),
    lighting: (room: string, entity: string, on: boolean) => call<{ ok: true }>('POST', '/api/lighting', { room, entity, on }),
    musicSearch: (q: string) => call<{ results: Record<string, MusicItem[]> }>('GET', `/api/music/search?q=${encodeURIComponent(q)}`),
    musicLibrary: (kind: string) => call<{ items: MusicItem[] }>('GET', `/api/music/library?kind=${encodeURIComponent(kind)}`),
    music: (body: { player: string; action: string; uri?: string; type?: string; value?: unknown }) => call<{ ok: true }>('POST', '/api/music', body),
    list: () => call<{ items: { uid: string; summary: string; done: boolean }[] }>('GET', '/api/list'),
    listAction: (body: Record<string, string>) => call<{ ok: true }>('POST', '/api/list', body),
  };
}

export type Api = ReturnType<typeof createApi>;
export const api = createApi();
