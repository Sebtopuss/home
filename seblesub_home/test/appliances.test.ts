import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSiblings, dishwasherView, printerView, planPrinter, programName, DISHWASHER_ROLES, PRINTER_ROLES } from '../server/devices/appliances.ts';
import { vacuumView, planVacuum, resolveVacuum, VACUUM_ROLES } from '../server/devices/appliances.ts';
import type { EntityState } from '../server/ha/client.ts';

const st = (entity_id: string, state: string, attributes: Record<string, unknown> = {}): EntityState => ({ entity_id, state, attributes });
const getter = (list: EntityState[]) => (id: string) => list.find(x => x.entity_id === id);

test('siblings are found by HA device, ignoring other devices', () => {
  const rows = [
    { entity_id: 'sensor.dishwasher_operation_state', device_id: 'd1' },
    { entity_id: 'sensor.dishwasher_door', device_id: 'd1' },
    { entity_id: 'sensor.oven_door', device_id: 'd2' },
    { entity_id: 'select.dishwasher_selected_program', device_id: 'd1' },
  ];
  const p = resolveSiblings('sensor.dishwasher_operation_state', rows, DISHWASHER_ROLES)!;
  assert.equal(p.parts.door, 'sensor.dishwasher_door');
  assert.equal(p.parts.selected, 'select.dishwasher_selected_program');
});

test('without a device id, siblings come from the entity-id prefix', () => {
  const rows = [
    { entity_id: 'sensor.pr_print_status' }, { entity_id: 'sensor.pr_nozzle_temperature' }, { entity_id: 'sensor.pr_max_nozzle_temperature' },
    { entity_id: 'camera.pr_printer_camera' }, { entity_id: 'sensor.other_nozzle_temperature' },
  ];
  const p = resolveSiblings('sensor.pr_print_status', rows, PRINTER_ROLES)!;
  assert.equal(p.parts.nozzle, 'sensor.pr_nozzle_temperature', 'max_ sensors are not the live temperature');
  assert.equal(p.parts.camera, 'camera.pr_printer_camera');
  assert.equal(resolveSiblings('sensor.lonely', [{ entity_id: 'sensor.lonely' }], PRINTER_ROLES), null);
});

test('dishwasher view: programme name, progress only while running', () => {
  const parts = { deviceId: 'd', parts: { state: 'sensor.dw_operation_state', progress: 'sensor.dw_program_progress', selected: 'select.dw_selected_program', door: 'sensor.dw_door' } };
  const ready = dishwasherView(parts, getter([st('sensor.dw_operation_state', 'ready'), st('sensor.dw_program_progress', '40'), st('select.dw_selected_program', 'dishcare_dishwasher_program_eco_50'), st('sensor.dw_door', 'open')]));
  assert.equal(ready.progress, null);
  assert.equal(ready.program, 'Eco 50°');
  assert.equal(ready.door, 'open');
  const run = dishwasherView(parts, getter([st('sensor.dw_operation_state', 'run'), st('sensor.dw_program_progress', '40')]));
  assert.equal(run.progress, 40);
  assert.equal(programName('dishcare_dishwasher_program_quick_45'), 'Quick 45°');
});

test('printer view and controls', () => {
  const parts = { deviceId: 'p', parts: { state: 'sensor.p_print_status', progress: 'sensor.p_print_progress', left: 'sensor.p_print_time_left', stop: 'button.p_stop_print', pause: 'button.p_pause_print' } };
  const states = [st('sensor.p_print_status', 'printing', { file: '/data/benchy.gcode' }), st('sensor.p_print_progress', '63.4'), st('sensor.p_print_time_left', '600')];
  const v = printerView(parts, getter(states));
  assert.equal(v.file, 'benchy');
  assert.equal(v.progress, 63);
  assert.equal(v.left, 600);
  const get = getter(states);
  assert.throws(() => planPrinter(parts, get, 'pause', undefined, false), /owner/);
  assert.deepEqual(planPrinter(parts, get, 'pause', undefined, true), { domain: 'button', service: 'press', data: { entity_id: 'button.p_pause_print' } });
  assert.throws(() => planPrinter(parts, get, 'stop', undefined, true), /Confirm/);
  assert.equal(planPrinter(parts, get, 'stop', { confirmed: true }, true).data.entity_id, 'button.p_stop_print');
  assert.throws(() => planPrinter(parts, get, 'resume', undefined, true), /no such button/);
  assert.throws(() => planPrinter(parts, getter([st('sensor.p_print_status', 'idle')]), 'pause', undefined, true), /not printing/);
  assert.throws(() => planPrinter(parts, get, 'home', undefined, true), /not allowed/);
});

test('vacuum: siblings by device, live view and the select actions', () => {
  const rows = [
    { entity_id: 'vacuum.robo', device_id: 'v1' }, { entity_id: 'sensor.robo_battery', device_id: 'v1' }, { entity_id: 'sensor.robo_status', device_id: 'v1' },
    { entity_id: 'sensor.robo_cleaning_progress', device_id: 'v1' }, { entity_id: 'sensor.robo_cleaning_area', device_id: 'v1' }, { entity_id: 'sensor.robo_total_cleaning_area', device_id: 'v1' },
    { entity_id: 'sensor.robo_current_room', device_id: 'v1' }, { entity_id: 'sensor.robo_filter_time_left', device_id: 'v1' }, { entity_id: 'sensor.robo_sensor_time_left', device_id: 'v1' },
    { entity_id: 'sensor.robo_main_brush_time_left', device_id: 'v1' }, { entity_id: 'sensor.robo_dock_dock_error', device_id: 'v1' },
    { entity_id: 'select.living_room_robo_cleaning_mode', device_id: 'v1' }, { entity_id: 'select.robo_mop_intensity', device_id: 'v1' },
    { entity_id: 'binary_sensor.robo_dock_dirty_water_box', device_id: 'v1' }, { entity_id: 'image.robo_map_0', device_id: 'v1' },
    { entity_id: 'sensor.other_battery', device_id: 'x' },
  ];
  const p = resolveSiblings('vacuum.robo', rows, VACUUM_ROLES)!;
  assert.equal(p.parts.area, 'sensor.robo_cleaning_area');
  assert.equal(p.parts.sensors, 'sensor.robo_sensor_time_left');
  assert.equal(p.parts.mainBrush, 'sensor.robo_main_brush_time_left');
  assert.equal(p.parts.battery, 'sensor.robo_battery');
  const states: Record<string, { state: string; attributes?: Record<string, unknown> }> = {
    'vacuum.robo': { state: 'cleaning' }, 'sensor.robo_battery': { state: '88' }, 'sensor.robo_cleaning_progress': { state: '73' },
    'sensor.robo_cleaning_area': { state: '25.14' }, 'sensor.robo_current_room': { state: 'Kitchen' }, 'sensor.robo_filter_time_left': { state: '55.05' },
    'sensor.robo_sensor_time_left': { state: '-103.9' }, 'sensor.robo_dock_dock_error': { state: 'waste_water_tank_full' },
    'select.living_room_robo_cleaning_mode': { state: 'vac_and_mop', attributes: { options: ['vacuum', 'vac_and_mop', 'mop', 'custom', 'smart_mode'] } },
    'select.robo_mop_intensity': { state: 'medium', attributes: { options: ['off', 'low', 'medium', 'high', 'custom'] } },
    'binary_sensor.robo_dock_dirty_water_box': { state: 'on' }, 'image.robo_map_0': { state: '2026-12-10T08:00:00Z' },
  };
  const get = (id: string) => (states[id] ? { entity_id: id, attributes: {}, ...states[id] } : undefined);
  const v = vacuumView(p, get);
  assert.equal(v.progress, 73);
  assert.equal(v.cleanArea, 25.1);
  assert.equal(v.room, 'Kitchen');
  assert.deepEqual(v.modes, ['vacuum', 'vac_and_mop', 'mop']);
  assert.deepEqual(v.mopLevels, ['low', 'medium', 'high']);
  assert.deepEqual(v.errors, ['waste_water_tank_full']);
  assert.deepEqual(v.tanks, ['dirty']);
  assert.deepEqual(v.care, ['filter:55', 'sensors:-104']);
  assert.equal(v.map, true);
  assert.deepEqual(planVacuum(p, get, 'mode', 'mop'), { domain: 'select', service: 'select_option', data: { entity_id: 'select.living_room_robo_cleaning_mode', option: 'mop' } });
  assert.throws(() => planVacuum(p, get, 'mode', 'custom'));
  assert.throws(() => planVacuum(p, get, 'mop', 'off'));
  assert.throws(() => planVacuum(p, get, 'other', 'x'));
});

test('vacuum: the dock’s own device is folded in by name', () => {
  const rows = [
    { entity_id: 'vacuum.robo', device_id: 'v1' }, { entity_id: 'sensor.robo_battery', device_id: 'v1' },
    { entity_id: 'sensor.robo_dock_dock_error', device_id: 'dock' }, { entity_id: 'binary_sensor.robo_dock_dirty_water_box', device_id: 'dock' },
    { entity_id: 'sensor.other_dock_dock_error', device_id: 'other' },
  ];
  const p = resolveVacuum('vacuum.robo', rows)!;
  assert.equal(p.parts.dockError, 'sensor.robo_dock_dock_error');
  assert.equal(p.parts.dirtyTank, 'binary_sensor.robo_dock_dirty_water_box');
});
