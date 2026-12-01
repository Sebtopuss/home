import type { EntityInfo, EntityState } from '../ha/client.ts';

/** Music Assistant players and the config entry the search and library services need. */
export interface MusicParts { entry: string; players: { entity: string; name: string; area: string | null }[] }

export interface MusicPlayer {
  id: string; name: string; area: string | null; state: string;
  title: string | null; artist: string | null; album: string | null;
  volume: number | null; muted: boolean; shuffle: boolean | null; repeat: string | null;
  art: string | null; duration: number | null; position: number | null; positionAt: string | null;
}
export interface MusicItem { uri: string; type: string; name: string; sub: string | null; image: string | null }

export const MUSIC_TYPES = ['track', 'album', 'artist', 'playlist', 'radio'] as const;
export type MusicType = typeof MUSIC_TYPES[number];
const PLURAL: Record<MusicType, string> = { track: 'tracks', album: 'albums', artist: 'artists', playlist: 'playlists', radio: 'radio' };

export function resolveMusic(rows: EntityInfo[]): MusicParts | null {
  const ma = rows.filter(r => r.domain === 'media_player' && r.platform === 'music_assistant');
  const entry = ma.find(r => r.config_entry_id)?.config_entry_id;
  if (!entry || !ma.length) return null;
  return { entry, players: ma.map(r => ({ entity: r.entity_id, name: r.name.replace(/\s*\+$/, '').trim() || r.name, area: r.area })) };
}

const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Reachable players, the ones playing first; rank puts the app's own rooms ahead of the rest. */
export function musicPlayers(m: MusicParts, get: (id: string) => EntityState | undefined, rank: (area: string | null) => number = () => 0): MusicPlayer[] {
  const order: Record<string, number> = { playing: 0, paused: 1, buffering: 1 };
  return m.players.flatMap(p => {
    const s = get(p.entity);
    if (!s || s.state === 'unavailable' || s.state === 'unknown') return [];
    const a = s.attributes;
    const vol = num(a.volume_level);
    const pic = str(a.entity_picture);
    return [{
      id: p.entity, name: p.name, area: p.area, state: s.state,
      title: str(a.media_title), artist: str(a.media_artist), album: str(a.media_album_name),
      volume: vol === null ? null : Math.round(vol * 100), muted: a.is_volume_muted === true,
      shuffle: typeof a.shuffle === 'boolean' ? a.shuffle : null, repeat: str(a.repeat),
      art: pic ? String(hash(pic)) : null,
      duration: num(a.media_duration), position: num(a.media_position), positionAt: str(a.media_position_updated_at),
    }];
  }).sort((x, y) => (order[x.state] ?? 2) - (order[y.state] ?? 2) || rank(x.area) - rank(y.area) || x.name.localeCompare(y.name));
}

function hash(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }

type Raw = { uri?: unknown; media_type?: unknown; name?: unknown; image?: unknown; artists?: { name?: unknown }[]; album?: { name?: unknown }; owner?: unknown; version?: unknown };

function item(r: Raw): MusicItem | null {
  const uri = str(r.uri), type = str(r.media_type), name = str(r.name);
  if (!uri || !type || !name || !(MUSIC_TYPES as readonly string[]).includes(type)) return null;
  const artists = Array.isArray(r.artists) ? r.artists.map(a => str(a?.name)).filter((x): x is string => !!x).join(', ') : '';
  const sub = type === 'track' ? [artists, str(r.album?.name)].filter(Boolean).join(' · ') : type === 'album' ? artists : type === 'playlist' ? str(r.owner) : null;
  const image = str(r.image);
  return { uri, type, name, sub: sub || null, image: image && /^https:\/\//.test(image) ? image : null };
}

/** music_assistant.search → items per type, in a fixed order. */
export function searchResults(resp: unknown): Record<string, MusicItem[]> {
  const out: Record<string, MusicItem[]> = {};
  const r = (resp ?? {}) as Record<string, unknown>;
  for (const t of MUSIC_TYPES) {
    const list = r[PLURAL[t]];
    out[PLURAL[t]] = Array.isArray(list) ? list.map(x => item(x as Raw)).filter((x): x is MusicItem => !!x) : [];
  }
  return out;
}

/** music_assistant.get_library answers { items: [...] } (or a bare list on older versions). */
export function libraryItems(resp: unknown): MusicItem[] {
  const list = Array.isArray(resp) ? resp : Array.isArray((resp as { items?: unknown })?.items) ? (resp as { items: unknown[] }).items : [];
  return list.map(x => item(x as Raw)).filter((x): x is MusicItem => !!x);
}

/** Only URIs that look like a Music Assistant item (provider://type/id). */
export const isMusicUri = (v: unknown): v is string => typeof v === 'string' && v.length <= 500 && /^[\w.+-]+:\/\/[\w-]+\/\S+$/.test(v);
