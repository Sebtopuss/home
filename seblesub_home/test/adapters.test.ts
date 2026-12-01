import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAction, toView, ActionError } from '../server/devices/adapters.ts';
import type { Device } from '../server/config/schema.ts';
import type { EntityState } from '../server/ha/client.ts';

const dev = (type: Device['type'], entity: string, limits?: Device['limits']): Device => ({ id: 'd', entity, type, name: 'D', room: 'r', audience: 'guest', ...(limits ? { limits } : {}) });
const st = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): EntityState => ({ entity_id, state, attributes });
const status = (fn: () => unknown) => { try { fn(); } catch (e) { return (e as ActionError).status; } return 200; };

const light = dev('light', 'light.demo');
const lightOn = st('light.demo', 'on', { brightness: 255, supported_color_modes: ['rgb'], rgb_color: [255, 0, 0] });

test('light toggle on', () => {
  assert.deepEqual(planAction(light, lightOn, 'toggle', true), { domain: 'light', service: 'turn_on', data: { entity_id: 'light.demo' } });
});
test('light toggle off', () => {
  assert.deepEqual(planAction(light, lightOn, 'toggle', false), { domain: 'light', service: 'turn_off', data: { entity_id: 'light.demo' } });
});
test('light toggle needs a boolean', () => assert.equal(status(() => planAction(light, lightOn, 'toggle', 'yes')), 400));
test('light brightness 1–100 integer', () => {
  assert.deepEqual(planAction(light, lightOn, 'brightness', 40).data, { entity_id: 'light.demo', brightness_pct: 40 });
  assert.equal(status(() => planAction(light, lightOn, 'brightness', 0)), 400);
  assert.equal(status(() => planAction(light, lightOn, 'brightness', 101)), 400);
  assert.equal(status(() => planAction(light, lightOn, 'brightness', 4.5)), 400);
});
test('light color must be #rrggbb on a colour light', () => {
  assert.deepEqual(planAction(light, lightOn, 'color', '#00ff80').data, { entity_id: 'light.demo', rgb_color: [0, 255, 128] });
  assert.equal(status(() => planAction(light, lightOn, 'color', 'red')), 400);
  assert.equal(status(() => planAction(light, st('light.demo', 'on', { supported_color_modes: ['brightness'] }), 'color', '#00ff80')), 400);
});
test('unknown action rejected', () => assert.equal(status(() => planAction(light, lightOn, 'unlock', undefined)), 400));
test('unavailable device gives 409', () => {
  assert.equal(status(() => planAction(light, st('light.demo', 'unavailable'), 'toggle', true)), 409);
  assert.equal(status(() => planAction(light, undefined, 'toggle', true)), 409);
});

test('switch and fan toggle use the entity domain', () => {
  assert.deepEqual(planAction(dev('fan', 'switch.demo_fan'), st('switch.demo_fan', 'off'), 'toggle', true), { domain: 'switch', service: 'turn_on', data: { entity_id: 'switch.demo_fan' } });
  assert.deepEqual(planAction(dev('switch', 'input_boolean.demo'), st('input_boolean.demo', 'on'), 'toggle', false).service, 'turn_off');
});

const heat = dev('climate', 'climate.demo', { minTemp: 18, maxTemp: 22 });
const heatState = st('climate.demo', 'heat', { hvac_modes: ['heat', 'off'], temperature: 20, current_temperature: 19.5 });
test('climate temperature within limits', () => {
  assert.deepEqual(planAction(heat, heatState, 'temperature', 21.5), { domain: 'climate', service: 'set_temperature', data: { entity_id: 'climate.demo', temperature: 21.5 } });
});
test('climate 23 with maxTemp 22 is rejected', () => assert.equal(status(() => planAction(heat, heatState, 'temperature', 23)), 400));
test('climate temperature must be in 0.5 steps', () => assert.equal(status(() => planAction(heat, heatState, 'temperature', 20.3)), 400));
test('climate mode only if supported', () => {
  assert.equal(planAction(heat, heatState, 'mode', 'off').service, 'set_hvac_mode');
  assert.equal(status(() => planAction(heat, heatState, 'mode', 'cool')), 400);
});

const tv = dev('tv', 'media_player.demo_tv');
const tvState = st('media_player.demo_tv', 'on', { volume_level: 0.2, is_volume_muted: false, source_list: ['HDMI 1', 'Netflix'], source: 'HDMI 1' });
test('tv volume capped at default 60', () => {
  assert.deepEqual(planAction(tv, tvState, 'volume', 60).data, { entity_id: 'media_player.demo_tv', volume_level: 0.6 });
  assert.equal(status(() => planAction(tv, tvState, 'volume', 61)), 400);
});
test('tv mute flips the current mute', () => {
  assert.deepEqual(planAction(tv, tvState, 'mute', undefined).data, { entity_id: 'media_player.demo_tv', is_volume_muted: true });
});
test('tv source must be in the source list', () => {
  assert.equal(planAction(tv, tvState, 'source', 'Netflix').service, 'select_source');
  assert.equal(status(() => planAction(tv, tvState, 'source', 'Hacker')), 400);
});
test('tv buttons are a fixed set', () => {
  assert.deepEqual(planAction(tv, tvState, 'button', 'ENTER'), { domain: 'webostv', service: 'button', data: { entity_id: 'media_player.demo_tv', button: 'ENTER' } });
  assert.equal(status(() => planAction(tv, tvState, 'button', 'POWER_OFF_ALL')), 400);
});
test('tv power on works while the tv is off', () => {
  assert.equal(planAction(tv, st('media_player.demo_tv', 'off'), 'power', true).service, 'turn_on');
});
test('extra value on a valueless action is rejected', () => assert.equal(status(() => planAction(tv, tvState, 'play_pause', 1)), 400));

const media = dev('media', 'media_player.demo_speaker', { maxVolume: 40 });
const mediaState = st('media_player.demo_speaker', 'playing', { volume_level: 0.3 });
test('media transport', () => {
  assert.equal(planAction(media, mediaState, 'next', undefined).service, 'media_next_track');
  assert.equal(planAction(media, mediaState, 'previous', undefined).service, 'media_previous_track');
  assert.equal(status(() => planAction(media, mediaState, 'volume', 41)), 400);
});

test('vacuum start, pause, dock only', () => {
  const v = dev('vacuum', 'vacuum.demo'), s = st('vacuum.demo', 'docked');
  assert.equal(planAction(v, s, 'start', undefined).service, 'start');
  assert.equal(planAction(v, s, 'return_to_base', undefined).service, 'return_to_base');
  assert.equal(status(() => planAction(v, s, 'clean_spot', undefined)), 400);
});
test('scene and script activate', () => {
  assert.deepEqual(planAction(dev('scene', 'scene.demo'), st('scene.demo', 'scening'), 'activate', undefined), { domain: 'scene', service: 'turn_on', data: { entity_id: 'scene.demo' } });
  assert.equal(planAction(dev('script', 'script.demo'), st('script.demo', 'off'), 'activate', undefined).domain, 'script');
});
test('sensors have no actions', () => assert.equal(status(() => planAction(dev('sensor', 'sensor.demo'), st('sensor.demo', '21'), 'toggle', true)), 400));

test('toView: missing entity is unavailable', () => {
  assert.equal(toView(light, undefined).available, false);
});
test('toView: light attrs are limited to the listed keys', () => {
  const v = toView(light, st('light.demo', 'on', { brightness: 128, supported_color_modes: ['rgb'], rgb_color: [1, 2, 3], secret: 'x', friendly_name: 'X' }));
  assert.deepEqual(Object.keys(v.attrs).sort(), ['brightness', 'color', 'colorable', 'dimmable', 'kelvin', 'maxKelvin', 'minKelvin', 'warmth']);
  assert.equal(v.attrs.brightness, 50);
  assert.equal(v.attrs.color, '#010203');
});
test('toView: climate shows limits as min/max', () => {
  const v = toView(heat, heatState);
  assert.deepEqual(v.attrs, { current: 19.5, target: 20, min: 18, max: 22, mode: 'heat', modes: ['heat', 'off'], action: null, humidity: null });
});
test('toView: tv volume and cap', () => {
  const v = toView(tv, tvState);
  assert.equal(v.attrs.volume, 20);
  assert.equal(v.attrs.maxVolume, 60);
  assert.deepEqual(v.attrs.sources, ['HDMI 1', 'Netflix']);
});
test('toView: sensor value and unit', () => {
  assert.deepEqual(toView(dev('sensor', 'sensor.demo'), st('sensor.demo', '21.5', { unit_of_measurement: '°C' })).attrs, { value: '21.5', unit: '°C' });
});

test('toView: artwork is a short key, never the HA url with its token', () => {
  const v = toView(tv, st('media_player.demo_tv', 'playing', { entity_picture: '/api/media_player_proxy/media_player.demo_tv?token=SECRET&cache=1', media_title: 'Planet Earth', app_name: 'Netflix' }));
  assert.equal(typeof v.attrs.art, 'string');
  assert.ok(!String(v.attrs.art).includes('SECRET'));
  assert.equal(v.attrs.app, 'Netflix');
});
test('planAction: warm/cool white within the light range', () => {
  const ct = st('light.demo', 'on', { supported_color_modes: ['color_temp'], min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 });
  assert.deepEqual(planAction(light, ct, 'color_temp', 3000).data, { entity_id: 'light.demo', color_temp_kelvin: 3000 });
  assert.throws(() => planAction(light, ct, 'color_temp', 1500), ActionError);
  assert.throws(() => planAction(light, lightOn, 'color_temp', 3000), ActionError);
});
test('planAction: tv can skip and use channel buttons, not arbitrary ones', () => {
  assert.equal(planAction(tv, tvState, 'next', undefined).service, 'media_next_track');
  assert.equal(planAction(tv, tvState, 'button', 'CHANNELUP').data.button, 'CHANNELUP');
  assert.throws(() => planAction(tv, tvState, 'button', 'POWER'), ActionError);
});
test('planAction: vacuum suction only from its own list', () => {
  const vac = dev('vacuum', 'vacuum.demo');
  const vs = st('vacuum.demo', 'docked', { fan_speed_list: ['quiet', 'max'] });
  assert.deepEqual(planAction(vac, vs, 'fan_speed', 'max').data, { entity_id: 'vacuum.demo', fan_speed: 'max' });
  assert.throws(() => planAction(vac, vs, 'fan_speed', 'turbo'), ActionError);
  assert.equal(planAction(vac, vs, 'locate', undefined).service, 'locate');
});
