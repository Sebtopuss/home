import type { DeviceView } from './types.ts';
import { t } from './i18n.ts';

/** One short line per room: lights first, then anything running. Temperature has its own line. */
export function roomSummary(devices: DeviceView[]) {
  const lights = devices.filter(d => d.type === 'light' || d.type === 'switch');
  const on = lights.filter(d => d.state === 'on').length;
  const busy = devices.filter(d => ((d.type === 'oven' || d.type === 'dishwasher') && ['run', 'delayedstart', 'pause'].includes(String(d.attrs.status))) || (d.type === 'printer' && d.attrs.active === true));
  const tv = devices.some(d => d.type === 'tv' && d.available && !['off', 'standby'].includes(d.state));
  const music = devices.some(d => d.type === 'media' && d.state === 'playing');
  const bits: string[] = [];
  if (lights.length) bits.push(on === 0 ? t('Lights off') : on === lights.length ? (lights.length === 1 ? t('Light on') : t('All lights on')) : `${on} ${t('of')} ${lights.length} ${t('lights on')}`);
  if (tv) bits.push(t('TV on'));
  else if (music) bits.push(t('Music playing'));
  for (const d of busy) bits.push(typeof d.attrs.progress === 'number' ? `${d.name} ${d.attrs.progress}%` : d.name);
  return { lit: on > 0, text: bits.join(' · ') };
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  return t(h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
}
