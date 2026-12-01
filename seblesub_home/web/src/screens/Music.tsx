import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ViewModel, MusicPlayer, MusicItem, DeviceView } from '../types.ts';
import { api } from '../api.ts';
import { Icon } from '../icons.tsx';
import { Sheet, Range, IconButton } from '../ui.tsx';
import { say, errorText } from '../store.ts';
import { t } from '../i18n.ts';
import { Progress } from '../components/Media.tsx';
import { DeviceCard } from '../components/DeviceCard.tsx';

const KINDS = [['playlist', 'Playlists'], ['album', 'Albums'], ['artist', 'Artists'], ['radio', 'Radio']] as const;
const PICK_KEY = 'sh-music-player';
const buzz = () => { try { navigator.vibrate?.(8); } catch { /* not supported */ } };

/** Covers come through our server; a missing one becomes a warm tile with the first letter. */
function Cover({ item, round = false }: { item: Pick<MusicItem, 'name' | 'image'>; round?: boolean }) {
  const [failed, setFailed] = useState(false);
  const hue = useMemo(() => { let h = 0; for (const c of item.name) h = (h * 31 + c.charCodeAt(0)) % 360; return 290 + (h % 50); }, [item.name]);
  const cls = `cover${round ? ' round' : ''}`;
  if (!item.image || failed) return <span class={`${cls} cover-empty`} style={{ '--h': hue }} aria-hidden="true">{item.name.replace(/^the\s+/i, '').charAt(0).toUpperCase()}</span>;
  return <img class={cls} src={`/api/music/img?u=${encodeURIComponent(item.image)}`} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

function PlayerArt({ p }: { p: MusicPlayer }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!p.art || failed === p.art) return <span class="np-cover cover-empty" style={{ '--h': 320 }}><Icon name="music" size={56} /></span>;
  return <img class="np-cover" src={`/api/art/${encodeURIComponent(p.id)}?v=${p.art}`} alt="" onError={() => setFailed(p.art)} />;
}

function EqBars({ on }: { on: boolean }) {
  return <span class={`eq${on ? ' on' : ''}`} aria-hidden="true"><i /><i /><i /></span>;
}

export function Music({ v }: { v: ViewModel }) {
  const players = v.music?.players ?? [];
  const others = [...new Map(v.rooms.flatMap(r => r.devices.filter(d => d.type === 'media' || d.type === 'tv').map(d => [d.id, { d, room: r.name }] as const))).values()];
  const [pick, setPick] = useState<string | null>(() => { try { return localStorage.getItem(PICK_KEY); } catch { return null; } });
  const player = players.find(p => p.id === pick) ?? players[0];
  const choose = (id: string) => { setPick(id); try { localStorage.setItem(PICK_KEY, id); } catch { /* private mode */ } };

  if (!players.length) {
    return (
      <main class="screen">
        <h1 class="hi">{t('Music')}</h1>
        {others.length === 0 && <p class="empty">{t('No music players here yet.')}</p>}
        <div class="list">{others.map(({ d, room }) => <div><h2 class="section-h">{room}</h2><DeviceCard key={d.id} d={d} /></div>)}</div>
      </main>
    );
  }

  return (
    <main class="screen music">
      <h1 class="hi">{t('Music')}</h1>
      <Speakers players={players} current={player!.id} onPick={choose} />
      <Stage p={player!} players={players} />
      <Browse player={player!} />
      {others.length > 0 && (
        <>
          <h2 class="section-h">{t('Speakers and TVs')}</h2>
          <div class="list">{others.map(({ d }) => <DeviceCard key={d.id} d={d} />)}</div>
        </>
      )}
    </main>
  );
}

function Speakers({ players, current, onPick }: { players: MusicPlayer[]; current: string; onPick: (id: string) => void }) {
  return (
    <div class="speakers" role="radiogroup" aria-label={t('Play on')}>
      {players.map(p => (
        <button type="button" role="radio" aria-checked={p.id === current} class="speaker" onClick={() => onPick(p.id)}>
          <EqBars on={p.state === 'playing'} />
          <span>{p.name}</span>
        </button>
      ))}
    </div>
  );
}

async function send(player: MusicPlayer, action: string, extra: { uri?: string; type?: string; value?: unknown } = {}) {
  try { await api.music({ player: player.id, action, ...extra }); return true; }
  catch (e) { say(errorText(e)); return false; }
}

/** The one big moment: the cover, lit from behind by its own colours. */
function Stage({ p, players }: { p: MusicPlayer; players: MusicPlayer[] }) {
  const [busy, setBusy] = useState(false);
  const act = async (a: string, value?: unknown) => { setBusy(true); await send(p, a, value === undefined ? {} : { value }); setBusy(false); };
  const playing = p.state === 'playing';
  const hasMedia = !!p.title;
  const elsewhere = players.filter(x => x.id !== p.id && x.state === 'playing' && x.title);
  const asDevice = { id: p.id, state: p.state, attrs: { duration: p.duration, position: p.position, positionAt: p.positionAt } } as unknown as DeviceView;
  const nextRepeat = p.repeat === 'off' ? 'all' : p.repeat === 'all' ? 'one' : 'off';
  return (
    <section class={`stage${playing ? ' playing' : ''}`} aria-label={t('Now playing')}>
      {p.art && <img class="stage-glow" src={`/api/art/${encodeURIComponent(p.id)}?v=${p.art}`} alt="" aria-hidden="true" />}
      <div class="stage-inner">
        <PlayerArt p={p} />
        <div class="stage-text">
          <b>{p.title ?? t('Nothing playing')}</b>
          <span>{hasMedia ? [p.artist, p.album].filter(Boolean).join(' – ') : t('Pick something below to play on {name}.').replace('{name}', p.name)}</span>
        </div>
        {hasMedia && <Progress d={asDevice} />}
        <div class="transport">
          <IconButton icon="shuffle" label={t('Shuffle')} pressed={p.shuffle === true} disabled={busy || p.shuffle === null} onClick={() => void act('shuffle', !p.shuffle)} />
          <IconButton icon="prev" label={t('Previous')} disabled={busy || !hasMedia} onClick={() => void act('previous')} />
          <button type="button" class="big-play" aria-label={playing ? t('Pause') : t('Play')} disabled={busy || !hasMedia} onClick={() => { buzz(); void act('play_pause'); }}>
            <Icon name={playing ? 'pause' : 'play'} size={30} />
          </button>
          <IconButton icon="next" label={t('Next')} disabled={busy || !hasMedia} onClick={() => void act('next')} />
          <IconButton icon="repeat" label={p.repeat === 'one' ? t('Repeat one') : t('Repeat')} pressed={!!p.repeat && p.repeat !== 'off'} disabled={busy || !p.repeat} onClick={() => void act('repeat', nextRepeat)} />
        </div>
        {p.volume !== null && (
          <div class="vol-row">
            <Icon name={p.volume === 0 || p.muted ? 'mute' : 'volume'} size={20} />
            <Range label={t('Volume')} value={p.volume} min={0} max={100} onCommit={x => void act('volume', x)} />
          </div>
        )}
      </div>
      {elsewhere.length > 0 && (
        <div class="elsewhere">
          {elsewhere.map(x => (
            <button type="button" class="elsewhere-row" onClick={async () => { if (await send(p, 'transfer', { value: x.id })) say(t('Moved the music to {name}').replace('{name}', p.name)); }}>
              <EqBars on />
              <span><b>{x.title}</b><small>{x.name}</small></span>
              <em>{t('Move here')}</em>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function Browse({ player }: { player: MusicPlayer }) {
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<string>('playlist');
  const [items, setItems] = useState<MusicItem[] | null>(null);
  const [results, setResults] = useState<Record<string, MusicItem[]> | null>(null);
  const [error, setError] = useState('');
  const [menu, setMenu] = useState<MusicItem | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current; setItems(null); setError('');
    api.musicLibrary(kind).then(r => { if (n === seq.current) setItems(r.items); }).catch(e => { if (n === seq.current) setError(errorText(e)); });
  }, [kind]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults(null); return; }
    const timer = setTimeout(() => {
      const n = ++seq.current; setError('');
      api.musicSearch(term).then(r => { if (n === seq.current) setResults(r.results); }).catch(e => { if (n === seq.current) setError(errorText(e)); });
    }, 350);
    return () => clearTimeout(timer);
  }, [q]);

  const play = async (item: MusicItem, action = 'play') => {
    buzz();
    if (await send(player, action, { uri: item.uri, type: item.type })) {
      const msg: Record<string, string> = { play: 'Playing {item} on {name}', next_up: '{item} plays next', queue: 'Added {item} to the queue', radio: 'Started radio from {item}' };
      say(t(msg[action]).replace('{item}', item.name).replace('{name}', player.name));
    }
  };

  const searching = q.trim().length >= 2;
  return (
    <section class="browse">
      <label class="music-search">
        <Icon name="search" size={20} />
        <input type="search" value={q} placeholder={t('Songs, artists, playlists, radio')} aria-label={t('Search music')} onInput={e => setQ((e.target as HTMLInputElement).value)} />
        {q && <button type="button" class="link-btn" aria-label={t('Clear search')} onClick={() => setQ('')}><Icon name="close" size={18} /></button>}
      </label>
      {error && <p class="error">{error}</p>}
      {searching ? (
        results === null ? <p class="muted">{t('Searching…')}</p> : <Results results={results} onPlay={play} onMore={setMenu} />
      ) : (
        <>
          <div class="seg" role="tablist">
            {KINDS.map(([k, label]) => <button type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{t(label)}</button>)}
          </div>
          {items === null && !error && <p class="muted">{t('Loading…')}</p>}
          {items && items.length === 0 && <p class="empty">{t('Nothing in your library here yet. Search above to find something.')}</p>}
          {items && items.length > 0 && <Grid items={items} round={kind === 'artist'} onPlay={play} onMore={setMenu} />}
        </>
      )}
      <Sheet open={!!menu} title={menu?.name ?? ''} onClose={() => setMenu(null)}>
        {menu && (
          <div class="menu-list">
            <p class="muted">{t('On {name}').replace('{name}', player.name)}</p>
            <button type="button" class="pill primary wide" onClick={() => { void play(menu); setMenu(null); }}><Icon name="play" size={18} />{t('Play now')}</button>
            {menu.type !== 'radio' && <button type="button" class="pill wide" onClick={() => { void play(menu, 'next_up'); setMenu(null); }}><Icon name="next" size={18} />{t('Play next')}</button>}
            {menu.type !== 'radio' && <button type="button" class="pill wide" onClick={() => { void play(menu, 'queue'); setMenu(null); }}><Icon name="list" size={18} />{t('Add to queue')}</button>}
            {(menu.type === 'track' || menu.type === 'artist') && <button type="button" class="pill wide" onClick={() => { void play(menu, 'radio'); setMenu(null); }}><Icon name="sparkle" size={18} />{t('Start radio')}</button>}
          </div>
        )}
      </Sheet>
    </section>
  );
}

type Handlers = { onPlay: (i: MusicItem) => void; onMore: (i: MusicItem) => void };

function Grid({ items, round, onPlay, onMore }: { items: MusicItem[]; round?: boolean } & Handlers) {
  return (
    <div class="cover-grid">
      {items.map(i => (
        <div class="cover-item">
          <button type="button" class="cover-btn" onClick={() => onPlay(i)} aria-label={`${t('Play')} ${i.name}`}>
            <Cover item={i} round={round} />
            <span class="cover-play"><Icon name="play" size={20} /></span>
          </button>
          <div class="cover-meta">
            <span><b>{i.name}</b>{i.sub && <small>{i.sub}</small>}</span>
            <button type="button" class="more" aria-label={`${t('More options for')} ${i.name}`} onClick={() => onMore(i)}><Icon name="plus" size={18} /></button>
          </div>
        </div>
      ))}
    </div>
  );
}

function Results({ results, onPlay, onMore }: { results: Record<string, MusicItem[]> } & Handlers) {
  const tracks = results.tracks ?? [];
  const shelves = [['artists', 'Artists'], ['albums', 'Albums'], ['playlists', 'Playlists'], ['radio', 'Radio']] as const;
  const any = tracks.length || shelves.some(([k]) => results[k]?.length);
  if (!any) return <p class="empty">{t('No matches. Try another spelling or a shorter search.')}</p>;
  return (
    <>
      {tracks.length > 0 && (
        <>
          <h2 class="section-h">{t('Songs')}</h2>
          <div class="track-list">
            {tracks.slice(0, 6).map(i => (
              <div class="track">
                <button type="button" class="track-main" onClick={() => onPlay(i)}>
                  <Cover item={i} />
                  <span><b>{i.name}</b>{i.sub && <small>{i.sub}</small>}</span>
                </button>
                <button type="button" class="more" aria-label={`${t('More options for')} ${i.name}`} onClick={() => onMore(i)}><Icon name="plus" size={18} /></button>
              </div>
            ))}
          </div>
        </>
      )}
      {shelves.map(([k, label]) => (results[k]?.length ? (
        <>
          <h2 class="section-h">{t(label)}</h2>
          <div class="shelf"><Grid items={results[k]} round={k === 'artists'} onPlay={onPlay} onMore={onMore} /></div>
        </>
      ) : null))}
    </>
  );
}
