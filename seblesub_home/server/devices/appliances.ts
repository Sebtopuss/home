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
