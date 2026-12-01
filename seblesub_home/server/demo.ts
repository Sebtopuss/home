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
      { id: 'study', name: 'Study', icon: 'desk' },
    ],
    devices: [
      { id: 'couch', entity: 'light.demo_couch', type: 'light', name: 'Couch spot', room: 'living', audience: 'guest' },
      { id: 'spot-2', entity: 'light.demo_spot_2', type: 'light', name: 'Spot 2', room: 'living', audience: 'guest' },
      { id: 'heating', entity: 'climate.demo_thermostat', type: 'climate', name: 'Heating', room: 'living', audience: 'guest', limits: { minTemp: 18, maxTemp: 22 } },
      { id: 'fan', entity: 'switch.demo_fan', type: 'fan', name: 'Fan', room: 'living', audience: 'guest' },
      { id: 'tv', entity: 'media_player.demo_tv', type: 'tv', name: 'LG TV', room: 'living', audience: 'guest', limits: { maxVolume: 60 } },
      { id: 'xbox', entity: 'media_player.demo_xbox', type: 'console', name: 'Xbox', room: 'living', audience: 'guest' },
      { id: 'robot', entity: 'vacuum.demo_robot', type: 'vacuum', name: 'Robot vacuum', room: 'living', audience: 'guest' },
      { id: 'kitchen-spot', entity: 'light.demo_kitchen', type: 'light', name: 'Kitchen spot', room: 'kitchen', audience: 'guest' },
      { id: 'kitchen-speaker', entity: 'media_player.demo_kitchen_speaker', type: 'media', name: 'Kitchen speaker', room: 'kitchen', audience: 'guest', limits: { maxVolume: 60 } },
      { id: 'oven', entity: 'sensor.demo_oven_operation_state', type: 'oven', name: 'Oven', room: 'kitchen', audience: 'guest', limits: { minTemp: 50, maxTemp: 250 } },
      { id: 'dishwasher', entity: 'sensor.demo_dishwasher_operation_state', type: 'dishwasher', name: 'Dishwasher', room: 'kitchen', audience: 'guest' },
      { id: 'guest-light', entity: 'light.demo_guest', type: 'light', name: 'Guest room light', room: 'guest', audience: 'guest' },
      { id: 'night-light', entity: 'input_boolean.demo_night_light', type: 'switch', name: 'Night light', room: 'guest', audience: 'guest' },
      { id: 'guest-alarm', entity: 'automation.demo_guest_motion_lights', type: 'alarm', name: 'Wake-up alarm', room: 'guest', audience: 'guest' },
      { id: 'printer', entity: 'sensor.demo_printer_print_status', type: 'printer', name: '3D printer', room: 'guest', audience: 'guest' },
      { id: 'garden', entity: 'light.demo_garden', type: 'light', name: 'Garden lamp', room: 'outside', audience: 'guest' },
      { id: 'back-door', entity: 'binary_sensor.demo_back_door', type: 'binary_sensor', name: 'Back door', room: 'outside', audience: 'guest' },
      { id: 'outside-temp', entity: 'sensor.demo_outside_temp', type: 'sensor', name: 'Temperature', room: 'outside', audience: 'guest' },
      { id: 'bed-strip', entity: 'light.demo_bed_strip', type: 'light', name: 'Bed light strip', room: 'master', audience: 'owner' },
      { id: 'bed-tv', entity: 'media_player.demo_bed_tv', type: 'tv', name: 'Bedroom TV', room: 'master', audience: 'owner', limits: { maxVolume: 50 } },
      { id: 'goodnight', entity: 'script.demo_goodnight', type: 'script', name: 'Goodnight', room: 'master', audience: 'owner' },
      { id: 'pc', entity: 'media_player.demo_camputor', type: 'pc', name: 'Gaming PC', room: 'study', audience: 'owner', limits: { maxVolume: 60 } },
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
    s('media_player.demo_tv', 'playing', { volume_level: 0.18, is_volume_muted: false, source: 'Netflix', app_name: 'Netflix', source_list: ['HDMI 1', 'Netflix', 'YouTube', 'Plex', 'Prime Video', 'Disney+', 'Spotify', 'Live TV'], media_title: 'Planet Earth II', media_series_title: 'Islands', entity_picture: '/api/media_player_proxy/media_player.demo_tv?token=demo&cache=1', media_duration: 3000, media_position: 1260, media_position_updated_at: new Date().toISOString() }),
    s('media_player.demo_kitchen_speaker', 'playing', { volume_level: 0.3, media_title: 'Sunday Morning', media_artist: 'Maroon Five', media_album_name: 'Songs About Jane', entity_picture: '/api/media_player_proxy/media_player.demo_kitchen_speaker?token=demo&cache=2', media_duration: 245, media_position: 61, media_position_updated_at: new Date().toISOString(), shuffle: false, repeat: 'off' }),
    s('media_player.demo_bed_tv', 'off', { source_list: ['Plex', 'Netflix'] }),
    s('media_player.demo_ma_kitchen', 'playing', { friendly_name: 'Kitchen speaker+', volume_level: 0.3, media_title: 'Sunday Morning', media_artist: 'Maroon Five', media_album_name: 'Songs About Jane', entity_picture: '/api/media_player_proxy/media_player.demo_kitchen_speaker?token=demo&cache=2', media_duration: 245, media_position: 61, media_position_updated_at: new Date().toISOString(), shuffle: false, repeat: 'off' }),
    s('media_player.demo_ma_living', 'idle', { friendly_name: 'Living Room TV+', volume_level: 0.2 }),
    s('media_player.demo_ma_bedroom', 'paused', { friendly_name: 'Master bedroom speaker+', volume_level: 0.12, media_title: 'Weightless', media_artist: 'Marconi Union', shuffle: true, repeat: 'all' }),
    s('media_player.demo_ma_house', 'idle', { friendly_name: 'House Speakers+', volume_level: 0.25 }),
    s('vacuum.demo_robot', 'docked', { battery_level: 100, fan_speed: 'balanced', fan_speed_list: ['quiet', 'balanced', 'turbo', 'max'], supported_features: 16384 | 8192 | 4 }),
    s('sensor.demo_oven_operation_state', 'ready'), s('sensor.demo_oven_current_oven_cavity_temperature', '24', { unit_of_measurement: '°C' }),
    s('sensor.demo_oven_door', 'closed'), s('binary_sensor.demo_oven_remote_start', 'on'), s('binary_sensor.demo_oven_local_control', 'off'),
    s('switch.demo_oven_child_lock', 'off'), s('switch.demo_oven_power', 'on'), s('sensor.demo_oven_program_progress', '0'),
    s('select.demo_oven_selected_program', 'cooking_oven_program_heating_mode_hot_air', { options: ['cooking_oven_program_heating_mode_hot_air', 'cooking_oven_program_heating_mode_top_bottom_heating', 'cooking_oven_program_heating_mode_pizza_setting', 'cooking_oven_program_heating_mode_hot_air_grilling', 'cooking_oven_program_heating_mode_keep_warm'] }),
    s('number.demo_oven_setpoint_temperature', '180', { min: 30, max: 275 }), s('button.demo_oven_stop_program', 'unknown'),
    s('button.demo_oven_pause_program', 'unknown'), s('button.demo_oven_resume_program', 'unknown'),
    // The oven scripts and helpers of the "new dash AI" dashboard (not on the oven's device).
    ...['start', 'stop', 'add_time', 'start_cooking_timer', 'cookbook_cook'].map(x => s(`script.demo_oven_${x}`, 'off')),
    s('input_select.demo_oven_phase', 'Idle', { options: ['Idle', 'Preheating', 'Ready for food', 'Cooking', 'Done'] }),
    s('input_select.demo_oven_mode', '4D hot air', { options: ['4D hot air', 'Normal heat', 'Air fry', 'Microwave 600 W', 'Microwave 360 W', 'Hot air grill', 'Eco heat', 'Bottom heat', 'Slow cook', 'Keep warm', 'Defrost'] }),
    s('input_number.demo_oven_temperature', '200.0'), s('input_number.demo_oven_cook_time', '10.0'), s('input_boolean.demo_oven_preheat_first', 'on'),
    s('input_text.demo_oven_recipe_1', 'Worstenbroodje|Normal heat|180|8|1'), s('input_text.demo_oven_recipe_2', ''),
    s('sensor.pup_ai_avatar', 'idle', { entity_picture: '/local/pup-ai/demo/idle.svg', mood: 'curious', thought: 'The Roborock and I are not on speaking terms.' }),
    s('sensor.demo_dishwasher_operation_state', 'run'), s('sensor.demo_dishwasher_door', 'closed'), s('sensor.demo_dishwasher_program_progress', '42', { unit_of_measurement: '%' }),
    s('sensor.demo_dishwasher_program_finish_time', new Date(Date.now() + 68 * 60_000).toISOString()), s('select.demo_dishwasher_active_program', 'dishcare_dishwasher_program_eco_50'),
    s('select.demo_dishwasher_selected_program', 'dishcare_dishwasher_program_eco_50'), s('binary_sensor.demo_dishwasher_remote_start', 'off'),
    s('automation.demo_guest_motion_lights', 'on'),
    s('sensor.demo_printer_print_status', 'printing', { file: 'benchy_0.2mm_PLA.gcode' }), s('sensor.demo_printer_print_progress', '63', { unit_of_measurement: '%' }),
    s('sensor.demo_printer_print_time_left', '2580', { unit_of_measurement: 's' }), s('sensor.demo_printer_working_layer', '118'), s('sensor.demo_printer_total_layers', '187'),
    s('sensor.demo_printer_nozzle_temperature', '219.6', { unit_of_measurement: '°C' }), s('sensor.demo_printer_max_nozzle_temperature', '300'), s('number.demo_printer_nozzle_target', '220'),
    s('sensor.demo_printer_bed_temperature', '60.1', { unit_of_measurement: '°C' }), s('number.demo_printer_bed_target', '60'), s('sensor.demo_printer_chamber_temperature', '31'),
    s('sensor.demo_printer_filament_status', 'normal'), s('camera.demo_printer_camera', 'idle'), s('light.demo_printer_light', 'on', { supported_color_modes: ['onoff'] }),
    s('button.demo_printer_pause_print', 'unknown'), s('button.demo_printer_resume_print', 'unknown'), s('button.demo_printer_stop_print', 'unknown'),
    s('binary_sensor.demo_back_door', 'off', { device_class: 'door' }),
    s('sensor.demo_outside_temp', '8.4', { unit_of_measurement: '°C' }),
    s('script.demo_goodnight', 'off'), s('script.demo_all_off', 'off'),
    s('scene.demo_reading', 'scening'), s('scene.demo_movie', 'scening'),
    // The TV's MQTT companion (same MAC as the TV) and its wake-on-LAN button.
    s('binary_sensor.demo_lg_c1_power', 'on'), s('sensor.demo_lg_c1_picture_mode', 'cinema'), s('sensor.demo_lg_c1_dynamic_range', 'HDR10'),
    s('sensor.demo_lg_c1_video_signal', '3840x2160 @ 24Hz'), s('sensor.demo_lg_c1_audio_output', 'tv_speaker'), s('binary_sensor.demo_lg_c1_hdmi_allm', 'off'),
    s('sensor.demo_lg_c1_wifi_signal', '-52', { unit_of_measurement: 'dBm' }), s('sensor.demo_lg_c1_soc_temperature', '48.2', { unit_of_measurement: '°C', device_class: 'temperature' }),
    s('sensor.demo_lg_c1_oled_panel_hours', '4120', { unit_of_measurement: 'h' }), s('sensor.demo_lg_c1_remote_battery', '80', { unit_of_measurement: '%' }),
    s('button.wake_on_lan_aa_bb_cc_dd_ee_01', 'unknown'),
    // A PC with HASS.Agent.
    { entity_id: 'media_player.demo_camputor', state: 'playing', attributes: { friendly_name: 'CAMPUTOR', volume_level: 0.32, media_title: 'Lo-fi beats', media_artist: 'Chillhop' } },
    ...['open_firefox', 'open_steam', 'open_discord', 'volume_up', 'volume_down', 'mute', 'play_pause', 'next_track', 'previous_track', 'show_on_second_monitor'].map(x => s(`button.demo_camputor_pup_pc_${x}`, 'unknown')),
    s('button.demo_camputor_satellite_camputor_satellite_sleep', 'unknown'), s('button.demo_camputor_satellite_camputor_satellite_shutdown', 'unknown'),
    s('sensor.demo_camputor_pup_pc_performance', JSON.stringify({ gpu: 37, vram: 6.4, ollama: true, sampled: 1 })), s('sensor.demo_camputor_pup_discord_voice_state', 'connected'),
    // An Xbox (console device) and the signed-in Xbox account (a separate device).
    { entity_id: 'media_player.demo_xbox', state: 'on', attributes: { friendly_name: 'Living room Xbox', media_title: 'Forza Horizon 5', app_name: 'Forza Horizon 5', is_volume_muted: false } },
    s('remote.demo_xbox', 'on'), s('sensor.demo_xbox_free_space_internal_storage', '214.6', { unit_of_measurement: 'GB' }), s('sensor.demo_xbox_total_space_internal_storage', '802.1', { unit_of_measurement: 'GB' }),
    s('binary_sensor.demo_gamer', 'on', { friendly_name: 'Sebtopus' }), s('binary_sensor.demo_gamer_in_game', 'on'), s('sensor.demo_gamer_now_playing', 'Forza Horizon 5'),
    s('sensor.demo_gamer_status', 'Online'), s('sensor.demo_gamer_gamerscore', '11098'), s('sensor.demo_gamer_in_party', '0'), s('sensor.demo_gamer_last_online', '2026-12-01T14:00:00+00:00'),
    // Adaptive Lighting and an automation for the living room lights.
    s('switch.adaptive_lighting_living_room', 'on', { friendly_name: 'Adaptive Lighting: Living room' }),
    s('switch.adaptive_lighting_adapt_brightness_living_room', 'on', { friendly_name: 'Adaptive Lighting: Living room Adapt Brightness' }),
    s('switch.adaptive_lighting_sleep_mode_living_room', 'off', { friendly_name: 'Adaptive Lighting: Living room Sleep Mode' }),
    s('automation.demo_living_motion_lights', 'on', { friendly_name: 'Living room - lights on with motion' }),
    s('automation.demo_movie_dim', 'off', { friendly_name: 'Movie - dim the spots' }),
    // House-wide extras: doorbell, bins, fridge, rain and the shopping list.
    s('event.demo_front_door_doorbell_chime', new Date().toISOString(), { event_type: 'ring' }), s('camera.demo_front_door_doorbell', 'streaming', { friendly_name: 'Front door' }), s('camera.demo_backyard', 'idle', { friendly_name: 'Backyard' }),
    s('sensor.afvalwijzer_today', 'geen'), s('sensor.afvalwijzer_tomorrow', 'restafval'),
    s('binary_sensor.demo_refrigerator_open_refrigerator_door_alarm', 'off'), s('input_select.pup_ai_rain_forecast', 'rain'),
    s('todo.shopping_list', '3'),
    // Room climate sensors (found by HA area).
    ...([['living', 21.2, 48], ['kitchen', 20.4, 55], ['guest', 18.9, 51], ['study', 22.6, 41], ['bedroom', 19.1, 57]] as const).flatMap(([a, t, h]) => [
      s(`sensor.demo_${a}_climate_temperature`, String(t), { unit_of_measurement: '°C', device_class: 'temperature' }),
      s(`sensor.demo_${a}_climate_humidity`, String(h), { unit_of_measurement: '%', device_class: 'humidity' }),
    ]),
    s('sensor.pup_ai_app_thought', 'The Roborock and I are not on speaking terms.', { mood: 'curious', expression: 'side-eye' }),
  ];
}

/** The registry bits of the demo house: devices, MACs and areas. */
export function demoRegistry() {
  const entityDevices: Record<string, string> = { ...demoDevices(), 'media_player.demo_tv': 'demo-tv-device' };
  const entityPlatforms: Record<string, string> = {}, entityConfigEntries: Record<string, string> = {};
  for (const x of demoStates()) {
    if (x.entity_id.includes('demo_lg_c1_')) entityDevices[x.entity_id] = 'demo-tv-mqtt';
    if (x.entity_id.includes('demo_xbox')) { entityDevices[x.entity_id] = 'demo-xbox'; entityPlatforms[x.entity_id] = 'xbox'; }
    if (x.entity_id.includes('demo_gamer')) { entityDevices[x.entity_id] = 'demo-xbox-account'; entityPlatforms[x.entity_id] = 'xbox'; }
    if (x.entity_id.includes('demo_front_door_doorbell')) entityDevices[x.entity_id] = 'demo-doorbell';
    if (x.entity_id.startsWith('media_player.demo_ma_')) { entityPlatforms[x.entity_id] = 'music_assistant'; entityConfigEntries[x.entity_id] = 'demo-ma'; }
  }
  const entityAreas: Record<string, string> = {};
  for (const x of demoStates()) { const m = /^sensor\.demo_(\w+?)_climate_/.exec(x.entity_id); if (m) entityAreas[x.entity_id] = m[1]; }
  Object.assign(entityAreas, { 'media_player.demo_ma_kitchen': 'kitchen', 'media_player.demo_ma_living': 'living', 'media_player.demo_ma_bedroom': 'bedroom' });
  return {
    entityDevices, entityAreas, entityPlatforms, entityConfigEntries,
    responders: {
      'music_assistant.search': (d: Record<string, unknown>) => demoSearch(String(d.name ?? '')),
      'music_assistant.get_library': (d: Record<string, unknown>) => ({ items: DEMO_MUSIC.filter(i => i.media_type === d.media_type) }),
    },
    related: { 'light.demo_couch': { automation: ['automation.demo_living_motion_lights', 'automation.demo_movie_dim'] }, 'light.demo_spot_2': { automation: ['automation.demo_living_motion_lights'] } },
    todos: { 'todo.shopping_list': [
      { uid: 'milk', summary: 'Milk', status: 'needs_action' }, { uid: 'eggs', summary: 'Eggs', status: 'needs_action' },
      { uid: 'coffee', summary: 'Coffee beans', status: 'needs_action' }, { uid: 'bread', summary: 'Bread', status: 'completed' },
    ] },
    deviceMacs: { 'demo-tv-device': ['AA:BB:CC:DD:EE:01'], 'demo-tv-mqtt': ['aa:bb:cc:dd:ee:01'] },
    areas: [{ area_id: 'living', name: 'Living room' }, { area_id: 'kitchen', name: 'Kitchen' }, { area_id: 'guest', name: 'Guest room' }, { area_id: 'study', name: 'Study room' }, { area_id: 'bedroom', name: 'Bedroom' }],
  };
}

const art = (n: number) => `https://i.scdn.co/image/demo-${n}`;
const artist = (name: string) => [{ media_type: 'artist', uri: `library://artist/${name.toLowerCase().replace(/\W+/g, '-')}`, name }];
/** A small Music Assistant library for the demo. */
export const DEMO_MUSIC = [
  ...['Lazy Sunday Morning', 'Dinner Jazz', 'Focus Flow', 'Late Night Lo-fi', 'Kitchen Disco', 'Rainy Day'].map((name, i) => ({ media_type: 'playlist', uri: `library://playlist/${name.toLowerCase().replace(/\W+/g, '-')}`, name, owner: 'Seb', image: art(i) })),
  ...[['Random Access Memories', 'Daft Punk'], ['Currents', 'Tame Impala'], ['Blue', 'Joni Mitchell'], ['In Rainbows', 'Radiohead'], ['Discovery', 'Daft Punk']].map(([name, by], i) => ({ media_type: 'album', uri: `library://album/${name.toLowerCase().replace(/\W+/g, '-')}`, name, artists: artist(by), image: art(10 + i) })),
  ...['Daft Punk', 'Tame Impala', 'Joni Mitchell', 'Radiohead', 'Khruangbin'].map((name, i) => ({ media_type: 'artist', uri: `library://artist/${name.toLowerCase().replace(/\W+/g, '-')}`, name, image: art(20 + i) })),
  ...[['One More Time', 'Daft Punk', 'Discovery'], ['The Less I Know the Better', 'Tame Impala', 'Currents'], ['Weird Fishes', 'Radiohead', 'In Rainbows'], ['A Case of You', 'Joni Mitchell', 'Blue'], ['Instant Crush', 'Daft Punk', 'Random Access Memories']].map(([name, by, album], i) => ({ media_type: 'track', uri: `library://track/${name.toLowerCase().replace(/\W+/g, '-')}`, name, artists: artist(by), album: { name: album }, image: art(10 + (i % 5)) })),
  ...['Radio 538', 'NPO Radio 2', 'FIP', 'KEXP'].map((name, i) => ({ media_type: 'radio', uri: `library://radio/${name.toLowerCase().replace(/\W+/g, '-')}`, name, image: art(30 + i) })),
];
const demoSearch = (q: string) => {
  const hit = (i: (typeof DEMO_MUSIC)[number]) => [i.name, ...('artists' in i ? (i.artists as { name: string }[]).map(a => a.name) : [])].some(x => x.toLowerCase().includes(q.toLowerCase()));
  const of = (t: string) => DEMO_MUSIC.filter(i => i.media_type === t && hit(i));
  return { tracks: of('track'), albums: of('album'), artists: of('artist'), playlists: of('playlist'), radio: of('radio') };
};

/** Appliance entities belong to one invented device each, like Home Connect and the printer integration do it. */
export const demoDevices = (): Record<string, string> => Object.fromEntries(demoStates()
  .map(x => [x.entity_id, /^(script|input_\w+)\./.test(x.entity_id) ? undefined : /demo_(oven|dishwasher|printer)_/.exec(x.entity_id)?.[1]] as const)
  .filter((x): x is readonly [string, string] => !!x[1]).map(([e, k]) => [e, `demo-${k}-device`]));

/** Stand-in for Pup AI's dashboard avatar (the real one is a PNG in HA's www folder). */
export const DEMO_AVATAR = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M18 20 32 44 14 46Z" fill="#5d6673"/><path d="M82 20 68 44 86 46Z" fill="#5d6673"/><circle cx="50" cy="56" r="34" fill="#7b8592"/><path d="M50 30c-14 0-22 14-22 28 0 14 10 24 22 24s22-10 22-24c0-14-8-28-22-28z" fill="#f4f1eb"/><circle cx="39" cy="52" r="5" fill="#2a6fb0"/><circle cx="61" cy="52" r="5" fill="#2a6fb0"/><circle cx="40.5" cy="50.5" r="1.5" fill="#fff"/><circle cx="62.5" cy="50.5" r="1.5" fill="#fff"/><ellipse cx="50" cy="64" rx="6" ry="4.5" fill="#1b130b"/><path d="M44 72q6 5 12 0" stroke="#1b130b" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M26 30q24-22 48 0" stroke="#e8930c" stroke-width="7" fill="none" stroke-linecap="round"/></svg>`;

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
