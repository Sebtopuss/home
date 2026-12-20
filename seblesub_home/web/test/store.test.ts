import { test, mock } from 'node:test';
import assert from 'node:assert/strict';

// Just enough of a browser for store.ts: localStorage, document, fetch and EventSource.
type Listener = (ev: unknown) => void;
class FakeSource {
  static all: FakeSource[] = [];
  url: string; closed = false; onerror: (() => void) | null = null;
  private on = new Map<string, Listener[]>();
  constructor(url: string) { this.url = url; FakeSource.all.push(this); }
  addEventListener(type: string, fn: Listener) { this.on.set(type, [...(this.on.get(type) ?? []), fn]); }
  emit(type: string, data = '1') { for (const fn of this.on.get(type) ?? []) fn({ data }); }
  close() { this.closed = true; }
}
const docListeners: Record<string, Listener[]> = {};
const doc = {
  visibilityState: 'visible',
  documentElement: { dataset: {} as Record<string, string>, lang: 'en' },
  addEventListener(type: string, fn: Listener) { (docListeners[type] ??= []).push(fn); },
};
const g = globalThis as Record<string, unknown>;
g.localStorage = { getItem: () => null, setItem: () => undefined };
g.document = doc;
g.navigator ??= { language: 'en' };
g.EventSource = FakeSource;
g.fetch = async () => new Response(JSON.stringify({ csrf: 'c', role: 'guest' }), { status: 200, headers: { 'content-type': 'application/json' } });

const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); await new Promise(r => setImmediate(r)); };
const view = JSON.stringify({ role: 'guest', rooms: [], pup: { enabled: false } });

test('a stream that goes quiet is replaced, and pings keep a live one open', async () => {
  mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000 });
  try {
    const store = await import('../src/store.ts');
    void store.connect();
    await flush();
    assert.equal(FakeSource.all.length, 1);
    const first = FakeSource.all[0];
    first.emit('view', view);
    assert.equal(store.link.value, 'live');

    // Pings every 25 s keep the stream alive well past the stale limit.
    for (let t = 0; t < 4; t++) { mock.timers.tick(25_000); first.emit('ping'); }
    await flush();
    assert.equal(FakeSource.all.length, 1);
    assert.equal(first.closed, false);

    // Silence: the watchdog opens a new stream and closes the dead one.
    mock.timers.tick(store.STALE_MS + 10_000);
    await flush();
    assert.equal(FakeSource.all.length, 2);
    assert.equal(first.closed, true);

    // Coming back on screen after a while restarts the stream straight away.
    const second = FakeSource.all[1];
    second.emit('view', view);
    mock.timers.tick(store.WAKE_MS + 1000);
    for (const fn of docListeners.visibilitychange ?? []) fn({});
    await flush();
    assert.equal(FakeSource.all.length, 3);
    assert.equal(second.closed, true);

    // ...but not if the stream was heard from just now.
    FakeSource.all[2].emit('view', view);
    for (const fn of docListeners.visibilitychange ?? []) fn({});
    await flush();
    assert.equal(FakeSource.all.length, 3);

    // Two reconnects at once leave exactly one stream open.
    void store.connect(); void store.connect();
    await flush();
    assert.equal(FakeSource.all.filter(s => !s.closed).length, 1);
  } finally {
    mock.timers.reset();
  }
});
