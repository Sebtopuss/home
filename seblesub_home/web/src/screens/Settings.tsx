import { useEffect, useState } from 'preact/hooks';
import type { Config, Device, DeviceType, EntityRow, Backup, Room } from '../types.ts';
import { DOMAINS, DEVICE_TYPES, defaultLimits, validateConfig } from '../../../server/config/schema.ts';
import { api, ApiError } from '../api.ts';
import { say, errorText } from '../store.ts';
import { Icon, ICON_NAMES, TYPE_ICON } from '../icons.tsx';
import { Sheet, Toggle } from '../ui.tsx';

const TYPE_LABEL: Record<DeviceType, string> = {
  light: 'Light', switch: 'Switch', fan: 'Fan', climate: 'Heating', tv: 'TV', media: 'Speaker', vacuum: 'Vacuum',
  scene: 'Scene', script: 'Script', sensor: 'Reading', binary_sensor: 'Open/closed sensor', oven: 'Oven (Home Connect)', dishwasher: 'Dishwasher (Home Connect)', printer: '3D printer', pc: 'PC (HASS.Agent)', console: 'Game console (Xbox)', alarm: 'Wake-up alarm (pauses this motion automation)',
};
const typesFor = (entity: string) => DEVICE_TYPES.filter(t => DOMAINS[t].includes(entity.split('.')[0]));

export function slug(name: string, taken: Set<string>) {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 34) || 'item';
  let id = base, i = 2;
  while (taken.has(id)) id = `${base}-${i++}`;
  return id;
}

type Edit = { kind: 'device'; device: Device; isNew: boolean } | { kind: 'room'; room: Room; isNew: boolean } | null;

export function Settings() {
  const [saved, setSaved] = useState<Config | null>(null);
  const [draft, setDraft] = useState<Config | null>(null);
  const [missing, setMissing] = useState<string[]>([]);
  const [edit, setEdit] = useState<Edit>(null);
  const [picker, setPicker] = useState(false);
  const [backups, setBackups] = useState<Backup[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');

  const load = async () => {
    try { const r = await api.settings(); setSaved(r.config); setDraft(structuredClone(r.config)); setMissing(r.missing); setProblem(''); }
    catch (e) { setProblem(errorText(e)); }
  };
  useEffect(() => { void load(); }, []);

  if (!draft || !saved) return <main class="screen"><h1 class="hi">Settings</h1><p class="empty">{problem || 'Loading…'}</p></main>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const change = (fn: (c: Config) => void) => setDraft(d => { const next = structuredClone(d!); fn(next); return next; });
  const controlIds = new Set([...draft.devices.map(d => d.id), ...draft.quickActions.map(q => q.id)]);

  async function save() {
    try { validateConfig(draft); } catch (e) { setProblem((e as Error).message); return; }
    setSaving(true); setProblem('');
    try { const r = await api.saveSettings(draft!); setSaved(r.config); setDraft(structuredClone(r.config)); say('Saved. Everyone sees the change now.'); }
    catch (e) { setProblem(errorText(e)); if (e instanceof ApiError && e.status === 409) setProblem(e.message + ' Tap Discard to reload.'); }
    finally { setSaving(false); }
  }

  function addEntity(e: EntityRow) {
    setPicker(false);
    const existing = draft!.devices.find(d => d.entity === e.entity_id);
    if (existing) { setEdit({ kind: 'device', isNew: false, device: structuredClone(existing) }); return; }
    if (e.domain === 'scene' || e.domain === 'script') {
      const asShortcut = confirm(`Add "${e.name}" as a shortcut on the Home screen?\n\nOK = shortcut, Cancel = put it in a room`);
      if (asShortcut) {
        change(c => { c.quickActions.push({ id: slug(e.name, controlIds), entity: e.entity_id, name: e.name.slice(0, 40), icon: 'star', audience: 'guest' }); });
        return;
      }
    }
    const room = draft!.rooms.find(r => e.area && r.name.toLowerCase() === e.area.toLowerCase()) ?? draft!.rooms[0];
    const type = (typesFor(e.entity_id).includes(e.type as DeviceType) ? e.type : typesFor(e.entity_id)[0]) as DeviceType;
    const limits = defaultLimits(type);
    setEdit({ kind: 'device', isNew: true, device: { id: slug(e.name, controlIds), entity: e.entity_id, type, name: e.name.slice(0, 40), room: room?.id ?? '', audience: 'guest', ...(limits ? { limits } : {}) } });
  }

  const moveRoom = (i: number, by: number) => change(c => { const [r] = c.rooms.splice(i, 1); c.rooms.splice(i + by, 0, r); });

  return (
    <main class="screen settings">
      <h1 class="hi">Settings</h1>
      <p class="sub">Changes show on every phone as soon as you save.</p>

      <button type="button" class="big-add" onClick={() => setPicker(true)}><Icon name="plus" size={26} /><span><b>Add a device</b><small>Search everything in Home Assistant</small></span></button>

      <section>
        <div class="section-row"><h2 class="section-h">Rooms and devices</h2>
          <button type="button" class="pill small" onClick={() => setEdit({ kind: 'room', isNew: true, room: { id: slug('room', new Set(draft.rooms.map(r => r.id))), name: '', icon: 'home' } })}><Icon name="plus" size={16} />Room</button>
        </div>
        {draft.rooms.map((r, i) => {
          const devices = draft.devices.filter(d => d.room === r.id);
          return (
            <div class="card set-room">
              <div class="dev-head">
                <span class="dev-icon"><Icon name={r.icon} /></span>
                <button type="button" class="dev-name as-btn" onClick={() => setEdit({ kind: 'room', isNew: false, room: { ...r } })}><b>{r.name}</b><small>{devices.length} {devices.length === 1 ? 'device' : 'devices'} · edit</small></button>
                <button type="button" class="icon-btn small" aria-label={`Move ${r.name} up`} disabled={i === 0} onClick={() => moveRoom(i, -1)}><Icon name="up" size={18} /></button>
                <button type="button" class="icon-btn small" aria-label={`Move ${r.name} down`} disabled={i === draft.rooms.length - 1} onClick={() => moveRoom(i, 1)}><Icon name="down" size={18} /></button>
              </div>
              <ul class="set-devices">
                {devices.map(d => (
                  <li><button type="button" class="set-device" onClick={() => setEdit({ kind: 'device', isNew: false, device: structuredClone(d) })}>
                    <Icon name={TYPE_ICON[d.type]} size={18} /><span>{d.name}</span>
                    {missing.includes(d.id) && <em class="warn">missing in HA</em>}
                    {d.audience === 'owner' && <em class="tag"><Icon name="lock" size={12} />owner</em>}
                    <Icon name="chevron" size={16} />
                  </button></li>
                ))}
              </ul>
            </div>
          );
        })}
        {draft.devices.some(d => !draft.rooms.find(r => r.id === d.room)) && <p class="error">Some devices have no room. Open them and pick one.</p>}
      </section>

      <section>
        <h2 class="section-h">Shortcuts on Home</h2>
        <div class="card">
          {draft.quickActions.length === 0 && <p class="muted">Add a scene or script from “Add a device” to put it here.</p>}
          {draft.quickActions.map((q, i) => (
            <div class="dev-head qa-row">
              <span class="dev-icon"><Icon name={q.icon} /></span>
              <input class="inline-input" aria-label="Shortcut name" value={q.name} maxLength={40} onInput={e => change(c => { c.quickActions[i].name = (e.target as HTMLInputElement).value; })} />
              <button type="button" class="icon-btn small" aria-label={q.audience === 'owner' ? 'Owner only' : 'Everyone'} aria-pressed={q.audience === 'owner'} title="Owner only"
                onClick={() => change(c => { c.quickActions[i].audience = q.audience === 'owner' ? 'guest' : 'owner'; })}><Icon name={q.audience === 'owner' ? 'lock' : 'unlock'} size={18} /></button>
              <button type="button" class="icon-btn small" aria-label={`Remove ${q.name}`} onClick={() => change(c => { c.quickActions.splice(i, 1); })}><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 class="section-h">Pup</h2>
        <div class="card">
          <div class="dev-head"><span class="dev-name"><b>Show Pup</b><small>Pup's face and thoughts in the app</small></span>
            <Toggle on={draft.pup.enabled} label="Show Pup" onFlip={v => change(c => { c.pup.enabled = v; })} /></div>
          <div class="dev-head"><span class="dev-name"><b>Guests can chat</b><small>Max 20 messages per 10 minutes per phone</small></span>
            <Toggle on={draft.pup.guestChat} label="Guests can chat" disabled={!draft.pup.enabled} onFlip={v => change(c => { c.pup.guestChat = v; })} /></div>
        </div>
      </section>

      <section>
        <h2 class="section-h">Welcome text</h2>
        <div class="card form">
          <label class="field"><span>English</span><textarea rows={2} maxLength={200} value={draft.welcome.en} onInput={e => change(c => { c.welcome.en = (e.target as HTMLTextAreaElement).value; })} /></label>
          <label class="field"><span>Nederlands</span><textarea rows={2} maxLength={200} value={draft.welcome.nl} onInput={e => change(c => { c.welcome.nl = (e.target as HTMLTextAreaElement).value; })} /></label>
        </div>
      </section>

      <section>
        <h2 class="section-h">History</h2>
        <button type="button" class="pill" onClick={async () => { try { setBackups((await api.backups()).backups); } catch (e) { say(errorText(e)); } }}><Icon name="history" size={18} />Earlier versions</button>
        {backups && (
          <ul class="card set-devices">
            {backups.length === 0 && <li class="muted">No earlier versions yet.</li>}
            {backups.map(b => (
              <li class="dev-head"><span class="dev-name"><b>Version {b.version}</b><small>{new Date(b.savedAt).toLocaleString()}</small></span>
                <button type="button" class="pill small" onClick={async () => {
                  if (!confirm(`Go back to version ${b.version}? Your current settings are kept as a new version.`)) return;
                  try { await api.restore(b.version); await load(); setBackups(null); say('Restored.'); } catch (e) { say(errorText(e)); }
                }}>Restore</button></li>
            ))}
          </ul>
        )}
      </section>

      {(dirty || problem) && (
        <div class="savebar" role="region" aria-label="Unsaved changes">
          {problem ? <p class="error">{problem}</p> : <p>Unsaved changes</p>}
          <button type="button" class="pill" onClick={() => void load()}>Discard</button>
          <button type="button" class="pill primary" disabled={saving || !dirty} onClick={() => void save()}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      )}

      <EntityPicker open={picker} onClose={() => setPicker(false)} onPick={addEntity} used={new Set(draft.devices.map(d => d.entity))} />

      {edit?.kind === 'device' && (
        <DeviceEditor key={edit.device.id} initial={edit.device} isNew={edit.isNew} rooms={draft.rooms} onClose={() => setEdit(null)}
          onSave={d => { change(c => { const i = c.devices.findIndex(x => x.id === d.id); if (i >= 0) c.devices[i] = d; else c.devices.push(d); }); setEdit(null); }}
          onDelete={() => { change(c => { c.devices = c.devices.filter(x => x.id !== edit.device.id); }); setEdit(null); }} />
      )}
      {edit?.kind === 'room' && (
        <RoomEditor initial={edit.room} isNew={edit.isNew} deviceCount={draft.devices.filter(d => d.room === edit.room.id).length} rooms={draft.rooms} onClose={() => setEdit(null)}
          onSave={r => { change(c => { const i = c.rooms.findIndex(x => x.id === r.id); if (i >= 0) c.rooms[i] = r; else c.rooms.push({ ...r, id: slug(r.name, new Set(c.rooms.map(x => x.id))) }); }); setEdit(null); }}
          onDelete={() => { change(c => { c.rooms = c.rooms.filter(x => x.id !== edit.room.id); }); setEdit(null); }} />
      )}
    </main>
  );
}

function EntityPicker({ open, onClose, onPick, used }: { open: boolean; onClose: () => void; onPick: (e: EntityRow) => void; used: Set<string> }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<EntityRow[] | null>(null);
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => { api.entities(q).then(r => setRows(r.entities)).catch(e => { setRows([]); say(errorText(e)); }); }, 200);
    return () => clearTimeout(timer);
  }, [q, open]);
  return (
    <Sheet open={open} title="Add a device" onClose={onClose}>
      <label class="search"><Icon name="search" size={18} /><input type="search" placeholder="Try “kitchen”, “lamp” or “tv”" aria-label="Search devices" value={q} onInput={e => setQ((e.target as HTMLInputElement).value)} /></label>
      <ul class="pick-list">
        {rows === null && <li class="muted">Loading…</li>}
        {rows?.length === 0 && <li class="muted">Nothing found.</li>}
        {rows?.map(e => (
          <li><button type="button" class="set-device" onClick={() => onPick(e)}>
            <Icon name={TYPE_ICON[e.type] ?? 'dot'} size={18} />
            <span><b>{e.name}</b><small>{[e.area, e.entity_id].filter(Boolean).join(' · ')}</small></span>
            {used.has(e.entity_id) ? <em class="tag">added</em> : <Icon name="plus" size={18} />}
          </button></li>
        ))}
      </ul>
    </Sheet>
  );
}

function DeviceEditor({ initial, isNew, rooms, onClose, onSave, onDelete }:
  { initial: Device; isNew: boolean; rooms: Room[]; onClose: () => void; onSave: (d: Device) => void; onDelete: () => void }) {
  const [d, setD] = useState(initial);
  const set = (patch: Partial<Device>) => setD(x => ({ ...x, ...patch }));
  const types = typesFor(d.entity);
  const lim = d.limits ?? {};
  const setLim = (k: 'minTemp' | 'maxTemp' | 'maxVolume', v: number) => set({ limits: { ...lim, [k]: v } });
  return (
    <Sheet open title={isNew ? 'Add device' : 'Edit device'} onClose={onClose}>
      <form class="form" onSubmit={e => { e.preventDefault(); onSave(d); }}>
        <p class="muted mono">{d.entity}</p>
        <label class="field"><span>Name on the phone</span><input required maxLength={40} value={d.name} onInput={e => set({ name: (e.target as HTMLInputElement).value })} /></label>
        <label class="field"><span>Room</span>
          <select required value={d.room} onChange={e => set({ room: (e.target as HTMLSelectElement).value })}>
            {!rooms.find(r => r.id === d.room) && <option value="">Pick a room</option>}
            {rooms.map(r => <option value={r.id}>{r.name}</option>)}
          </select></label>
        {types.length > 1 && (
          <label class="field"><span>Show as</span>
            <select value={d.type} onChange={e => { const type = (e.target as HTMLSelectElement).value as DeviceType; const l = defaultLimits(type); setD(x => ({ ...x, type, limits: l })); }}>
              {types.map(t => <option value={t}>{TYPE_LABEL[t]}</option>)}
            </select></label>
        )}
        <fieldset class="seg"><legend>Who can use it</legend>
          <label><input type="radio" name="aud" checked={d.audience === 'guest'} onChange={() => set({ audience: 'guest' })} />Everyone</label>
          <label><input type="radio" name="aud" checked={d.audience === 'owner'} onChange={() => set({ audience: 'owner' })} />Only me</label>
        </fieldset>
        {(d.type === 'climate' || d.type === 'oven') && (
          <div class="two">
            <label class="field"><span>Lowest °C</span><input type="number" min={d.type === 'oven' ? 30 : 5} max={d.type === 'oven' ? 275 : 30} step={d.type === 'oven' ? 5 : 0.5} value={lim.minTemp ?? (d.type === 'oven' ? 50 : 18)} onInput={e => setLim('minTemp', Number((e.target as HTMLInputElement).value))} /></label>
            <label class="field"><span>Highest °C</span><input type="number" min={d.type === 'oven' ? 30 : 5} max={d.type === 'oven' ? 275 : 30} step={d.type === 'oven' ? 5 : 0.5} value={lim.maxTemp ?? (d.type === 'oven' ? 250 : 22)} onInput={e => setLim('maxTemp', Number((e.target as HTMLInputElement).value))} /></label>
          </div>
        )}
        {(d.type === 'tv' || d.type === 'media') && (
          <label class="field"><span>Volume cap %</span><input type="number" min={0} max={100} value={lim.maxVolume ?? 60} onInput={e => setLim('maxVolume', Number((e.target as HTMLInputElement).value))} /></label>
        )}
        <div class="row-btns end">
          {!isNew && <button type="button" class="pill danger" onClick={() => { if (confirm(`Remove ${d.name} from the app? It stays in Home Assistant.`)) onDelete(); }}><Icon name="trash" size={16} />Remove</button>}
          <button type="submit" class="pill primary">{isNew ? 'Add' : 'Done'}</button>
        </div>
        <p class="muted small">Then tap Save at the bottom.</p>
      </form>
    </Sheet>
  );
}

function RoomEditor({ initial, isNew, deviceCount, rooms, onClose, onSave, onDelete }:
  { initial: Room; isNew: boolean; deviceCount: number; rooms: Room[]; onClose: () => void; onSave: (r: Room) => void; onDelete: () => void }) {
  const [r, setR] = useState(initial);
  return (
    <Sheet open title={isNew ? 'New room' : 'Edit room'} onClose={onClose}>
      <form class="form" onSubmit={e => { e.preventDefault(); onSave(r); }}>
        <label class="field"><span>Name</span><input required maxLength={40} value={r.name} onInput={e => setR({ ...r, name: (e.target as HTMLInputElement).value })} /></label>
        <label class="field"><span>Shares heating with</span>
          <select value={r.heatFrom ?? ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; const { heatFrom: _, ...rest } = r; setR(v ? { ...rest, heatFrom: v } : rest); }}>
            <option value="">Its own heating</option>
            {rooms.filter(x => x.id !== r.id).map(x => <option value={x.id}>{x.name}</option>)}
          </select>
        </label>
        <fieldset class="icons"><legend>Icon</legend>
          {ICON_NAMES.map(n => <button type="button" class="icon-btn" aria-label={n} aria-pressed={r.icon === n} onClick={() => setR({ ...r, icon: n })}><Icon name={n} /></button>)}
        </fieldset>
        <div class="row-btns end">
          {!isNew && <button type="button" class="pill danger" disabled={deviceCount > 0} title={deviceCount ? 'Move or remove its devices first' : undefined}
            onClick={() => { if (confirm(`Delete room ${r.name}?`)) onDelete(); }}><Icon name="trash" size={16} />Delete</button>}
          <button type="submit" class="pill primary">{isNew ? 'Add' : 'Done'}</button>
        </div>
        {!isNew && deviceCount > 0 && <p class="muted small">To delete this room, move or remove its {deviceCount} devices first.</p>}
      </form>
    </Sheet>
  );
}
