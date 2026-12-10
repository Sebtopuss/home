/**
 * Appliances that are a bundle of HA entities: the configured entity is the main status sensor and
 * its siblings (same HA device, or the same entity-id prefix) are found by role. Used for ovens,
 * dishwashers and 3D printers, so adding one is still a single pick in Settings.
 */
import type { Device } from '../config/schema.ts';
import type { EntityState } from '../ha/client.ts';
import { ActionError, type AttrValue, type ServiceCall } from './adapters.ts';

export interface Parts { deviceId: string | null; parts: Record<string, string> }
export type Roles = [string, RegExp][];
type Row = { entity_id: string; device_id?: string | null };
type Get = (id: string) => EntityState | undefined;

/** The part of an entity id that names the device: "sensor.dishwasher_operation_state" → "dishwasher_". */
const STATUS_SUFFIX = /(operation_state|print_status)$/;
const prefixOf = (entity: string) => entity.split('.')[1].replace(STATUS_SUFFIX, '');

export function resolveSiblings(entity: string, rows: Row[], roles: Roles): Parts | null {
  const deviceId = rows.find(r => r.entity_id === entity)?.device_id ?? null;
  const prefix = prefixOf(entity);
  if (!deviceId && (!prefix || prefix === entity.split('.')[1])) return null;
  const mine = (r: Row) => (deviceId ? r.device_id === deviceId : r.entity_id.split('.')[1].startsWith(prefix));
  const parts: Record<string, string> = {};
  for (const r of rows) {
    if (!mine(r)) continue;
    const role = roles.find(([, re]) => re.test(r.entity_id))?.[0];
    if (role && !parts[role]) parts[role] = r.entity_id;
  }
  parts.state = entity;
  return { deviceId, parts };
}

const val = (get: Get, id?: string) => {
  const v = id ? get(id)?.state : undefined;
  return v === undefined || v === 'unavailable' || v === 'unknown' ? undefined : v;
};
const num = (v: unknown) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const bad = (m = 'That control is not allowed.'): never => { throw new ActionError(400, m); };

// ── Dishwasher (Home Connect): status only, like the old app. Starting stays on the machine. ──
export const DISHWASHER_ROLES: Roles = [
  ['door', /^sensor\..*_door$/],
  ['progress', /^sensor\..*program_progress$/],
  ['finish', /^sensor\..*finish_time$/],
  ['active', /^select\..*active_program$/],
  ['selected', /^select\..*selected_program$/],
  ['remoteStart', /^binary_sensor\..*remote_start$/],
];

export function programName(raw: string | undefined): string | null {
  if (!raw) return null;
  const p = raw.replace(/^.*_program_/, '');
  const words = p.split('_').filter(Boolean);
  if (!words.length) return null;
  const text = words.join(' ');
  return (text.charAt(0).toUpperCase() + text.slice(1)).replace(/ (\d{2})$/, ' $1°');
}

export function dishwasherView(p: Parts, get: Get): Record<string, AttrValue> {
  const x = p.parts;
  const status = val(get, x.state) ?? 'unknown';
  const running = ['run', 'delayedstart', 'pause'].includes(status);
  return {
    status,
    door: val(get, x.door) ?? null,
    progress: running ? num(val(get, x.progress)) : null,
    finish: running ? val(get, x.finish) ?? null : null,
    program: programName(running ? val(get, x.active) ?? val(get, x.selected) : val(get, x.selected)),
    remoteStart: x.remoteStart ? val(get, x.remoteStart) === 'on' : null,
  };
}

// ── 3D printer (Creality / Moonraker-style sensors). Pause, resume and stop are owner-only. ──
export const PRINTER_ROLES: Roles = [
  ['progress', /^sensor\..*print_progress$/],
  ['left', /^sensor\..*print_time_left$/],
  ['layer', /^sensor\..*working_layer$/],
  ['layers', /^sensor\..*total_layers$/],
  ['nozzle', /^sensor\.(?!.*max_).*nozzle_temperature$/],
  ['bed', /^sensor\.(?!.*max_).*bed_temperature$/],
  ['chamber', /^sensor\.(?!.*max_).*chamber_temperature$/],
  ['nozzleTarget', /^number\..*nozzle_target$/],
  ['bedTarget', /^number\..*bed_target$/],
  ['filament', /^sensor\..*filament_status$/],
  ['camera', /^camera\./],
  ['light', /^light\./],
  ['pause', /^button\..*pause_print$/],
  ['resume', /^button\..*resume_print$/],
  ['stop', /^button\..*stop_print$/],
];
export const PRINTER_ACTIVE = ['printing', 'paused', 'preparing', 'heating', 'running', 'busy', 'pausing', 'resuming'];

export function printerView(p: Parts, get: Get): Record<string, AttrValue> {
  const x = p.parts;
  const status = val(get, x.state) ?? 'unknown';
  const active = PRINTER_ACTIVE.includes(status);
  const file = get(x.state)?.attributes.file;
  const r = (id?: string) => { const v = num(val(get, id)); return v === null ? null : Math.round(v); };
  return {
    status,
    active,
    file: typeof file === 'string' && file ? file.split('/').pop()!.replace(/\.(gcode|3mf|bgcode)$/i, '').slice(0, 80) : null,
    progress: active || status === 'completed' ? r(x.progress) : null,
    left: active ? r(x.left) : null,
    layer: active ? r(x.layer) : null,
    layers: active ? r(x.layers) : null,
    nozzle: r(x.nozzle), nozzleTarget: r(x.nozzleTarget),
    bed: r(x.bed), bedTarget: r(x.bedTarget),
    chamber: r(x.chamber),
    filament: val(get, x.filament) ?? null,
    camera: !!x.camera && get(x.camera) !== undefined && get(x.camera)!.state !== 'unavailable',
    light: x.light ? val(get, x.light) ?? null : null,
    canPause: !!x.pause, canResume: !!x.resume, canStop: !!x.stop,
  };
}

export function planPrinter(p: Parts, get: Get, action: string, value: unknown, owner: boolean): ServiceCall {
  const x = p.parts;
  if (action === 'light') {
    if (typeof value !== 'boolean') bad();
    if (!x.light) throw new ActionError(409, 'This printer has no light in Home Assistant.');
    return { domain: 'light', service: value ? 'turn_on' : 'turn_off', data: { entity_id: x.light } };
  }
  if (!['pause', 'resume', 'stop'].includes(action)) bad();
  if (!owner) throw new ActionError(403, 'Only the owner can pause or stop a print.');
  if (action === 'stop') {
    const v = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
    if (Object.keys(v).some(k => k !== 'confirmed') || v.confirmed !== true) bad('Confirm before stopping the print.');
  } else if (value !== undefined && value !== null) bad();
  const button = x[action];
  if (!button) throw new ActionError(409, 'This printer has no such button in Home Assistant.');
  const status = val(get, x.state) ?? '';
  if (!PRINTER_ACTIVE.includes(status)) throw new ActionError(409, 'The printer is not printing right now.');
  return { domain: 'button', service: 'press', data: { entity_id: button } };
}

export const isAppliance = (d: Device) => d.type === 'oven' || d.type === 'dishwasher' || d.type === 'printer';

// ── Robot vacuum (Roborock and alike): the vacuum entity plus its sensors, selects and map. ──
export const VACUUM_ROLES: Roles = [
  ['battery', /^sensor\..*_battery$/],
  ['status', /^sensor\..*_status$/],
  ['progress', /^sensor\..*cleaning_progress$/],
  ['area', /^sensor\.(?!.*total).*_cleaning_area$/],
  ['time', /^sensor\.(?!.*total).*_cleaning_time$/],
  ['room', /^sensor\..*current_room$/],
  ['lastBegin', /^sensor\..*last_clean_begin$/],
  ['lastEnd', /^sensor\..*last_clean_end$/],
  ['error', /^sensor\..*vacuum_error$/],
  ['dockError', /^sensor\..*dock_error$/],
  ['filter', /^sensor\..*filter_time_left$/],
  ['mainBrush', /^sensor\..*main_brush_time_left$/],
  ['sideBrush', /^sensor\..*side_brush_time_left$/],
  ['sensors', /^sensor\..*_sensor_time_left$/],
  ['strainer', /^sensor\..*strainer_time_left$/],
  ['mode', /^select\..*cleaning_mode$/],
  ['mop', /^select\..*mop_intensity$/],
  ['waterShortage', /^binary_sensor\..*water_shortage$/],
  ['dirtyTank', /^binary_sensor\..*dirty_water_box$/],
  ['cleanTank', /^binary_sensor\..*clean_water_box$/],
  ['map', /^image\..*map/],
];

/** The plain cleaning modes and mop levels the app offers; "custom" and "smart" stay in the Roborock app. */
export const VACUUM_MODES = ['vacuum', 'vac_and_mop', 'mop'];
export const MOP_LEVELS = ['low', 'medium', 'high'];
const ROUTINE_ROOM = /^(room|unknown|none)$/i;

/** Roborock puts the dock on a device of its own; its entities share the vacuum's name ("…_qv_35s_dock_…"). */
export function resolveVacuum(entity: string, rows: Row[]): Parts | null {
  const p = resolveSiblings(entity, rows, VACUUM_ROLES);
  if (!p) return null;
  const dock = `${entity.split('.')[1]}_dock_`;
  for (const r of rows) {
    if (!r.entity_id.split('.')[1].includes(dock)) continue;
    const role = VACUUM_ROLES.find(([, re]) => re.test(r.entity_id))?.[0];
    if (role && !p.parts[role]) p.parts[role] = r.entity_id;
  }
  return p;
}

export function vacuumView(p: Parts, get: Get): Record<string, AttrValue> {
  const x = p.parts;
  const opts = (id?: string) => { const o = id ? get(id)?.attributes.options : undefined; return Array.isArray(o) ? o.filter((v): v is string => typeof v === 'string') : []; };
  const hours = (id?: string) => { const v = num(val(get, id)); return v === null ? null : Math.round(v); };
  const room = val(get, x.room);
  const problem = (id?: string) => (id ? val(get, id) === 'on' : false);
  const errs = [val(get, x.error), val(get, x.dockError)].filter((e): e is string => !!e && !/^(none|ok|no_error)$/i.test(e));
  const cleaning = val(get, x.state) === 'cleaning';
  return {
    detail: val(get, x.status) ?? null,
    progress: cleaning ? num(val(get, x.progress)) : null,
    cleanArea: num(val(get, x.area)) === null ? null : Math.round(num(val(get, x.area))! * 10) / 10,
    cleanMinutes: num(val(get, x.time)) === null ? null : Math.round(num(val(get, x.time))!),
    room: room && !ROUTINE_ROOM.test(room) ? room : null,
    lastBegin: val(get, x.lastBegin) ?? null,
    lastEnd: val(get, x.lastEnd) ?? null,
    battery: num(val(get, x.battery)),
    mode: val(get, x.mode) ?? null,
    modes: opts(x.mode).filter(m => VACUUM_MODES.includes(m)),
    mop: val(get, x.mop) ?? null,
    mopLevels: opts(x.mop).filter(m => MOP_LEVELS.includes(m)),
    errors: errs,
    tanks: [problem(x.dirtyTank) ? 'dirty' : null, problem(x.cleanTank) ? 'clean' : null, problem(x.waterShortage) ? 'robot' : null].filter((v): v is string => !!v),
    /** "part:hours left", e.g. "filter:55". Negative means overdue. */
    care: ['filter', 'mainBrush', 'sideBrush', 'sensors', 'strainer'].flatMap(k => { const h = hours(x[k]); return h === null ? [] : [`${k}:${h}`]; }),
    map: !!x.map && get(x.map) !== undefined && get(x.map)!.state !== 'unavailable',
  };
}

export function planVacuum(p: Parts, get: Get, action: string, value: unknown): ServiceCall {
  const x = p.parts;
  const pick = (id: string | undefined, allowed: string[]) => {
    if (!id) throw new ActionError(409, 'This vacuum has no such setting in Home Assistant.');
    const options = get(id)?.attributes.options;
    if (typeof value !== 'string' || !allowed.includes(value) || !Array.isArray(options) || !options.includes(value)) bad('That setting is not available.');
    return { domain: 'select', service: 'select_option', data: { entity_id: id, option: value } };
  };
  if (action === 'mode') return pick(x.mode, VACUUM_MODES);
  if (action === 'mop') return pick(x.mop, MOP_LEVELS);
  return bad();
}
