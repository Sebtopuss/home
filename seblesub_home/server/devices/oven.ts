/**
 * Home Connect ovens. The configured entity is the oven's "operation state" sensor; its sibling
 * entities (same HA device) are found by role, so adding an oven is one pick in Settings.
 */
import { defaultLimits, type Device } from '../config/schema.ts';
import type { EntityState } from '../ha/client.ts';
import { ActionError, type AttrValue, type ServiceCall } from './adapters.ts';

export type OvenRole = 'state' | 'temperature' | 'door' | 'remoteStart' | 'local' | 'lock' | 'power' | 'program' | 'setpoint' | 'stop' | 'progress' | 'finish' | 'pause' | 'resume' | 'active';
/**
 * `dash` is set when Home Assistant has the oven scripts and helpers from the "new dash AI" dashboard
 * (script.<oven>_start, input_select.<oven>_phase …). Then the app drives the oven exactly like that
 * dashboard does: through those scripts, with preheat, "food is in", +5/+10 min and the cookbook.
 */
export interface OvenDash { start: string; stop?: string; addTime?: string; foodIn?: string; cook?: string; phase?: string; mode?: string; temp?: string; time?: string; preheat?: string; recipes: string[] }
export interface OvenParts { deviceId: string; parts: Partial<Record<OvenRole, string>>; dash?: OvenDash }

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
  ['pause', /^button\..*pause_program$/],
  ['resume', /^button\..*resume_program$/],
  ['active', /^select\..*active_program$/],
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
  const dash = resolveDash(entity, rows);
  return dash ? { deviceId, parts, dash } : { deviceId, parts };
}

function resolveDash(entity: string, rows: { entity_id: string }[]): OvenDash | undefined {
  const ids = new Set(rows.map(r => r.entity_id));
  const base = entity.split('.')[1].replace(/_operation_state$/, '');
  const has = (id: string) => (ids.has(id) ? id : undefined);
  const start = has(`script.${base}_start`);
  if (!start) return undefined;
  return {
    start, stop: has(`script.${base}_stop`), addTime: has(`script.${base}_add_time`), foodIn: has(`script.${base}_start_cooking_timer`),
    cook: has(`script.${base}_cookbook_cook`), phase: has(`input_select.${base}_phase`), mode: has(`input_select.${base}_mode`),
    temp: has(`input_number.${base}_temperature`), time: has(`input_number.${base}_cook_time`), preheat: has(`input_boolean.${base}_preheat_first`),
    recipes: Array.from({ length: 8 }, (_, i) => `input_text.${base}_recipe_${i + 1}`).filter(id => ids.has(id)),
  };
}

/** The quick starts from the dashboard. */
export const OVEN_PRESETS: { id: string; name: string; mode: string; temperature?: number; minutes: number; preheat: boolean }[] = [
  { id: 'pizza', name: 'Pizza', mode: 'Normal heat', temperature: 220, minutes: 12, preheat: true },
  { id: 'fries', name: 'Fries', mode: 'Air fry', temperature: 200, minutes: 18, preheat: false },
  { id: 'snacks', name: 'Oven snacks', mode: '4D hot air', temperature: 200, minutes: 15, preheat: true },
  { id: 'cake', name: 'Cake & baking', mode: 'Normal heat', temperature: 175, minutes: 35, preheat: true },
  { id: 'roast', name: 'Roast', mode: '4D hot air', temperature: 180, minutes: 60, preheat: true },
  { id: 'reheat', name: 'Reheat', mode: 'Microwave 600 W', minutes: 2, preheat: false },
];
export interface Recipe { slot: number; name: string; mode: string; temperature: number; minutes: number; preheat: boolean }
export function parseRecipe(slot: number, raw: string | undefined): Recipe | null {
  const r = (raw ?? '').split('|');
  if (r.length !== 5 || !r[0].trim()) return null;
  return { slot, name: r[0].trim().slice(0, 40), mode: r[1], temperature: Number.parseInt(r[2], 10) || 180, minutes: Number.parseInt(r[3], 10) || 0, preheat: r[4] === '1' };
}
const isMicrowave = (mode: string) => mode.startsWith('Microwave');
export function describe(x: { mode: string; temperature?: number; minutes: number; preheat: boolean }) {
  return [x.mode, isMicrowave(x.mode) || !x.temperature ? null : `${x.temperature}°C`, x.minutes > 0 ? `${x.minutes} min` : null, x.preheat && !isMicrowave(x.mode) ? 'preheat' : null].filter(Boolean).join(' · ');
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
  // Home Connect only reports the real range while the oven is on; offline it shows a 0–100 placeholder.
  const spState = get(o.parts.setpoint ?? '');
  const sp = spState && !['unavailable', 'unknown'].includes(spState.state) && (num(spState.attributes.max) ?? 0) > 100 ? spState.attributes : undefined;
  return { min: Math.max(l.minTemp ?? 50, num(sp?.min) ?? 30), max: Math.min(l.maxTemp ?? 250, num(sp?.max) ?? 275) };
}

/** Why the oven can't be started from a phone right now, or null when it can. */
function blocker(o: OvenParts, get: Get): string | null {
  const p = o.parts;
  if (p.door && val(get, p.door) !== 'closed') return 'Close the oven door first.';
  if (p.remoteStart && val(get, p.remoteStart) !== 'on') return 'Turn on remote start on the oven.';
  if (p.local && val(get, p.local) === 'on') return 'Someone is using the oven’s buttons.';
  if (p.lock && val(get, p.lock) === 'on') return 'The child lock is on.';
  if (!o.dash && p.power && val(get, p.power) !== 'on') return 'Switch the oven on at its front panel first.';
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
    ...(o.dash ? dashView(o, get) : {}),
  };
}

function dashView(o: OvenParts, get: Get): Record<string, AttrValue> {
  const dash = o.dash!;
  const opts = get(dash.mode ?? '')?.attributes.options;
  const modes = Array.isArray(opts) ? opts.filter((x): x is string => typeof x === 'string') : [];
  const recipes = dash.recipes.map((id, i) => parseRecipe(i + 1, get(id)?.state)).filter((r): r is Recipe => !!r);
  const active = val(get, o.parts.active);
  return {
    dash: true,
    phase: val(get, dash.phase) ?? 'Idle',
    modes, mode: val(get, dash.mode) ?? modes[0] ?? null,
    defTemp: num(val(get, dash.temp)), defTime: num(val(get, dash.time)), defPreheat: val(get, dash.preheat) === 'on',
    presets: OVEN_PRESETS.map(p => p.id), presetNames: OVEN_PRESETS.map(p => p.name), presetLines: OVEN_PRESETS.map(describe),
    recipeSlots: recipes.map(r => String(r.slot)), recipeNames: recipes.map(r => r.name), recipeLines: recipes.map(describe),
    canPause: !!o.parts.pause, canResume: !!o.parts.resume, canAddTime: !!dash.addTime, canFoodIn: !!dash.foodIn,
    activeProgram: active && !['unknown', 'unavailable'].includes(active) ? active.replace(/^cooking_oven_program_(heating_mode_)?/, '').replace(/_/g, ' ') : null,
  };
}

const bad = (m: string): never => { throw new ActionError(400, m); };

const runScript = (id: string, variables: Record<string, unknown> = {}): ServiceCall => ({ domain: 'script', service: 'turn_on', data: { entity_id: id, ...(Object.keys(variables).length ? { variables } : {}) } });
const press = (id: string): ServiceCall => ({ domain: 'button', service: 'press', data: { entity_id: id } });
const obj = (value: unknown) => (value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : bad('Review the oven settings first.'));
const onlyKeys = (v: Record<string, unknown>, keys: string[]) => { if (Object.keys(v).some(k => !keys.includes(k))) bad('That control is not allowed.'); };
const noValue = (value: unknown) => { if (value !== undefined && value !== null) bad('That control is not allowed.'); };

export function planOven(d: Device, o: OvenParts, get: Get, action: string, value: unknown): ServiceCall {
  if (o.dash) return planDash(d, o, get, action, value);
  if (action === 'stop') {
    noValue(value);
    if (!o.parts.stop) throw new ActionError(409, 'This oven has no stop button in Home Assistant.');
    return press(o.parts.stop);
  }
  if (action !== 'start') bad('That control is not allowed.');
  const v = obj(value);
  onlyKeys(v, ['program', 'temperature', 'minutes', 'confirmed']);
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

function planDash(d: Device, o: OvenParts, get: Get, action: string, value: unknown): ServiceCall {
  const dash = o.dash!;
  const state = val(get, o.parts.state) ?? '';
  const running = ['run', 'pause', 'delayedstart'].includes(state);
  const mustStart = () => { const why = blocker(o, get); if (why) throw new ActionError(409, why); };
  switch (action) {
    case 'start': {
      const v = obj(value);
      onlyKeys(v, ['mode', 'temperature', 'minutes', 'preheat', 'confirmed']);
      if (v.confirmed !== true) bad('Confirm the oven settings before starting.');
      const opts = get(dash.mode ?? '')?.attributes.options;
      const modes = Array.isArray(opts) ? opts : OVEN_PRESETS.map(p => p.mode);
      if (typeof v.mode !== 'string' || !modes.includes(v.mode)) bad('That oven mode is not available.');
      const mw = isMicrowave(v.mode as string);
      const { min, max } = limits(d, o, get);
      if (!mw && (!Number.isInteger(v.temperature) || (v.temperature as number) < min || (v.temperature as number) > max || (v.temperature as number) % 5 !== 0)) bad(`Choose ${min}–${max} °C.`);
      if (!Number.isInteger(v.minutes) || (v.minutes as number) < (mw ? 1 : 0) || (v.minutes as number) > 240) bad(mw ? 'Choose 1–240 minutes.' : 'Choose 0–240 minutes (0 = no timer).');
      if (typeof v.preheat !== 'boolean') bad('Say whether to preheat.');
      mustStart();
      return runScript(dash.start, { mode: v.mode, minutes: v.minutes, preheat: v.preheat && !mw, ...(mw ? {} : { temperature: v.temperature }) });
    }
    case 'preset': {
      const v = obj(value); onlyKeys(v, ['id', 'confirmed']);
      if (v.confirmed !== true) bad('Confirm the oven settings before starting.');
      const p = OVEN_PRESETS.find(x => x.id === v.id) ?? bad('That quick start does not exist.');
      const { min, max } = limits(d, o, get);
      if (p.temperature !== undefined && (p.temperature < min || p.temperature > max)) throw new ActionError(403, `The owner limited the oven to ${min}–${max} °C.`);
      mustStart();
      return runScript(dash.start, { mode: p.mode, minutes: p.minutes, preheat: p.preheat, ...(p.temperature !== undefined ? { temperature: p.temperature } : {}) });
    }
    case 'recipe': {
      const v = obj(value); onlyKeys(v, ['slot', 'confirmed']);
      if (v.confirmed !== true) bad('Confirm the oven settings before starting.');
      const slot = Number.isInteger(v.slot) ? v.slot as number : bad('That recipe does not exist.');
      const id = dash.recipes.find(x => x.endsWith(`_recipe_${slot}`));
      const r = parseRecipe(slot, id ? get(id)?.state : undefined) ?? bad('That recipe does not exist.');
      const { min, max } = limits(d, o, get);
      if (!isMicrowave(r.mode) && (r.temperature < min || r.temperature > max)) throw new ActionError(403, `The owner limited the oven to ${min}–${max} °C.`);
      mustStart();
      return dash.cook ? runScript(dash.cook, { slot }) : runScript(dash.start, { mode: r.mode, minutes: r.minutes, preheat: r.preheat, temperature: r.temperature });
    }
    case 'food_in':
      noValue(value);
      if (!dash.foodIn || val(get, dash.phase) !== 'Ready for food') throw new ActionError(409, 'The oven isn’t waiting for food right now.');
      return runScript(dash.foodIn);
    case 'add_time':
      if (value !== 5 && value !== 10) bad('Add 5 or 10 minutes.');
      if (!dash.addTime || !running) throw new ActionError(409, 'The oven isn’t running.');
      return runScript(dash.addTime, { minutes: value });
    case 'pause':
      noValue(value);
      if (!o.parts.pause || state !== 'run') throw new ActionError(409, 'The oven isn’t running.');
      return press(o.parts.pause);
    case 'resume':
      noValue(value);
      if (!o.parts.resume || state !== 'pause') throw new ActionError(409, 'The oven isn’t paused.');
      return press(o.parts.resume);
    case 'stop':
      noValue(value);
      if (dash.stop) return runScript(dash.stop);
      if (o.parts.stop) return press(o.parts.stop);
      throw new ActionError(409, 'This oven has no stop button in Home Assistant.');
  }
  return bad('That control is not allowed.');
}
