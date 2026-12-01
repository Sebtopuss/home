/**
 * Wake-up alarm for a room (the old app's guest "sleep mode", plus a gentle light alarm).
 * The configured entity is the room's motion-light automation. Setting the alarm pauses it so
 * the lights stay off at night; at the wake-up time the automation comes back and the room's
 * lights fade on. Alarms are kept in /data so a restart does not lose them.
 */
import { readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { ActionError, type AttrValue } from './adapters.ts';

/**
 * sleep: motion lights are paused until `until`. wake: the room's lights fade on at `until`.
 * An alarm can have either or both; sleep mode on its own ends after SLEEP_ALONE.
 */
export interface AlarmEntry { until: number; automationWasOn: boolean; sleep?: boolean; wake?: boolean; fired?: boolean }
export interface AlarmCall { domain: string; service: string; data: Record<string, unknown> }
export const WAKE_BRIGHTNESS = 70;
export const WAKE_FADE_SECONDS = 900;
export const SLEEP_ALONE = 12 * 3600_000;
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
    const wake = !!a && a.wake !== false;
    return { until: a && wake ? a.until : null, sleep: !!a && a.sleep !== false, sleepUntil: a && a.sleep !== false ? a.until : null, lights };
  }

  /** Returns the HA calls to make now. Throws for bad times. */
  set(id: string, automation: string, automationOn: boolean, until: unknown, now = Date.now(), sleep = true): AlarmCall[] {
    if (!Number.isInteger(until)) throw new ActionError(400, 'Choose a wake-up time.');
    const delay = (until as number) - now;
    if (delay < MIN_AHEAD || delay > MAX_AHEAD) throw new ActionError(400, 'Choose a time between 5 minutes and 24 hours from now.');
    return this.store(id, automation, automationOn, { until: until as number, sleep, wake: true });
  }

  /** Sleep mode without changing the alarm: lights stay off until the alarm, or for 12 hours. */
  sleep(id: string, automation: string, automationOn: boolean, on: unknown, now = Date.now()): AlarmCall[] {
    if (typeof on !== 'boolean') throw new ActionError(400, 'That control is not allowed.');
    const a = this.list[id];
    const wake = !!a && a.wake !== false;
    if (!on) {
      if (!a) return [];
      if (!wake) return this.cancel(id, automation);
      return this.store(id, automation, automationOn, { until: a.until, sleep: false, wake: true });
    }
    return this.store(id, automation, automationOn, { until: wake ? a!.until : now + SLEEP_ALONE, sleep: true, wake });
  }

  private store(id: string, automation: string, automationOn: boolean, e: { until: number; sleep: boolean; wake: boolean }): AlarmCall[] {
    const prev = this.list[id];
    const wasOn = prev ? prev.automationWasOn : automationOn;
    const wasPaused = !!prev && prev.sleep !== false;
    this.list[id] = { ...e, automationWasOn: wasOn };
    this.persist();
    if (e.sleep && automationOn) return [{ domain: 'automation', service: 'turn_off', data: { entity_id: automation, stop_actions: false } }];
    if (!e.sleep && wasPaused && wasOn) return [{ domain: 'automation', service: 'turn_on', data: { entity_id: automation } }];
    return [];
  }

  cancel(id: string, automation: string): AlarmCall[] {
    const a = this.list[id];
    if (!a) return [];
    delete this.list[id];
    this.persist();
    return a.automationWasOn && a.sleep !== false ? [{ domain: 'automation', service: 'turn_on', data: { entity_id: automation } }] : [];
  }

  /** Alarms that are due: what to call for each. The caller reports back with done(). */
  due(now = Date.now()): { id: string; late: boolean; automationWasOn: boolean }[] {
    return Object.entries(this.list).filter(([, a]) => a.until <= now)
      .map(([id, a]) => ({ id, late: a.wake === false || now - a.until > GIVE_UP, automationWasOn: a.automationWasOn && a.sleep !== false }));
  }
  done(id: string) { if (this.list[id]) { delete this.list[id]; this.persist(); } }
  /** Forget alarms of devices that no longer exist. */
  prune(ids: Set<string>) { let changed = false; for (const id of Object.keys(this.list)) if (!ids.has(id)) { delete this.list[id]; changed = true; } if (changed) this.persist(); }
}

export function wakeCalls(automation: string, automationWasOn: boolean, lights: string[], late: boolean): AlarmCall[] {
  const calls: AlarmCall[] = [];
  if (automationWasOn) calls.push({ domain: 'automation', service: 'turn_on', data: { entity_id: automation } });
  // Sunrise: start at the faintest glow, then fade up slowly.
  if (!late && lights.length) calls.push(
    { domain: 'light', service: 'turn_on', data: { entity_id: lights, brightness_pct: 1 } },
    { domain: 'light', service: 'turn_on', data: { entity_id: lights, brightness_pct: WAKE_BRIGHTNESS, transition: WAKE_FADE_SECONDS } },
  );
  return calls;
}
