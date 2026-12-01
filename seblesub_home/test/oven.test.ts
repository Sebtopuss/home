import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveOven, ovenView, planOven } from '../server/devices/oven.ts';
import { ActionError } from '../server/devices/adapters.ts';
import type { EntityState } from '../server/ha/client.ts';
import type { Device } from '../server/config/schema.ts';

const rows = [
  { entity_id: 'sensor.oven_operation_state', device_id: 'dev1' },
  { entity_id: 'sensor.oven_current_oven_cavity_temperature', device_id: 'dev1' },
  { entity_id: 'sensor.oven_door', device_id: 'dev1' },
  { entity_id: 'binary_sensor.oven_remote_start', device_id: 'dev1' },
  { entity_id: 'binary_sensor.oven_local_control', device_id: 'dev1' },
  { entity_id: 'switch.oven_child_lock', device_id: 'dev1' },
  { entity_id: 'switch.oven_power', device_id: 'dev1' },
  { entity_id: 'select.oven_selected_program', device_id: 'dev1' },
  { entity_id: 'number.kitchen_oven_setpoint_temperature', device_id: 'dev1' },
  { entity_id: 'button.oven_stop_program', device_id: 'dev1' },
  { entity_id: 'sensor.oven_program_progress', device_id: 'dev1' },
  { entity_id: 'light.kitchen', device_id: 'dev2' },
];
const oven: Device = { id: 'oven', entity: 'sensor.oven_operation_state', type: 'oven', name: 'Oven', room: 'kitchen', audience: 'guest', limits: { minTemp: 50, maxTemp: 250 } };
const st = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): EntityState => ({ entity_id, state, attributes });
function states(over: Record<string, string> = {}) {
  const base: EntityState[] = [
    st('sensor.oven_operation_state', 'ready'), st('sensor.oven_current_oven_cavity_temperature', '24', { unit_of_measurement: '°C' }),
    st('sensor.oven_door', 'closed'), st('binary_sensor.oven_remote_start', 'on'), st('binary_sensor.oven_local_control', 'off'),
    st('switch.oven_child_lock', 'off'), st('switch.oven_power', 'on'), st('sensor.oven_program_progress', '0'),
    st('select.oven_selected_program', 'cooking_oven_program_heating_mode_hot_air', { options: ['cooking_oven_program_heating_mode_hot_air', 'cooking_oven_program_heating_mode_pizza_setting', 'cooking_oven_program_microwave_600_watt'] }),
    st('number.kitchen_oven_setpoint_temperature', '180', { min: 30, max: 275 }), st('button.oven_stop_program', 'unknown'),
  ];
  const m = new Map(base.map(s => [s.entity_id, s]));
  for (const [k, v] of Object.entries(over)) m.set(k, { ...m.get(k)!, state: v });
  return (id: string) => m.get(id);
}

test('resolves sibling entities of the same device by role', () => {
  const r = resolveOven(oven.entity, rows)!;
  assert.equal(r.deviceId, 'dev1');
  assert.equal(r.parts.door, 'sensor.oven_door');
  assert.equal(r.parts.stop, 'button.oven_stop_program');
  assert.equal(r.parts.setpoint, 'number.kitchen_oven_setpoint_temperature');
  assert.equal(resolveOven('light.kitchen', rows)?.parts.door, undefined);
});

test('view lists heating programs only, with friendly names, and readiness', () => {
  const v = ovenView(oven, resolveOven(oven.entity, rows)!, states());
  assert.equal(v.status, 'ready');
  assert.equal(v.temperature, 24);
  assert.equal(v.ready, true);
  assert.deepEqual((v.programs as string[]), ['hot_air', 'pizza_setting']);
  assert.equal(v.min, 50); assert.equal(v.max, 250);
});

test('view explains why it cannot start', () => {
  const v = ovenView(oven, resolveOven(oven.entity, rows)!, states({ 'sensor.oven_door': 'open' }));
  assert.equal(v.ready, false);
  assert.match(String(v.blocker), /door/i);
});

test('start sets program, temperature and duration on the device', () => {
  const r = resolveOven(oven.entity, rows)!;
  const call = planOven(oven, r, states(), 'start', { program: 'pizza_setting', temperature: 200, minutes: 20, confirmed: true });
  assert.deepEqual(call, { domain: 'home_connect', service: 'set_program_and_options', data: {
    device_id: 'dev1', affects_to: 'active_program', program: 'cooking_oven_program_heating_mode_pizza_setting',
    cooking_oven_option_setpoint_temperature: 200, b_s_h_common_option_duration: 1200 } });
});

test('start is refused when not confirmed, out of limits, unknown program or oven not ready', () => {
  const r = resolveOven(oven.entity, rows)!;
  const bad = (v: unknown, s = states()) => assert.throws(() => planOven(oven, r, s, 'start', v), ActionError);
  bad({ program: 'hot_air', temperature: 200, minutes: 20 });
  bad({ program: 'hot_air', temperature: 260, minutes: 20, confirmed: true });
  bad({ program: 'microwave_600_watt', temperature: 200, minutes: 20, confirmed: true });
  bad({ program: 'hot_air', temperature: 200, minutes: 0, confirmed: true });
  bad({ program: 'hot_air', temperature: 200, minutes: 20, confirmed: true }, states({ 'binary_sensor.oven_remote_start': 'off' }));
  bad({ program: 'hot_air', temperature: 200, minutes: 20, confirmed: true }, states({ 'sensor.oven_operation_state': 'run' }));
});

test('stop presses the stop button', () => {
  const r = resolveOven(oven.entity, rows)!;
  assert.deepEqual(planOven(oven, r, states({ 'sensor.oven_operation_state': 'run' }), 'stop', undefined),
    { domain: 'button', service: 'press', data: { entity_id: 'button.oven_stop_program' } });
});

test('an unavailable setpoint entity’s placeholder 0–100 range does not cap the oven', () => {
  const r = resolveOven(oven.entity, rows)!;
  const s = states();
  const off = (id: string) => id === 'number.kitchen_oven_setpoint_temperature' ? st(id, 'unavailable', { min: 0, max: 100 }) : s(id);
  const v = ovenView(oven, r, off);
  assert.equal(v.max, 250);
  assert.equal(v.min, 50);
});
