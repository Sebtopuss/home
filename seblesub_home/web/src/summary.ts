import type { DeviceView } from './types.ts';
import { t } from './i18n.ts';

export function roomSummary(devices: DeviceView[]) {
  const lights = devices.filter(d => d.type === 'light' || d.type === 'switch');
  const on = lights.filter(d => d.state === 'on').length;
  const climate = devices.find(d => d.type === 'climate' && typeof d.attrs.current === 'number');
  const playing = devices.find(d => (d.type === 'media' || d.type === 'tv') && d.state === 'playing');
  const busy = devices.filter(d => ((d.type === 'oven' || d.type === 'dishwasher') && ['run', 'delayedstart', 'pause'].includes(String(d.attrs.status))) || (d.type === 'printer' && d.attrs.active === true));
  const bits: string[] = [];
  if (lights.length) bits.push(on ? `${on}/${lights.length} ${t('lights on')}` : t('Nothing on'));
  if (climate) bits.push(`${climate.attrs.current}°`);
  if (playing) bits.push(String(playing.attrs.title ?? playing.name));
  for (const d of busy) bits.push(typeof d.attrs.progress === 'number' ? `${d.name} ${d.attrs.progress}%` : d.name);
  return { lit: on > 0 || !!playing || busy.length > 0, text: bits.join(' · ') };
}

export function greeting(now = new Date()) {
  const h = now.getHours();
  return t(h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening');
}
