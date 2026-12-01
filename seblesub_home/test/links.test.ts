import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTvLink, tvLinkAttrs, resolvePc, pcAttrs, planPc, resolveRoomClimate, climateView, resolveConsole, consoleAttrs, planConsole } from '../server/devices/links.ts';
import type { EntityInfo, EntityState } from '../server/ha/client.ts';

const row = (entity_id: string, extra: Partial<EntityInfo> = {}): EntityInfo => ({ entity_id, name: entity_id, area: null, domain: entity_id.split('.')[0], ...extra });
const st = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): EntityState => ({ entity_id, state, attributes });

test('TV companion is found by MAC, plus its wake-on-LAN button', () => {
  const rows = [
    row('media_player.tv', { device_id: 'tv', macs: ['20:28:bc:25:3b:fc'] }),
    row('binary_sensor.c1_power', { device_id: 'mqtt', macs: ['20:28:bc:25:3b:fc'] }),
    row('sensor.c1_picture_mode', { device_id: 'mqtt', macs: ['20:28:bc:25:3b:fc'] }),
    row('sensor.other_picture_mode', { device_id: 'x', macs: ['00:00:00:00:00:01'] }),
    row('button.wake_on_lan_20_28_bc_25_3b_fc'),
  ];
  const l = resolveTvLink('media_player.tv', rows)!;
  assert.equal(l.wake, 'button.wake_on_lan_20_28_bc_25_3b_fc');
  assert.equal(l.parts.picture, 'sensor.c1_picture_mode');
  const get = (id: string) => [st('binary_sensor.c1_power', 'off'), st('sensor.c1_picture_mode', 'cinema_home')].find(x => x.entity_id === id);
  const a = tvLinkAttrs(l, get);
  assert.equal(a.linkedPower, 'off');
  assert.deepEqual(a.infoLabels, ['Picture mode']);
  assert.deepEqual(a.infoValues, ['cinema home']);
  assert.equal(resolveTvLink('media_player.tv', [row('media_player.tv')]), null);
});

test('PC buttons are grouped; power needs the owner and a confirm', () => {
  const rows = [row('media_player.attic_pc', { name: 'CAMPUTOR' }), ...['open_firefox', 'volume_up', 'show_on_second_monitor'].map(x => row(`button.camputor_pup_pc_${x}`)),
    row('button.camputor_satellite_camputor_satellite_sleep'), row('button.camputor_satellite_camputor_satellite_sleepsda'), row('sensor.camputor_pup_pc_performance')];
  const p = resolvePc('media_player.attic_pc', rows);
  const a = pcAttrs(p, id => (id === 'sensor.camputor_pup_pc_performance' ? st(id, '{"gpu":15,"vram":18.8,"ollama":false}') : undefined));
  assert.deepEqual(a.appLabels, ['Firefox']);
  assert.deepEqual(a.otherLabels, ['Show on second monitor']);
  assert.deepEqual(a.media, ['volume_up']);
  assert.deepEqual(a.power, ['sleep']);
  assert.equal(a.gpu, 15);
  assert.equal(planPc(p, 'open', 'button.camputor_pup_pc_open_firefox', false).data.entity_id, 'button.camputor_pup_pc_open_firefox');
  assert.throws(() => planPc(p, 'power', { key: 'sleep', confirmed: true }, false), /owner/);
  assert.throws(() => planPc(p, 'power', { key: 'sleep' }, true), /Confirm/);
  assert.equal(planPc(p, 'power', { key: 'sleep', confirmed: true }, true).data.entity_id, 'button.camputor_satellite_camputor_satellite_sleep');
  assert.throws(() => planPc(p, 'open', 'button.elsewhere', true), /not allowed/);
});

test('room climate picks room sensors by area, skipping device internals', () => {
  const rows = [
    row('sensor.study_temp', { area: 'Study room', device_class: 'temperature' }),
    row('sensor.camputor_gpu_temperature', { area: 'Study room', device_class: 'temperature' }),
    row('sensor.study_humidity', { area: 'Study room', device_class: 'humidity' }),
    row('sensor.bedroom_temp_sensor_temperature', { area: 'Bedroom', device_class: 'temperature' }),
  ];
  assert.deepEqual(resolveRoomClimate({ id: 'study', name: 'Study', icon: 'desk' }, rows), { temp: 'sensor.study_temp', humidity: 'sensor.study_humidity' });
  assert.deepEqual(resolveRoomClimate({ id: 'master-bedroom', name: 'Master bedroom', icon: 'moon' }, rows), { temp: 'sensor.bedroom_temp_sensor_temperature', humidity: null });
  assert.deepEqual(climateView({ temp: 'sensor.t', humidity: 'sensor.h' }, id => (id === 'sensor.t' ? st(id, '21.26') : st(id, '48.6'))), { temp: 21.3, humidity: 49 });
});

test('Xbox: remote and storage from the console device, gamer status from the account', () => {
  const x = { device_id: 'xbox', platform: 'xbox' }, acc = { device_id: 'acct', platform: 'xbox' };
  const rows = [
    row('media_player.attic_xbox', x), row('remote.attic_xbox', x),
    row('sensor.attic_xbox_free_space_internal_storage', x), row('sensor.attic_xbox_total_space_internal_storage', x),
    row('binary_sensor.tag', { ...acc, name: 'Sebtopus' }), row('binary_sensor.tag_in_game', acc), row('sensor.tag_now_playing', acc),
    row('sensor.tag_status', acc), row('sensor.tag_gamerscore', acc), row('sensor.tag_in_party', acc), row('sensor.tag_last_online', acc),
    row('remote.other_tv', { device_id: 'tv' }),
  ];
  const p = resolveConsole('media_player.attic_xbox', rows);
  assert.equal(p.remote, 'remote.attic_xbox');
  assert.equal(p.gamer, 'Sebtopus');
  assert.equal(p.account.playing, 'sensor.tag_now_playing');
  const states = [
    st('remote.attic_xbox', 'on'), st('sensor.attic_xbox_free_space_internal_storage', '214.6', { unit_of_measurement: 'GB' }),
    st('sensor.attic_xbox_total_space_internal_storage', '0.8', { unit_of_measurement: 'TB' }),
    st('binary_sensor.tag', 'off'), st('binary_sensor.tag_in_game', 'off'), st('sensor.tag_now_playing', 'unknown'),
    st('sensor.tag_gamerscore', '11098'), st('sensor.tag_in_party', '0'), st('sensor.tag_last_online', '2026-11-01T12:00:00Z'),
  ];
  const a = consoleAttrs(p, id => states.find(s => s.entity_id === id), Date.parse('2026-12-01T12:00:00Z'));
  assert.equal(a.canRemote, true);
  assert.equal(a.gamerOnline, false);
  assert.equal(a.game, null);
  assert.equal(a.lastSeen, '30 days ago');
  assert.deepEqual(a.infoLabels, ['Storage free', 'Gamerscore', 'In a party', 'Last online']);
  assert.equal((a.infoValues as string[])[0], '214.6 GB of 819.2 GB');
  assert.deepEqual(planConsole(p, 'button', 'A'), { domain: 'remote', service: 'send_command', data: { entity_id: 'remote.attic_xbox', command: 'A' } });
  assert.throws(() => planConsole(p, 'button', 'PowerOff'), /not allowed/);
  assert.throws(() => planConsole({ ...p, remote: null }, 'button', 'A'), /not available/);
});

test('Android TV: buttons and apps go through its remote; package names read as app names', async () => {
  const { resolveAndroidRemote, planAndroid, androidAppName } = await import('../server/devices/links.ts');
  const rows = [
    { entity_id: 'media_player.bed_tv', name: 'TV', area: null, domain: 'media_player', device_id: 'd1', platform: 'androidtv_remote' },
    { entity_id: 'remote.bed_tv', name: 'TV', area: null, domain: 'remote', device_id: 'd1', platform: 'androidtv_remote' },
  ];
  assert.equal(resolveAndroidRemote('media_player.bed_tv', rows), 'remote.bed_tv');
  assert.deepEqual(planAndroid('remote.bed_tv', 'button', 'ENTER'), { domain: 'remote', service: 'send_command', data: { entity_id: 'remote.bed_tv', command: 'DPAD_CENTER' } });
  assert.deepEqual(planAndroid('remote.bed_tv', 'source', 'Netflix'), { domain: 'remote', service: 'turn_on', data: { entity_id: 'remote.bed_tv', activity: 'com.netflix.ninja' } });
  assert.deepEqual(planAndroid('remote.bed_tv', 'source', 'HDMI 2'), { domain: 'remote', service: 'send_command', data: { entity_id: 'remote.bed_tv', command: 'TV_INPUT_HDMI_2' } });
  assert.throws(() => planAndroid('remote.bed_tv', 'source', 'Rm -rf'));
  assert.equal(androidAppName('ai.pup.ambient'), 'Pup');
  assert.equal(androidAppName('com.example.coolplayer'), 'Coolplayer');
});
