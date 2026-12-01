import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSiblings, dishwasherView, printerView, planPrinter, programName, DISHWASHER_ROLES, PRINTER_ROLES } from '../server/devices/appliances.ts';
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
