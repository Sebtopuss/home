import { readFileSync, writeFileSync, renameSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { validateConfig, emptyConfig, type Config } from './schema.ts';

export class VersionConflict extends Error {
  constructor() { super('Settings changed on another phone. Reload and try again.'); }
}

const KEEP = 10;

function writeAtomic(file: string, data: string) {
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, data, { mode: 0o600 });
  renameSync(tmp, file);
}

export class ConfigStore {
  readonly dir: string;
  private current: Config | null = null;
  private listeners: ((c: Config) => void)[] = [];

  private importPath?: string;
  private warn: (m: string) => void;

  constructor(dir: string, importPath?: string, warn: (m: string) => void = m => console.warn(m)) {
    this.dir = dir;
    this.importPath = importPath;
    this.warn = warn;
    mkdirSync(join(dir, 'backups'), { recursive: true });
  }

  private get file() { return join(this.dir, 'config.json'); }

  load(): Config {
    if (existsSync(this.file)) {
      this.current = validateConfig(JSON.parse(readFileSync(this.file, 'utf8')));
      this.mergeImport();
      return this.current;
    }
    let initial = emptyConfig();
    if (this.importPath && existsSync(this.importPath)) {
      try {
        initial = { ...validateConfig(JSON.parse(readFileSync(this.importPath, 'utf8'))), version: 1 };
      } catch (error) {
        this.warn(`Ignoring ${this.importPath}: ${(error as Error).message}`);
      }
    }
    writeAtomic(this.file, JSON.stringify(initial, null, 2));
    this.current = initial;
    if (this.importPath && existsSync(this.importPath)) {
      const hash = createHash('sha256').update(readFileSync(this.importPath, 'utf8')).digest('hex');
      writeAtomic(this.importState, JSON.stringify({ hash, seen: initial.devices.map(d => d.id) }));
    }
    return initial;
  }

  private get importState() { return join(this.dir, 'import-state.json'); }

  /**
   * When the import file changes after the first start, add the devices it names that were never
   * imported before (and their rooms). Existing devices, and ones the owner deleted, are left alone.
   */
  private mergeImport() {
    if (!this.importPath || !existsSync(this.importPath) || !this.current) return;
    const raw = readFileSync(this.importPath, 'utf8');
    const hash = createHash('sha256').update(raw).digest('hex');
    let state: { hash?: string; seen?: string[] } = {};
    try { if (existsSync(this.importState)) state = JSON.parse(readFileSync(this.importState, 'utf8')); } catch { state = {}; }
    if (state.hash === hash) return;
    let incoming: Config;
    try { incoming = validateConfig(JSON.parse(raw)); } catch (error) { this.warn(`Ignoring ${this.importPath}: ${(error as Error).message}`); return; }
    const cur = this.current;
    const seen = new Set(state.seen ?? []);
    const ids = new Set(cur.devices.map(d => d.id)), entities = new Set(cur.devices.map(d => d.entity));
    const added = incoming.devices.filter(d => !seen.has(d.id) && !ids.has(d.id) && !entities.has(d.entity));
    const qIds = new Set([...ids, ...cur.quickActions.map(q => q.id)]), qEntities = new Set(cur.quickActions.map(q => q.entity));
    const addedQuick = incoming.quickActions.filter(q => !seen.has(q.id) && !qIds.has(q.id) && !qEntities.has(q.entity));
    // A device the import file changes (room, entity, name, type) takes that change once; changing it again in Settings sticks.
    const FIELDS = ['room', 'entity', 'name', 'type'] as const;
    const byId = new Map(incoming.devices.map(d => [d.id, d]));
    const curDevices = cur.devices.map(d => {
      const inc = byId.get(d.id);
      if (!inc) return d;
      let next = d;
      for (const f of FIELDS) if (inc[f] !== d[f] && !seen.has(`${f}:${d.id}:${inc[f]}`)) next = { ...next, [f]: inc[f] };
      return next;
    });
    const moved = curDevices.filter((d, i) => d !== cur.devices[i]).map(d => d.id);
    const roomIds = new Set(cur.rooms.map(r => r.id));
    const rooms = incoming.rooms.filter(r => !roomIds.has(r.id) && [...added, ...curDevices].some(d => d.room === r.id));
    // Shared heating set in the import file is applied once per room; the owner can change it afterwards.
    const shared = new Map(incoming.rooms.filter(r => r.heatFrom && !seen.has(`heat:${r.id}`)).map(r => [r.id, r.heatFrom!]));
    // A new room name in the import file renames that room once; renaming it again in Settings sticks.
    const names = new Map(incoming.rooms.filter(r => !seen.has(`name:${r.id}:${r.name}`)).map(r => [r.id, r.name]));
    const curRooms = cur.rooms.map(r => (shared.has(r.id) && !r.heatFrom && cur.rooms.some(x => x.id === shared.get(r.id)) ? { ...r, heatFrom: shared.get(r.id) } : r))
      .map(r => (names.has(r.id) && names.get(r.id) !== r.name ? { ...r, name: names.get(r.id)! } : r));
    const heatChanged = curRooms.filter((r, i) => r !== cur.rooms[i]).map(r => r.id);
    // A room the import file moves every device out of (and does not list itself) is removed.
    const listed = new Set(incoming.rooms.map(r => r.id));
    const emptied = new Set(cur.rooms.filter(r => moved.length && !listed.has(r.id)
      && cur.devices.some(d => d.room === r.id) && ![...curDevices, ...added].some(d => d.room === r.id)).map(r => r.id));
    const keptRooms = curRooms.filter(r => !emptied.has(r.id)).map(r => (r.heatFrom && emptied.has(r.heatFrom) ? (({ heatFrom: _, ...rest }) => rest)(r) : r));
    if (added.length || addedQuick.length || heatChanged.length || moved.length) {
      this.save({ ...cur, rooms: [...keptRooms, ...rooms], devices: [...curDevices, ...added], quickActions: [...cur.quickActions, ...addedQuick] }, cur.version);
      if (emptied.size) this.warn(`Removed empty room(s) from ${this.importPath}: ${[...emptied].join(', ')}`);
      if (added.length || addedQuick.length) this.warn(`Added ${added.length + addedQuick.length} item(s) from ${this.importPath}: ${[...added, ...addedQuick].map(d => d.id).join(', ')}`);
      if (moved.length) this.warn(`Moved from ${this.importPath}: ${moved.join(', ')}`);
      if (heatChanged.length) this.warn(`Room changes from ${this.importPath}: ${heatChanged.join(', ')}`);
    }
    for (const r of incoming.rooms) if (r.heatFrom) seen.add(`heat:${r.id}`);
    for (const r of incoming.rooms) seen.add(`name:${r.id}:${r.name}`);
    for (const d of incoming.devices) for (const f of FIELDS) seen.add(`${f}:${d.id}:${d[f]}`);
    for (const d of [...incoming.devices, ...incoming.quickActions, ...cur.devices, ...cur.quickActions]) seen.add(d.id);
    writeAtomic(this.importState, JSON.stringify({ hash, seen: [...seen] }));
  }

  get(): Config { return this.current ?? this.load(); }

  save(next: Config, expectedVersion: number): Config {
    const current = this.get();
    if (expectedVersion !== current.version) throw new VersionConflict();
    const validated = { ...validateConfig({ ...next, version: current.version }), version: current.version + 1 };
    writeAtomic(join(this.dir, 'backups', `config-${String(current.version).padStart(6, '0')}.json`), JSON.stringify({ savedAt: new Date().toISOString(), config: current }));
    writeAtomic(this.file, JSON.stringify(validated, null, 2));
    this.prune();
    this.current = validated;
    for (const fn of this.listeners) fn(validated);
    return validated;
  }

  backups(): { version: number; savedAt: string }[] {
    return this.backupFiles().map(f => {
      const data = JSON.parse(readFileSync(join(this.dir, 'backups', f), 'utf8'));
      return { version: data.config.version as number, savedAt: data.savedAt as string };
    }).reverse();
  }

  restore(version: number): Config {
    const file = join(this.dir, 'backups', `config-${String(version).padStart(6, '0')}.json`);
    if (!existsSync(file)) throw new Error('That backup no longer exists.');
    const old = JSON.parse(readFileSync(file, 'utf8')).config as Config;
    return this.save(old, this.get().version);
  }

  onChange(fn: (c: Config) => void) { this.listeners.push(fn); }

  private backupFiles() {
    return readdirSync(join(this.dir, 'backups')).filter(f => /^config-\d+\.json$/.test(f)).sort();
  }

  private prune() {
    const files = this.backupFiles();
    for (const f of files.slice(0, Math.max(0, files.length - KEEP))) unlinkSync(join(this.dir, 'backups', f));
  }
}
