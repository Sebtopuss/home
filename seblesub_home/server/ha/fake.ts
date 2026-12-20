/**
 * A tiny in-process Home Assistant WebSocket server. Used by tests and by demo mode.
 * It speaks just enough of the HA protocol: auth, subscribe_entities, call_service,
 * get_states and the three registry lists. Service calls are applied to its own states
 * for the common domains so the demo feels live.
 */
import { createServer, type IncomingMessage } from 'node:http';
import { createHash } from 'node:crypto';
import type { Duplex } from 'node:stream';
import type { AddressInfo } from 'node:net';
import type { EntityState } from './client.ts';

export interface FakeArea { area_id: string; name: string }
export interface FakeHa {
  url: string;
  setState(s: EntityState): void;
  removeState(entityId: string): void;
  calls: { domain: string; service: string; data: Record<string, unknown> }[];
  drop(): void;
  failCalls: boolean;
  /** Stop answering anything, like a connection that hangs without closing. */
  silent: boolean;
  close(): Promise<void>;
}

function frame(text: string): Buffer {
  const payload = Buffer.from(text);
  const len = payload.length;
  const head = len < 126 ? Buffer.from([0x81, len]) : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255]) : (() => {
    const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(len), 2); return b;
  })();
  return Buffer.concat([head, payload]);
}

function* readFrames(state: { buf: Buffer }): Generator<{ op: number; data: Buffer }> {
  for (;;) {
    const b = state.buf;
    if (b.length < 2) return;
    const op = b[0] & 0x0f, masked = (b[1] & 0x80) !== 0;
    let len = b[1] & 0x7f, off = 2;
    if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
    else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); off = 10; }
    const maskOff = off; if (masked) off += 4;
    if (b.length < off + len) return;
    const data = Buffer.from(b.subarray(off, off + len));
    if (masked) for (let i = 0; i < data.length; i++) data[i] ^= b[maskOff + (i % 4)];
    state.buf = b.subarray(off + len);
    yield { op, data };
  }
}

function applyService(states: Map<string, EntityState>, domain: string, service: string, data: Record<string, unknown>): EntityState[] {
  const ids = ([] as string[]).concat((data.entity_id as string | string[]) ?? []);
  const changed: EntityState[] = [];
  for (const id of ids) {
    const s = states.get(id); if (!s) continue;
    const next: EntityState = { ...s, attributes: { ...s.attributes } };
    if (service === 'turn_on') next.state = domain === 'media_player' ? 'on' : 'on';
    if (service === 'turn_off') next.state = 'off';
    if (service === 'toggle') next.state = s.state === 'on' ? 'off' : 'on';
    if (domain === 'light' && service === 'turn_on') {
      if (typeof data.brightness_pct === 'number') next.attributes.brightness = Math.round((data.brightness_pct as number) * 2.55);
      if (Array.isArray(data.rgb_color)) next.attributes.rgb_color = data.rgb_color;
    }
    if (domain === 'climate' && service === 'set_temperature') next.attributes.temperature = data.temperature;
    if (domain === 'climate' && service === 'set_hvac_mode') next.state = data.hvac_mode as string;
    if (domain === 'media_player') {
      if (service === 'volume_set') next.attributes.volume_level = data.volume_level;
      if (service === 'volume_mute') next.attributes.is_volume_muted = data.is_volume_muted;
      if (service === 'media_play_pause') next.state = s.state === 'playing' ? 'paused' : 'playing';
      if (service === 'select_source') next.attributes.source = data.source;
    }
    if (domain === 'music_assistant' && service === 'play_media') {
      const name = String(data.media_id ?? '').split('/').pop()!.replace(/-/g, ' ');
      Object.assign(next.attributes, { media_title: name.charAt(0).toUpperCase() + name.slice(1), media_artist: null, media_album_name: null, entity_picture: null, media_duration: null });
      next.state = 'playing';
    }
    if (domain === 'media_player' && service === 'shuffle_set') next.attributes.shuffle = data.shuffle;
    if (domain === 'media_player' && service === 'repeat_set') next.attributes.repeat = data.repeat;
    if (domain === 'media_player' && service === 'media_stop') next.state = 'idle';
    if (domain === 'vacuum') next.state = service === 'start' ? 'cleaning' : service === 'pause' ? 'paused' : service === 'return_to_base' ? 'returning' : s.state;
    states.set(id, next); changed.push(next);
  }
  return changed;
}

export async function startFakeHa(initial: EntityState[], opts: { areas?: FakeArea[]; entityAreas?: Record<string, string>; entityDevices?: Record<string, string>; deviceMacs?: Record<string, string[]>; entityPlatforms?: Record<string, string>; entityConfigEntries?: Record<string, string>; related?: Record<string, Record<string, string[]>>; todos?: Record<string, { uid: string; summary: string; status: string }[]>; responders?: Record<string, (data: Record<string, unknown>) => unknown>; token?: string } = {}): Promise<FakeHa> {
  const states = new Map(initial.map(s => [s.entity_id, structuredClone(s)]));
  const sockets = new Set<Duplex>();
  const subs = new Map<Duplex, { id: number; ids: Set<string> }[]>();
  const calls: FakeHa['calls'] = [];
  const todos = new Map(Object.entries(opts.todos ?? {}).map(([k, v]) => [k, v.map(x => ({ ...x }))]));
  const token = opts.token ?? 'test-token';
  const fake = { failCalls: false, silent: false } as { failCalls: boolean; silent: boolean };

  const compressed = (s: EntityState) => ({ s: s.state, a: s.attributes, c: '', lc: 0, lu: 0 });
  const push = (s: EntityState) => {
    for (const [socket, list] of subs) for (const sub of list) if (!sub.ids.size || sub.ids.has(s.entity_id)) {
      socket.write(frame(JSON.stringify({ id: sub.id, type: 'event', event: { c: { [s.entity_id]: { '+': { s: s.state, a: s.attributes } } } } })));
    }
  };
  const pushRemove = (entityId: string) => {
    for (const [socket, list] of subs) for (const sub of list) if (!sub.ids.size || sub.ids.has(entityId)) {
      socket.write(frame(JSON.stringify({ id: sub.id, type: 'event', event: { r: [entityId] } })));
    }
  };

  const server = createServer((req, res) => {
    // Album art stand-in: a tiny coloured square, only with the right token, like HA's media proxy.
    if ((req.url?.startsWith('/api/media_player_proxy/') || req.url?.startsWith('/api/camera_proxy/')) && req.headers.authorization === `Bearer ${token}`) {
      const hue = [...req.url].reduce((h, c) => h + c.charCodeAt(0), 0) % 360;
      res.writeHead(200, { 'content-type': 'image/svg+xml' });
      res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><defs><linearGradient id="g" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,55%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360},70%,35%)"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/></svg>`);
      return;
    }
    res.writeHead(404); res.end();
  });
  server.on('upgrade', (req: IncomingMessage, socket: Duplex) => {
    const key = req.headers['sec-websocket-key'] as string;
    const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    sockets.add(socket); subs.set(socket, []);
    let authed = false;
    const send = (m: unknown) => socket.write(frame(JSON.stringify(m)));
    if (!fake.silent) send({ type: 'auth_required', ha_version: 'fake' });
    const st = { buf: Buffer.alloc(0) };
    socket.on('data', chunk => {
      if (fake.silent) return;
      st.buf = Buffer.concat([st.buf, chunk]);
      for (const f of readFrames(st)) {
        if (f.op === 8) { socket.end(); return; }
        if (f.op === 9) continue;
        if (f.op !== 1) continue;
        const m = JSON.parse(f.data.toString());
        if (!authed) {
          if (m.type === 'auth' && m.access_token === token) { authed = true; send({ type: 'auth_ok' }); }
          else { send({ type: 'auth_invalid', message: 'bad token' }); socket.end(); }
          continue;
        }
        const ok = (result: unknown = null) => send({ id: m.id, type: 'result', success: true, result });
        switch (m.type) {
          case 'subscribe_entities': {
            const ids = new Set<string>(m.entity_ids ?? []);
            subs.get(socket)!.push({ id: m.id, ids });
            ok();
            const a: Record<string, unknown> = {};
            for (const s of states.values()) if (!ids.size || ids.has(s.entity_id)) a[s.entity_id] = compressed(s);
            send({ id: m.id, type: 'event', event: { a } });
            break;
          }
          case 'unsubscribe_events':
            subs.set(socket, subs.get(socket)!.filter(s => s.id !== m.subscription)); ok(); break;
          case 'call_service':
            if (fake.failCalls) { send({ id: m.id, type: 'result', success: false, error: { code: 'home_assistant_error', message: 'boom' } }); break; }
            calls.push({ domain: m.domain, service: m.service, data: { ...(m.service_data ?? {}), ...(m.target ?? {}) } });
            {
              const data = { ...(m.service_data ?? {}), ...(m.target ?? {}) } as Record<string, unknown>;
              const ent = String(Array.isArray(data.entity_id) ? data.entity_id[0] : data.entity_id ?? '');
              const list = todos.get(ent);
              if (m.domain === 'todo' && list) {
                if (m.service === 'add_item') list.push({ uid: `u${list.length + 1}-${Date.now()}`, summary: String(data.item), status: 'needs_action' });
                if (m.service === 'update_item') { const it = list.find(x => x.uid === data.item || x.summary === data.item); if (it && typeof data.status === 'string') it.status = data.status; }
                const s = states.get(ent); if (s) { s.state = String(list.filter(x => x.status === 'needs_action').length); push(s); }
              }
              const responder = opts.responders?.[`${m.domain}.${m.service}`];
              const response = m.domain === 'todo' && m.service === 'get_items' && list ? { [ent]: { items: list.filter(x => !Array.isArray(data.status) || data.status.includes(x.status)) } } : responder ? responder(data) : undefined;
              ok({ context: {}, ...(m.return_response ? { response } : {}) });
            }
            for (const s of applyService(states, m.domain, m.service, { ...(m.service_data ?? {}), ...(m.target ?? {}) })) push(s);
            break;
          case 'get_states': ok([...states.values()]); break;
          case 'config/area_registry/list': ok(opts.areas ?? []); break;
          case 'config/device_registry/list': ok(Object.entries(opts.deviceMacs ?? {}).map(([id, macs]) => ({ id, area_id: null, name: id, name_by_user: null, connections: macs.map(m => ['mac', m]) }))); break;
          case 'search/related': ok(opts.related?.[String(m.item_id)] ?? {}); break;
          case 'config/entity_registry/list':
            ok([...states.keys()].map(entity_id => ({ entity_id, name: null, original_name: null, platform: opts.entityPlatforms?.[entity_id] ?? null, config_entry_id: opts.entityConfigEntries?.[entity_id] ?? null, device_id: opts.entityDevices?.[entity_id] ?? null, area_id: opts.entityAreas?.[entity_id] ?? null, disabled_by: null, hidden_by: null })));
            break;
          case 'ping': send({ id: m.id, type: 'pong' }); break;
          default: send({ id: m.id, type: 'result', success: false, error: { code: 'unknown_command', message: m.type } });
        }
      }
    });
    socket.on('close', () => { sockets.delete(socket); subs.delete(socket); });
    socket.on('error', () => { sockets.delete(socket); subs.delete(socket); });
  });

  await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  return Object.assign(fake, {
    url: `ws://127.0.0.1:${port}/api/websocket`,
    calls,
    setState(s: EntityState) { states.set(s.entity_id, structuredClone(s)); push(s); },
    removeState(entityId: string) { states.delete(entityId); pushRemove(entityId); },
    drop() { for (const s of sockets) s.destroy(); sockets.clear(); subs.clear(); },
    close() { for (const s of sockets) s.destroy(); return new Promise<void>(r => server.close(() => r())); },
  });
}
