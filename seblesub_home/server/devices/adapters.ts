/**
 * Typed device adapters: the only way a phone can make Home Assistant do anything.
 * Each type has a fixed set of actions and checks every value against the device's limits.
 */
import { defaultLimits, type Device, type DeviceType } from '../config/schema.ts';
import type { EntityState } from '../ha/client.ts';

export type AttrValue = string | number | boolean | string[] | null;
export interface DeviceView { id: string; type: DeviceType; name: string; room: string; available: boolean; state: string; attrs: Record<string, AttrValue> }
export interface ServiceCall { domain: string; service: string; data: Record<string, unknown> }

export class ActionError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const bad = (message = 'That control is not allowed.'): never => { throw new ActionError(400, message); };
const COLOR_MODES = ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'];
const TV_BUTTONS = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'ENTER', 'BACK', 'HOME'];
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);
const strList = (v: unknown, max = 50) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : []);
const isAvailable = (s: EntityState | undefined): s is EntityState => !!s && s.state !== 'unavailable' && s.state !== 'unknown';
const limitsOf = (d: Device) => ({ ...defaultLimits(d.type), ...d.limits });
const colorable = (a: Record<string, unknown>) => strList(a.supported_color_modes).some(m => COLOR_MODES.includes(m));
const hex = (rgb: unknown) => (Array.isArray(rgb) && rgb.length === 3 ? '#' + rgb.map(v => Math.max(0, Math.min(255, Number(v) || 0)).toString(16).padStart(2, '0')).join('') : null);

function attrsFor(d: Device, s: EntityState): Record<string, AttrValue> {
  const a = s.attributes;
  switch (d.type) {
    case 'light': {
      const modes = strList(a.supported_color_modes);
      return { brightness: Math.round(((num(a.brightness) ?? 0) * 100) / 255), dimmable: modes.some(m => m !== 'onoff' && m !== 'unknown'), colorable: colorable(a), color: hex(a.rgb_color) };
    }
    case 'climate': {
      const l = limitsOf(d);
      return { current: num(a.current_temperature), target: num(a.temperature), min: l.minTemp ?? null, max: l.maxTemp ?? null, mode: s.state, modes: strList(a.hvac_modes).filter(m => m === 'heat' || m === 'off') };
    }
    case 'tv':
    case 'media': {
      const vol = num(a.volume_level);
      return { volume: vol === null ? null : Math.round(vol * 100), muted: a.is_volume_muted === true, title: str(a.media_title), artist: str(a.media_artist), source: str(a.source), sources: strList(a.source_list), maxVolume: limitsOf(d).maxVolume ?? 60 };
    }
    case 'vacuum': return { status: s.state, battery: num(a.battery_level) };
    case 'sensor': return { value: s.state, unit: str(a.unit_of_measurement) };
    default: return {};
  }
}

export function toView(d: Device, s: EntityState | undefined): DeviceView {
  const base = { id: d.id, type: d.type, name: d.name, room: d.room };
  if (!isAvailable(s)) return { ...base, available: false, state: 'unavailable', attrs: {} };
  return { ...base, available: true, state: s.state, attrs: attrsFor(d, s) };
}

function needsNoValue(value: unknown) { if (value !== undefined && value !== null) bad(); }
function bool(value: unknown) { return typeof value === 'boolean' ? value : bad(); }
function intIn(value: unknown, min: number, max: number, message: string) {
  return Number.isInteger(value) && (value as number) >= min && (value as number) <= max ? value as number : bad(message);
}

export function planAction(d: Device, s: EntityState | undefined, action: string, value: unknown): ServiceCall {
  const entity_id = d.entity;
  const domain = entity_id.split('.')[0];
  const call = (dom: string, service: string, extra: Record<string, unknown> = {}): ServiceCall => ({ domain: dom, service, data: { entity_id, ...extra } });

  // TV power-on is the one action that makes sense while a device is "off"; everything needs it reachable though.
  if (!isAvailable(s)) throw new ActionError(409, 'This device is unavailable right now.');
  const a = s.attributes;

  switch (d.type) {
    case 'light':
      if (action === 'toggle') return call('light', bool(value) ? 'turn_on' : 'turn_off');
      if (action === 'brightness') return call('light', 'turn_on', { brightness_pct: intIn(value, 1, 100, 'Brightness must be 1–100 %.') });
      if (action === 'color') {
        if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value) || !colorable(a)) bad('This light cannot show that colour.');
        const v = value as string;
        return call('light', 'turn_on', { rgb_color: [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)) });
      }
      break;
    case 'switch':
    case 'fan':
      if (action === 'toggle') return call(domain, bool(value) ? 'turn_on' : 'turn_off');
      break;
    case 'climate': {
      const l = limitsOf(d);
      if (action === 'temperature') {
        const t = num(value);
        if (t === null || t < (l.minTemp ?? 18) || t > (l.maxTemp ?? 22) || Math.round(t * 2) !== t * 2) bad(`Choose ${l.minTemp}–${l.maxTemp} °C.`);
        return call('climate', 'set_temperature', { temperature: t });
      }
      if (action === 'mode') {
        if ((value !== 'heat' && value !== 'off') || !strList(a.hvac_modes).includes(value)) bad('That heating mode is not available.');
        return call('climate', 'set_hvac_mode', { hvac_mode: value });
      }
      break;
    }
    case 'tv':
    case 'media': {
      const cap = limitsOf(d).maxVolume ?? 60;
      if (action === 'volume') return call('media_player', 'volume_set', { volume_level: intIn(value, 0, cap, `Volume is capped at ${cap} %.`) / 100 });
      if (action === 'mute') { needsNoValue(value); return call('media_player', 'volume_mute', { is_volume_muted: a.is_volume_muted !== true }); }
      if (action === 'play_pause') { needsNoValue(value); return call('media_player', 'media_play_pause'); }
      if (d.type === 'media' && action === 'next') { needsNoValue(value); return call('media_player', 'media_next_track'); }
      if (d.type === 'media' && action === 'previous') { needsNoValue(value); return call('media_player', 'media_previous_track'); }
      if (d.type === 'tv' && action === 'power') return call('media_player', bool(value) ? 'turn_on' : 'turn_off');
      if (d.type === 'tv' && action === 'source') {
        if (typeof value !== 'string' || !strList(a.source_list).includes(value)) bad('That app or input is not available on this TV.');
        return call('media_player', 'select_source', { source: value });
      }
      if (d.type === 'tv' && action === 'button') {
        if (typeof value !== 'string' || !TV_BUTTONS.includes(value)) bad();
        return call('webostv', 'button', { button: value });
      }
      break;
    }
    case 'vacuum':
      if (action === 'start' || action === 'pause' || action === 'return_to_base') { needsNoValue(value); return call('vacuum', action); }
      break;
    case 'scene':
    case 'script':
      if (action === 'activate') { needsNoValue(value); return call(d.type, 'turn_on'); }
      break;
  }
  return bad();
}
