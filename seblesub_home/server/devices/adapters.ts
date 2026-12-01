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
const TV_BUTTONS = ['UP', 'DOWN', 'LEFT', 'RIGHT', 'ENTER', 'BACK', 'HOME', 'MENU', 'INFO', 'EXIT', 'CHANNELUP', 'CHANNELDOWN'];
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);
const strList = (v: unknown, max = 50) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, max) : []);
const isAvailable = (s: EntityState | undefined): s is EntityState => !!s && s.state !== 'unavailable' && s.state !== 'unknown';
const limitsOf = (d: Device) => ({ ...defaultLimits(d.type), ...d.limits });
const colorable = (a: Record<string, unknown>) => strList(a.supported_color_modes).some(m => COLOR_MODES.includes(m));
/** Short, stable token that changes when the artwork changes, so phones refetch it; never the HA URL itself (it holds a token). */
export const artKey = (url: string) => { let h = 0; for (let i = 0; i < url.length; i++) h = (h * 31 + url.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
const hex = (rgb: unknown) => (Array.isArray(rgb) && rgb.length === 3 ? '#' + rgb.map(v => Math.max(0, Math.min(255, Number(v) || 0)).toString(16).padStart(2, '0')).join('') : null);

function attrsFor(d: Device, s: EntityState): Record<string, AttrValue> {
  const a = s.attributes;
  switch (d.type) {
    case 'light': {
      const modes = strList(a.supported_color_modes);
      const ct = modes.includes('color_temp');
      return {
        brightness: Math.round(((num(a.brightness) ?? 0) * 100) / 255), dimmable: modes.some(m => m !== 'onoff' && m !== 'unknown'), colorable: colorable(a), color: hex(a.rgb_color),
        warmth: ct, kelvin: ct ? num(a.color_temp_kelvin) : null, minKelvin: ct ? num(a.min_color_temp_kelvin) ?? 2000 : null, maxKelvin: ct ? num(a.max_color_temp_kelvin) ?? 6500 : null,
      };
    }
    case 'climate': {
      const l = limitsOf(d);
      return { current: num(a.current_temperature), target: num(a.temperature), min: l.minTemp ?? null, max: l.maxTemp ?? null, mode: s.state, modes: strList(a.hvac_modes).filter(m => m === 'heat' || m === 'off'), action: str(a.hvac_action), humidity: num(a.current_humidity) };
    }
    case 'tv':
    case 'pc':
    case 'console':
    case 'media': {
      const vol = num(a.volume_level);
      return {
        volume: vol === null ? null : Math.round(vol * 100), muted: a.is_volume_muted === true, title: str(a.media_title), artist: str(a.media_artist),
        album: str(a.media_album_name), series: str(a.media_series_title), app: str(a.app_name), source: str(a.source), sources: strList(a.source_list, 80),
        maxVolume: limitsOf(d).maxVolume ?? 60, art: typeof a.entity_picture === 'string' ? artKey(a.entity_picture) : null,
        position: num(a.media_position), duration: num(a.media_duration), positionAt: str(a.media_position_updated_at),
        shuffle: typeof a.shuffle === 'boolean' ? a.shuffle : null, repeat: str(a.repeat),
      };
    }
    case 'vacuum': return { status: s.state, battery: num(a.battery_level), fanSpeed: str(a.fan_speed), fanSpeeds: strList(a.fan_speed_list) };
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
      if (action === 'color_temp') {
        const modes = strList(a.supported_color_modes);
        if (!modes.includes('color_temp')) bad('This light has no warm/cool setting.');
        const lo = num(a.min_color_temp_kelvin) ?? 2000, hi = num(a.max_color_temp_kelvin) ?? 6500;
        return call('light', 'turn_on', { color_temp_kelvin: intIn(value, lo, hi, `Choose ${lo}–${hi} K.`) });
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
    case 'pc':
    case 'console':
    case 'media': {
      const cap = limitsOf(d).maxVolume ?? 60;
      if (action === 'volume') return call('media_player', 'volume_set', { volume_level: intIn(value, 0, cap, `Volume is capped at ${cap} %.`) / 100 });
      if (action === 'mute') { needsNoValue(value); return call('media_player', 'volume_mute', { is_volume_muted: a.is_volume_muted !== true }); }
      if (action === 'play_pause') { needsNoValue(value); return call('media_player', 'media_play_pause'); }
      if (action === 'next') { needsNoValue(value); return call('media_player', 'media_next_track'); }
      if (action === 'previous') { needsNoValue(value); return call('media_player', 'media_previous_track'); }
      if (d.type === 'media' && action === 'shuffle') return call('media_player', 'shuffle_set', { shuffle: bool(value) });
      if (d.type === 'media' && action === 'repeat') {
        if (value !== 'off' && value !== 'all' && value !== 'one') bad();
        return call('media_player', 'repeat_set', { repeat: value });
      }
      if ((d.type === 'tv' || d.type === 'console') && action === 'power') return call('media_player', bool(value) ? 'turn_on' : 'turn_off');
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
      if (action === 'start' || action === 'pause' || action === 'return_to_base' || action === 'locate') { needsNoValue(value); return call('vacuum', action); }
      if (action === 'fan_speed') {
        if (typeof value !== 'string' || !strList(a.fan_speed_list).includes(value)) bad('That suction level is not available.');
        return call('vacuum', 'set_fan_speed', { fan_speed: value });
      }
      break;
    case 'scene':
    case 'script':
      if (action === 'activate') { needsNoValue(value); return call(d.type, 'turn_on'); }
      break;
  }
  return bad();
}
