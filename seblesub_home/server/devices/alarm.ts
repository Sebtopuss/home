/**
 * Wake-up alarm for a room (the old app's guest "sleep mode", plus a gentle light alarm).
 * The configured entity is the room's motion-light automation. Setting the alarm pauses it so
 * the lights stay off at night; at the wake-up time the automation comes back and the room's
 * lights fade on. Alarms are kept in /data so a restart does not lose them.
 */
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { ActionError, type AttrValue } from './adapters.ts';

export interface AlarmEntry { until: number; automationWasOn: boolean; fired?: boolean }
export interface AlarmCall { domain: string; service: string; data: Record<string, unknown> }
export const WAKE_BRIGHTNESS = 40;
export const WAKE_FADE_SECONDS = 300;
const MIN_AHEAD = 5 * 60_000, MAX_AHEAD = 24 * 3600_000, GIVE_UP = 3 * 3600_000;

export class Alarms {
  private file: string;
  private list: Record<string, AlarmEntry> = {};
  constructor(file: string) {
    this.file = file;
    try { if (existsSync(file)) this.list = JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch { this.list = {}; }
  }
  private persist() { const tmp = this.file + '.tmp'; writeFileSync(tmp, JSON.stringify(this.list)); renameSync(tmp, this.file); }

  get(id: string): AlarmEntry | undefined { return this.list[id]; }
  view(id: string, lights: number): Record<string, AttrValue> {
    const a = this.list[id];
    return { until: a ? a.until : null, lights };
  }

  /** Returns the HA calls to make now. Throws for bad times. */
  set(id: string, automation: string, automationOn: boolean, until: unknown, now = Date.now()): AlarmCall[] {
    if (!Number.isInteger(until)) throw new ActionError(400, 'Choose a wake-up time.');
    const delay = (until as number) - now;
    if (delay < MIN_AHEAD || delay > MAX_AHEAD) throw new ActionError(400, 'Choose a time between 5 minutes and 24 hours from now.');
    const wasOn = this.list[id] ? this.list[id].automationWasOn : automationOn;
    this.list[id] = { until: until as number, automationWasOn: wasOn };
    this.persist();
    return automationOn ? [{ domain: 'automation', service: 'turn_off', data: { entity_id: automation, stop_actions: false } }] : [];
  }

  cancel(id: string, automation: string): AlarmCall[] {
    const a = this.list[id];
    if (!a) return [];
    delete this.list[id];
    this.persist();
    return a.automationWasOn ? [{ domain: 'automation', service: 'turn_on', data: { entity_id: automation } }] : [];
  }

  /** Alarms that are due: what to call for each. The caller reports back with done(). */
  due(now = Date.now()): { id: string; late: boolean; automationWasOn: boolean }[] {
    return Object.entries(this.list).filter(([, a]) => a.until <= now).map(([id, a]) => ({ id, late: now - a.until > GIVE_UP, automationWasOn: a.automationWasOn }));
  }
  done(id: string) { if (this.list[id]) { delete this.list[id]; this.persist(); } }
  /** Forget alarms of devices that no longer exist. */
  prune(ids: Set<string>) { let changed = false; for (const id of Object.keys(this.list)) if (!ids.has(id)) { delete this.list[id]; changed = true; } if (changed) this.persist(); }
}

export function wakeCalls(automation: string, automationWasOn: boolean, lights: string[], late: boolean): AlarmCall[] {
  const calls: AlarmCall[] = [];
  if (automationWasOn) calls.push({ domain: 'automation', service: 'turn_on', data: { entity_id: automation } });
  if (!late && lights.length) calls.push({ domain: 'light', service: 'turn_on', data: { entity_id: lights, brightness_pct: WAKE_BRIGHTNESS, transition: WAKE_FADE_SECONDS } });
  return calls;
}
