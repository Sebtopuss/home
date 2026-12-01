/**
 * Home Connect ovens. The configured entity is the oven's "operation state" sensor; its sibling
 * entities (same HA device) are found by role, so adding an oven is one pick in Settings.
 */
import { defaultLimits, type Device } from '../config/schema.ts';
import type { EntityState } from '../ha/client.ts';
import { ActionError, type AttrValue, type ServiceCall } from './adapters.ts';

export type OvenRole = 'state' | 'temperature' | 'door' | 'remoteStart' | 'local' | 'lock' | 'power' | 'program' | 'setpoint' | 'stop' | 'progress' | 'finish';
export interface OvenParts { deviceId: string; parts: Partial<Record<OvenRole, string>> }

const ROLES: [OvenRole, RegExp][] = [
  ['state', /^sensor\..*operation_state$/],
  ['temperature', /^sensor\..*cavity_temperature$/],
  ['door', /^sensor\..*_door$/],
  ['remoteStart', /^binary_sensor\..*remote_start$/],
  ['local', /^binary_sensor\..*local_control$/],
  ['lock', /^switch\..*child_lock$/],
  ['power', /^switch\..*_power$/],
  ['program', /^select\..*selected_program$/],
  ['setpoint', /^number\..*setpoint_temperature$/],
  ['stop', /^button\..*stop_program$/],
  ['progress', /^sensor\..*program_progress$/],
  ['finish', /^sensor\..*finish_time$/],
];
const PREFIX = 'cooking_oven_program_heating_mode_';
const LABELS: Record<string, string> = {
  hot_air: 'Fan oven', top_bottom_heating: 'Top & bottom', top_bottom_heating_eco: 'Top & bottom eco', hot_air_grilling: 'Fan grill',
  pizza_setting: 'Pizza', slow_cook: 'Slow cook', defrost: 'Defrost', bottom_heating: 'Bottom heat', keep_warm: 'Keep warm',
  preheat_ovenware: 'Warm dishes', pre_heating: 'Preheat',
};
export const programLabel = (p: string) => LABELS[p] ?? p.replace(/_/g, ' ');

export function resolveOven(entity: string, rows: { entity_id: string; device_id?: string | null }[]): OvenParts | null {
  const deviceId = rows.find(r => r.entity_id === entity)?.device_id;
  if (!deviceId) return null;
  const parts: OvenParts['parts'] = {};
  for (const r of rows) {
    if (r.device_id !== deviceId) continue;
    const role = ROLES.find(([, re]) => re.test(r.entity_id))?.[0];
    if (role && !parts[role]) parts[role] = r.entity_id;
  }
  parts.state = entity;
  return { deviceId, parts };
}

type Get = (id: string) => EntityState | undefined;
const val = (get: Get, id?: string) => (id ? get(id)?.state : undefined);
const num = (v: unknown) => (v !== undefined && v !== null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

function programs(o: OvenParts, get: Get) {
  const opts = get(o.parts.program ?? '')?.attributes.options;
  const list = Array.isArray(opts) ? opts.filter((x): x is string => typeof x === 'string' && x.startsWith(PREFIX)).map(x => x.slice(PREFIX.length)) : [];
  return list.length ? list : ['hot_air', 'top_bottom_heating', 'pizza_setting', 'hot_air_grilling'];
}

function limits(d: Device, o: OvenParts, get: Get) {
  const l = { ...defaultLimits('oven'), ...d.limits };
  const sp = get(o.parts.setpoint ?? '')?.attributes;
  return { min: Math.max(l.minTemp ?? 50, num(sp?.min) ?? 30), max: Math.min(l.maxTemp ?? 250, num(sp?.max) ?? 275) };
}

/** Why the oven can't be started from a phone right now, or null when it can. */
function blocker(o: OvenParts, get: Get): string | null {
  const p = o.parts;
  if (p.door && val(get, p.door) !== 'closed') return 'Close the oven door first.';
  if (p.remoteStart && val(get, p.remoteStart) !== 'on') return 'Turn on remote start on the oven.';
  if (p.local && val(get, p.local) === 'on') return 'Someone is using the oven’s buttons.';
  if (p.lock && val(get, p.lock) === 'on') return 'The child lock is on.';
  if (p.power && val(get, p.power) !== 'on') return 'Switch the oven on at its front panel first.';
  if (!['ready', 'inactive', 'finished'].includes(val(get, p.state) ?? '')) return 'The oven is busy. Stop it first or check its panel.';
  return null;
}

export function ovenView(d: Device, o: OvenParts, get: Get): Record<string, AttrValue> {
  const p = o.parts;
  const selected = val(get, p.program);
  const { min, max } = limits(d, o, get);
  const why = blocker(o, get);
  return {
    status: val(get, p.state) ?? 'unknown',
    temperature: num(val(get, p.temperature)),
    target: num(val(get, p.setpoint)),
    door: val(get, p.door) ?? null,
    progress: num(val(get, p.progress)),
    finish: val(get, p.finish) ?? null,
    program: selected?.startsWith(PREFIX) ? selected.slice(PREFIX.length) : null,
    programs: programs(o, get),
    programLabels: programs(o, get).map(programLabel),
    min, max,
    ready: why === null,
    blocker: why,
  };
}

const bad = (m: string): never => { throw new ActionError(400, m); };

export function planOven(d: Device, o: OvenParts, get: Get, action: string, value: unknown): ServiceCall {
  if (action === 'stop') {
    if (value !== undefined && value !== null) bad('That control is not allowed.');
    if (!o.parts.stop) throw new ActionError(409, 'This oven has no stop button in Home Assistant.');
    return { domain: 'button', service: 'press', data: { entity_id: o.parts.stop } };
  }
  if (action !== 'start') bad('That control is not allowed.');
  const v = (value && typeof value === 'object' && !Array.isArray(value) ? value : bad('Review the oven settings first.')) as Record<string, unknown>;
  if (Object.keys(v).some(k => !['program', 'temperature', 'minutes', 'confirmed'].includes(k))) bad('That control is not allowed.');
  if (v.confirmed !== true) bad('Confirm the oven settings before starting.');
  const { min, max } = limits(d, o, get);
  if (typeof v.program !== 'string' || !programs(o, get).includes(v.program)) bad('That oven program is not available.');
  if (!Number.isInteger(v.temperature) || (v.temperature as number) < min || (v.temperature as number) > max) bad(`Choose ${min}–${max} °C.`);
  if (!Number.isInteger(v.minutes) || (v.minutes as number) < 1 || (v.minutes as number) > 240) bad('Choose 1–240 minutes.');
  const why = blocker(o, get);
  if (why) throw new ActionError(409, why);
  return { domain: 'home_connect', service: 'set_program_and_options', data: {
    device_id: o.deviceId, affects_to: 'active_program', program: PREFIX + v.program,
    cooking_oven_option_setpoint_temperature: v.temperature, b_s_h_common_option_duration: (v.minutes as number) * 60,
  } };
}
