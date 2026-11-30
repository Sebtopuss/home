/** Invented demo house: used by `npm run demo` and tests. No real entity ids. */
import type { Config } from './config/schema.ts';
import type { EntityState } from './ha/client.ts';

export function demoConfig(): Config {
  return {
    version: 1,
    rooms: [
      { id: 'living', name: 'Living room', icon: 'sofa' },
      { id: 'kitchen', name: 'Kitchen', icon: 'cooking' },
      { id: 'guest', name: 'Guest room', icon: 'bed' },
      { id: 'outside', name: 'Outside', icon: 'tree' },
      { id: 'master', name: 'Master bedroom', icon: 'moon' },
    ],
    devices: [
      { id: 'couch', entity: 'light.demo_couch', type: 'light', name: 'Couch spot', room: 'living', audience: 'guest' },
      { id: 'spot-2', entity: 'light.demo_spot_2', type: 'light', name: 'Spot 2', room: 'living', audience: 'guest' },
      { id: 'heating', entity: 'climate.demo_thermostat', type: 'climate', name: 'Heating', room: 'living', audience: 'guest', limits: { minTemp: 18, maxTemp: 22 } },
      { id: 'fan', entity: 'switch.demo_fan', type: 'fan', name: 'Fan', room: 'living', audience: 'guest' },
      { id: 'tv', entity: 'media_player.demo_tv', type: 'tv', name: 'LG TV', room: 'living', audience: 'guest', limits: { maxVolume: 60 } },
      { id: 'robot', entity: 'vacuum.demo_robot', type: 'vacuum', name: 'Robot vacuum', room: 'living', audience: 'guest' },
      { id: 'kitchen-spot', entity: 'light.demo_kitchen', type: 'light', name: 'Kitchen spot', room: 'kitchen', audience: 'guest' },
      { id: 'kitchen-speaker', entity: 'media_player.demo_kitchen_speaker', type: 'media', name: 'Kitchen speaker', room: 'kitchen', audience: 'guest', limits: { maxVolume: 60 } },
      { id: 'dishwasher', entity: 'binary_sensor.demo_dishwasher_door', type: 'binary_sensor', name: 'Dishwasher door', room: 'kitchen', audience: 'guest' },
      { id: 'guest-light', entity: 'light.demo_guest', type: 'light', name: 'Guest room light', room: 'guest', audience: 'guest' },
      { id: 'night-light', entity: 'input_boolean.demo_night_light', type: 'switch', name: 'Night light', room: 'guest', audience: 'guest' },
      { id: 'garden', entity: 'light.demo_garden', type: 'light', name: 'Garden lamp', room: 'outside', audience: 'guest' },
      { id: 'outside-temp', entity: 'sensor.demo_outside_temp', type: 'sensor', name: 'Temperature', room: 'outside', audience: 'guest' },
      { id: 'bed-strip', entity: 'light.demo_bed_strip', type: 'light', name: 'Bed light strip', room: 'master', audience: 'owner' },
      { id: 'bed-tv', entity: 'media_player.demo_bed_tv', type: 'tv', name: 'Bedroom TV', room: 'master', audience: 'owner', limits: { maxVolume: 50 } },
      { id: 'goodnight', entity: 'script.demo_goodnight', type: 'script', name: 'Goodnight', room: 'master', audience: 'owner' },
      { id: 'reading', entity: 'scene.demo_reading', type: 'scene', name: 'Reading', room: 'master', audience: 'owner' },
    ],
    quickActions: [
      { id: 'movie', entity: 'scene.demo_movie', name: 'Movie time', icon: 'film', audience: 'guest' },
      { id: 'all-off', entity: 'script.demo_all_off', name: 'All off downstairs', icon: 'power', audience: 'guest' },
    ],
    welcome: { en: 'Make yourself at home. Everything here works on the home Wi-Fi.', nl: 'Voel je thuis. Alles hier werkt op de wifi thuis.' },
    pup: { enabled: true, guestChat: true },
  };
}

const pretty = (id: string) => id.split('.')[1].replace(/^demo_/, '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
const s = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): EntityState => ({ entity_id, state, attributes: { friendly_name: pretty(entity_id), ...attributes } });

export function demoStates(): EntityState[] {
  const rgb = { supported_color_modes: ['rgb'], brightness: 180, rgb_color: [255, 190, 120] };
  const dim = { supported_color_modes: ['brightness'], brightness: 120 };
  return [
    s('light.demo_couch', 'on', rgb), s('light.demo_spot_2', 'off', dim), s('light.demo_kitchen', 'off', dim),
    s('light.demo_guest', 'off', rgb), s('light.demo_garden', 'on', dim), s('light.demo_bed_strip', 'off', rgb), s('light.demo_porch', 'off', dim),
    s('climate.demo_thermostat', 'heat', { hvac_modes: ['heat', 'off'], temperature: 20.5, current_temperature: 21.2 }),
    s('switch.demo_fan', 'off'), s('input_boolean.demo_night_light', 'off'),
    s('media_player.demo_tv', 'on', { volume_level: 0.18, is_volume_muted: false, source: 'Netflix', source_list: ['HDMI 1', 'Netflix', 'YouTube', 'Plex'], media_title: 'Planet Earth' }),
    s('media_player.demo_kitchen_speaker', 'paused', { volume_level: 0.3, media_title: 'Sunday Morning', media_artist: 'Maroon Five' }),
    s('media_player.demo_bed_tv', 'off', { source_list: ['Plex', 'Netflix'] }),
    s('vacuum.demo_robot', 'docked', { battery_level: 100 }),
    s('binary_sensor.demo_dishwasher_door', 'off'),
    s('sensor.demo_outside_temp', '8.4', { unit_of_measurement: '°C' }),
    s('script.demo_goodnight', 'off'), s('script.demo_all_off', 'off'),
    s('scene.demo_reading', 'scening'), s('scene.demo_movie', 'scening'),
    s('sensor.pup_ai_app_thought', 'The Roborock and I are not on speaking terms.', { mood: 'curious', expression: 'side-eye' }),
  ];
}

const REPLIES = [
  'Woof! Top left kitchen cupboard. You did not hear it from me.',
  'Drizzle until noon, then sunny-ish. Perfect nap weather.',
  'I am a very good boy, thank you for noticing.',
  'The Roborock started it.',
];

/** A stand-in for the Pup AI add-on so the demo chat answers. */
export const demoPupFetch = (async (_url: string, init: RequestInit = {}) => {
  if ((init.method ?? 'GET') === 'GET') return new Response(JSON.stringify({ ready: true }), { status: 200 });
  const body = JSON.parse(String(init.body ?? '{}')) as { message?: string };
  const reply = REPLIES[(body.message ?? '').length % REPLIES.length];
  await new Promise(r => setTimeout(r, 600));
  return new Response(JSON.stringify({ reply }), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
