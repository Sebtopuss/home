/**
 * One WebSocket connection to Home Assistant, shared by every phone.
 * Subscribes only to the entities in the settings and keeps a cache of their state.
 */
export interface EntityState { entity_id: string; state: string; attributes: Record<string, unknown> }
export interface EntityInfo { entity_id: string; name: string; area: string | null; domain: string; device_id?: string | null; macs?: string[]; device_class?: string | null; unit?: string | null; platform?: string | null; area_id?: string | null; config_entry_id?: string | null }

type Pending = { resolve: (v: unknown) => void; reject: (e: Error) => void; timer: NodeJS.Timeout };

export class HaClient extends EventTarget {
  connected = false;
  /** Why the last connection ended, for the log: a WebSocket close code, or that HA stopped answering. */
  lastCloseReason = '';
  private ws: WebSocket | null = null;
  private nextId = 1;
  private pending = new Map<number, Pending>();
  private cache = new Map<string, EntityState>();
  private watched: string[] = [];
  private subId: number | null = null;
  private stopped = true;
  private delay: number;
  private minDelay: number;
  private retryTimer: NodeJS.Timeout | null = null;
  private authTimer: NodeJS.Timeout | null = null;
  private heartbeat: NodeJS.Timeout | null = null;
  private heartbeatMs: number;
  private pongTimeoutMs: number;
  private authTimeoutMs: number;
  private url: string;
  private token: string;

  /**
   * heartbeatMs: how often to ping HA once logged in; pongTimeoutMs: how long a ping may go unanswered
   * before the connection counts as dead; authTimeoutMs: how long the login may take. A connection
   * can hang without ever closing (Wi-Fi blip, HA restart behind the Supervisor proxy), and without
   * these the app would keep showing stale states until something else broke the socket.
   */
  constructor(url: string, token: string, opts: { minDelayMs?: number; heartbeatMs?: number; pongTimeoutMs?: number; authTimeoutMs?: number } = {}) {
    super();
    this.url = url; this.token = token;
    this.minDelay = opts.minDelayMs ?? 1000;
    this.delay = this.minDelay;
    this.heartbeatMs = opts.heartbeatMs ?? 30_000;
    this.pongTimeoutMs = opts.pongTimeoutMs ?? 10_000;
    this.authTimeoutMs = opts.authTimeoutMs ?? 15_000;
  }

  start() { this.stopped = false; this.connect(); }

  stop() {
    this.stopped = true;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.stopTimers();
    const ws = this.ws;
    this.ws = null;
    try { ws?.close(); } catch { /* already closed */ }
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject(new Error('Home Assistant is offline.')); }
    this.pending.clear();
    this.setConnected(false);
  }

  get(entityId: string): EntityState | undefined { return this.cache.get(entityId); }

  watch(entityIds: string[]) {
    const next = [...new Set(entityIds)].sort();
    if (next.join() === this.watched.join()) return;
    this.watched = next;
    for (const id of [...this.cache.keys()]) if (!next.includes(id)) this.cache.delete(id);
    if (this.connected) void this.subscribe();
  }

  async callService(domain: string, service: string, data: Record<string, unknown>): Promise<void> {
    const { entity_id, ...serviceData } = data;
    try {
      await this.request({ type: 'call_service', domain, service, service_data: serviceData, ...(entity_id ? { target: { entity_id } } : {}) }, domain === 'script' ? 20_000 : 10_000);
    } catch (error) {
      if ((error as Error).message.includes('offline')) throw error;
      throw new Error('Home Assistant did not respond or refused the request.');
    }
  }

  /** What refers to an entity (automations, scripts, scenes …), from HA's own search. */
  async related(entityId: string): Promise<Record<string, string[]>> {
    const r = await this.request({ type: 'search/related', item_type: 'entity', item_id: entityId }) as Record<string, unknown> | null;
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(r ?? {})) if (Array.isArray(v)) out[k] = v.filter((x): x is string => typeof x === 'string');
    return out;
  }

  /** A service call that returns data (todo.get_items, music_assistant.search …). */
  async callServiceResponse(domain: string, service: string, data: Record<string, unknown>, timeoutMs = 10_000): Promise<unknown> {
    const { entity_id, ...serviceData } = data;
    try {
      const r = await this.request({ type: 'call_service', domain, service, service_data: serviceData, return_response: true, ...(entity_id ? { target: { entity_id } } : {}) }, timeoutMs) as { response?: unknown } | null;
      return r?.response ?? null;
    } catch (error) {
      if ((error as Error).message.includes('offline')) throw error;
      throw new Error('Home Assistant did not respond or refused the request.');
    }
  }

  /** GET a Home Assistant path (only /api/… image proxies are used) with the server-side token. */
  async fetchPath(path: string, signal?: AbortSignal): Promise<Response> {
    if (!path.startsWith('/api/')) throw new Error('Only Home Assistant API paths can be fetched.');
    const base = this.url.replace(/^ws/, 'http').replace(/\/(api\/)?websocket$/, '');
    return fetch(base + path, { headers: { authorization: `Bearer ${this.token}` }, signal, redirect: 'error' });
  }

  async listEntities(): Promise<EntityInfo[]> {
    const [entities, devices, areas, states] = await Promise.all([
      this.request({ type: 'config/entity_registry/list' }),
      this.request({ type: 'config/device_registry/list' }),
      this.request({ type: 'config/area_registry/list' }),
      this.request({ type: 'get_states' }),
    ]) as [
      { entity_id: string; name: string | null; original_name: string | null; platform?: string | null; config_entry_id?: string | null; device_id: string | null; area_id: string | null; disabled_by: string | null; hidden_by: string | null }[],
      { id: string; area_id: string | null; name_by_user: string | null; name: string | null; connections?: [string, string][] }[],
      { area_id: string; name: string }[],
      EntityState[],
    ];
    const areaName = new Map(areas.map(a => [a.area_id, a.name]));
    const deviceArea = new Map(devices.map(d => [d.id, d.area_id]));
    const deviceMacs = new Map(devices.map(d => [d.id, (d.connections ?? []).filter(c => c[0] === 'mac').map(c => String(c[1]).toLowerCase())]));
    const stateOf = new Map(states.map(s => [s.entity_id, s]));
    const extra = (id: string) => { const a = stateOf.get(id)?.attributes ?? {}; return { device_class: typeof a.device_class === 'string' ? a.device_class : null, unit: typeof a.unit_of_measurement === 'string' ? a.unit_of_measurement : null }; };
    const friendly = new Map(states.map(s => [s.entity_id, typeof s.attributes.friendly_name === 'string' ? s.attributes.friendly_name : null]));
    const registered = new Set(entities.map(e => e.entity_id));
    const rows: EntityInfo[] = entities.filter(e => !e.disabled_by).map(e => {
      const areaId = e.area_id ?? (e.device_id ? deviceArea.get(e.device_id) ?? null : null);
      const macs = e.device_id ? deviceMacs.get(e.device_id) ?? [] : [];
      return { entity_id: e.entity_id, name: friendly.get(e.entity_id) ?? e.name ?? e.original_name ?? e.entity_id, area: areaId ? areaName.get(areaId) ?? null : null, ...(areaId ? { area_id: areaId } : {}), domain: e.entity_id.split('.')[0], device_id: e.device_id, ...(e.platform ? { platform: e.platform } : {}), ...(e.config_entry_id ? { config_entry_id: e.config_entry_id } : {}), ...(macs.length ? { macs } : {}), ...extra(e.entity_id) };
    });
    for (const s of states) if (!registered.has(s.entity_id)) rows.push({ entity_id: s.entity_id, name: friendly.get(s.entity_id) ?? s.entity_id, area: null, domain: s.entity_id.split('.')[0], ...extra(s.entity_id) });
    return rows.sort((a, b) => a.entity_id.localeCompare(b.entity_id));
  }

  private request(message: Record<string, unknown>, timeoutMs = 10_000): Promise<unknown> {
    if (!this.connected || !this.ws) return Promise.reject(new Error('Home Assistant is offline.'));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('timeout')); }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.ws!.send(JSON.stringify({ ...message, id }));
    });
  }

  private connect() {
    if (this.stopped) return;
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { this.scheduleRetry(); return; }
    this.ws = ws;
    this.authTimer = setTimeout(() => {
      if (this.ws === ws && !this.connected) { console.warn('Home Assistant did not finish the login in time; retrying.'); this.drop(ws, 'login timed out'); }
    }, this.authTimeoutMs);
    this.authTimer.unref?.();
    ws.addEventListener('message', ev => this.onMessage(ws, String(ev.data)));
    ws.addEventListener('close', ev => this.onClose(ws, `close code ${ev.code}${ev.reason ? `, ${ev.reason}` : ''}`));
    ws.addEventListener('error', () => { /* close follows */ });
  }

  /** Give up on a socket that hangs: don't wait for a close handshake that may never come. */
  private drop(ws: WebSocket, reason: string) {
    try { ws.close(); } catch { /* already closing */ }
    this.onClose(ws, reason);
  }

  private stopTimers() {
    if (this.authTimer) { clearTimeout(this.authTimer); this.authTimer = null; }
    if (this.heartbeat) { clearInterval(this.heartbeat); this.heartbeat = null; }
  }

  private startHeartbeat(ws: WebSocket) {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = setInterval(() => {
      if (this.ws !== ws || !this.connected) return;
      this.request({ type: 'ping' }, this.pongTimeoutMs).catch(() => {
        if (this.ws !== ws) return; // already closed for another reason
        this.drop(ws, 'stopped answering pings');
      });
    }, this.heartbeatMs);
    this.heartbeat.unref?.();
  }

  private onClose(ws: WebSocket, reason: string) {
    if (this.ws !== ws) return;
    this.ws = null;
    this.lastCloseReason = reason;
    this.stopTimers();
    this.subId = null;
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject(new Error('Home Assistant is offline.')); }
    this.pending.clear();
    this.setConnected(false);
    this.scheduleRetry();
  }

  private scheduleRetry() {
    if (this.stopped) return;
    this.retryTimer = setTimeout(() => this.connect(), this.delay);
    this.delay = Math.min(this.delay * 2, 30_000);
  }

  private onMessage(ws: WebSocket, raw: string) {
    let m: { type: string; id?: number; success?: boolean; result?: unknown; error?: { message?: string }; event?: Record<string, unknown> };
    try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'auth_required') { ws.send(JSON.stringify({ type: 'auth', access_token: this.token })); return; }
    if (m.type === 'auth_invalid') { console.error('Home Assistant rejected the add-on token.'); ws.close(); return; }
    if (m.type === 'auth_ok') {
      if (this.ws !== ws) return;
      if (this.authTimer) { clearTimeout(this.authTimer); this.authTimer = null; }
      this.delay = this.minDelay;
      this.setConnected(true);
      this.startHeartbeat(ws);
      void this.subscribe();
      return;
    }
    if ((m.type === 'result' || m.type === 'pong') && m.id !== undefined) {
      if (m.type === 'pong') m.success = true;
      const p = this.pending.get(m.id); if (!p) return;
      clearTimeout(p.timer); this.pending.delete(m.id);
      if (m.success) p.resolve(m.result); else p.reject(new Error(m.error?.message ?? 'failed'));
      return;
    }
    if (m.type === 'event' && m.id === this.subId && m.event) this.applyEvent(m.event);
  }

  private async subscribe() {
    const old = this.subId;
    this.subId = null;
    if (old !== null) this.request({ type: 'unsubscribe_events', subscription: old }).catch(() => undefined);
    if (!this.watched.length) return;
    this.subId = this.nextId; // request() uses this id; HA tags subscription events with it
    try { await this.request({ type: 'subscribe_entities', entity_ids: this.watched }); } catch { /* reconnect re-subscribes */ }
  }

  private applyEvent(ev: Record<string, unknown>) {
    const added = ev.a as Record<string, { s: string; a: Record<string, unknown> }> | undefined;
    const changed = ev.c as Record<string, { '+'?: { s?: string; a?: Record<string, unknown> }; '-'?: { a?: string[] } }> | undefined;
    const removed = ev.r as string[] | undefined;
    if (added) for (const [id, v] of Object.entries(added)) this.put({ entity_id: id, state: v.s, attributes: v.a ?? {} });
    if (changed) for (const [id, diff] of Object.entries(changed)) {
      const cur = this.cache.get(id); if (!cur) continue;
      const attributes = { ...cur.attributes, ...(diff['+']?.a ?? {}) };
      for (const k of diff['-']?.a ?? []) delete attributes[k];
      this.put({ entity_id: id, state: diff['+']?.s ?? cur.state, attributes });
    }
    if (removed) for (const id of removed) {
      if (this.cache.delete(id)) this.dispatchEvent(new CustomEvent('state', { detail: { entity_id: id, state: 'unavailable', attributes: {} } }));
    }
  }

  private put(s: EntityState) {
    if (!this.watched.includes(s.entity_id)) return;
    this.cache.set(s.entity_id, s);
    this.dispatchEvent(new CustomEvent('state', { detail: s }));
  }

  private setConnected(v: boolean) {
    if (this.connected === v) return;
    this.connected = v;
    this.dispatchEvent(new CustomEvent('connection', { detail: v }));
  }
}
