import type { EntityInfo, EntityState } from '../ha/client.ts';

/** vacuum.clean_area is feature 16384 (CLEAN_AREA). */
export const CLEAN_AREA = 16384;
export const canCleanArea = (s: EntityState | undefined) => !!s && (Number(s.attributes.supported_features) & CLEAN_AREA) !== 0;

const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Home Assistant areas that hold entities; the app's own room names come first. */
export function areasOf(rows: EntityInfo[], roomNames: string[]): { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const r of rows) if (r.area_id && r.area && !seen.has(r.area_id)) seen.set(r.area_id, r.area);
  const rooms = roomNames.map(norm);
  const rank = (name: string) => { const i = rooms.indexOf(norm(name)); return i < 0 ? rooms.length : i; };
  return [...seen].map(([id, name]) => ({ id, name }))
    .sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}
