import { useState } from 'preact/hooks';
import type { ViewModel } from '../types.ts';
import { Icon } from '../icons.tsx';
import { t, lang, setLang } from '../i18n.ts';
import { theme, applyTheme, say, errorText } from '../store.ts';
import { roomSummary, greeting } from '../summary.ts';
import { PupAvatar } from '../components/PupAvatar.tsx';
import { DoorbellBanner, Notices, ShoppingCard, Cameras } from '../components/HomeExtras.tsx';
import { Art, nowPlaying } from '../components/Media.tsx';
import { ovenStatus, dishwasherStatus, printerStatus, alarmStatus } from '../components/Details.tsx';
import { isOn, cap } from '../components/DeviceCard.tsx';
import { openDevice } from '../store.ts';
import type { DeviceView } from '../types.ts';
import { TYPE_ICON } from '../icons.tsx';
import { OwnerSheet } from '../components/OwnerSheet.tsx';
import { api } from '../api.ts';

function QuickAction({ id, name, icon, on }: { id: string; name: string; icon: string; on?: boolean }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const isMode = typeof on === 'boolean';
  return (
    <button type="button" class={`quick${on ? ' on' : ''}`} aria-busy={state === 'busy'} aria-pressed={isMode ? on : undefined} disabled={state === 'busy'} onClick={async () => {
      setState('busy');
      try {
        if (isMode) { await api.action(id, 'toggle', !on); setState('idle'); }
        else { await api.action(id, 'activate'); setState('done'); setTimeout(() => setState('idle'), 2000); }
      } catch (e) { setState('idle'); say(errorText(e)); }
    }}>
      <span class="quick-icon"><Icon name={state === 'done' ? 'check' : icon} /></span>
      <span class="quick-text">{name}{isMode && <small>{on ? t('On') : t('Off')}</small>}</span>
    </button>
  );
}

function happening(d: DeviceView) {
  if (!isOn(d)) return null;
  if (d.type === 'tv' || d.type === 'media') { const np = nowPlaying(d); return np.title ? [np.title, np.line2].filter(Boolean).join(' · ') : np.app ?? t('On'); }
  if (d.type === 'oven') return ovenStatus(d);
  if (d.type === 'dishwasher') return dishwasherStatus(d);
  if (d.type === 'printer') return printerStatus(d);
  if (d.type === 'alarm') return alarmStatus(d);
  if (d.type === 'vacuum') return cap(String(d.attrs.status ?? d.state));
  return null;
}

/** Things worth a glance: what's playing, the oven, the vacuum. Tap to open the full controls. */
function HappeningNow({ v }: { v: ViewModel }) {
  const items = [...new Map(v.rooms.flatMap(r => r.devices).map(d => [d.id, d])).values()].map(d => ({ d, text: happening(d) })).filter(x => x.text);
  if (!items.length) return null;
  return (
    <section aria-labelledby="now-h">
      <h2 id="now-h" class="section-h">{t('Happening now')}</h2>
      <div class="now-strip">
        {items.map(({ d, text }) => (
          <button type="button" class="now-item" onClick={() => { openDevice.value = d.id; }}>
            {d.type === 'tv' || d.type === 'media' ? <Art d={d} size={52} /> : <span class="art art-empty" style={{ '--s': '52px' }}><Icon name={TYPE_ICON[d.type]} /></span>}
            <span><b>{d.name}</b><small>{text}</small></span>
          </button>
        ))}
      </div>
    </section>
  );
}

export function ClimateLine({ c }: { c: { temp: number | null; humidity: number | null } }) {
  if (c.temp === null && c.humidity === null) return null;
  return (
    <span class="climate-line">
      {c.temp !== null && <span><Icon name="thermo" size={14} />{c.temp.toFixed(1)}°</span>}
      {c.humidity !== null && <span><Icon name="drop" size={14} />{c.humidity}%</span>}
    </span>
  );
}

export function Home({ v }: { v: ViewModel }) {
  const [owner, setOwner] = useState(false);
  const nextTheme = theme.value === 'auto' ? 'dark' : theme.value === 'dark' ? 'light' : 'auto';
  return (
    <main class="screen">
      <div class="topbar">
        <span class="eyebrow">{new Date().toLocaleDateString(lang.value === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'long' })}</span>
        <div class="top-actions">
          {v.role === 'owner'
            ? <button type="button" class="owner-btn on" onClick={async () => { try { await api.lock(); say(t('Owner mode locked')); } catch (e) { say(errorText(e)); } }}><Icon name="lock" size={16} />{t('Lock')}</button>
            : <button type="button" class="owner-btn" onClick={() => setOwner(true)}><Icon name="unlock" size={16} />{t('Owner login')}</button>}
          <button type="button" class="icon-btn small" aria-label={`${t('Theme')}: ${t(theme.value[0].toUpperCase() + theme.value.slice(1))}`} onClick={() => applyTheme(nextTheme)}>
            <Icon name={theme.value === 'auto' ? 'auto' : theme.value === 'dark' ? 'moon' : 'sun'} size={20} />
          </button>
          <button type="button" class="icon-btn small lang" aria-label={t('Language')} onClick={() => setLang(lang.value === 'nl' ? 'en' : 'nl')}>
            {lang.value === 'nl' ? 'EN' : 'NL'}
          </button>
        </div>
      </div>
      <h1 class="hi">{greeting()}.</h1>
      <p class="sub">{v.welcome[lang.value] || v.welcome.en}</p>

      {v.home && <DoorbellBanner home={v.home} />}
      {v.home && <Notices home={v.home} />}

      {v.pup.enabled && (
        <a class="pupbar" href="#/pup" aria-label={t('Chat with Pup')}>
          <PupAvatar avatar={v.pup.avatar} size={40} />
          <span class="pupbar-text"><b>Pup{v.pup.mood ? <small> · {t(v.pup.mood)}</small> : null}</b><span>{v.pup.line ?? t('Ask me anything about the house.')}</span></span>
          <span class="pill small primary">{t('Chat')}</span>
        </a>
      )}


      <HappeningNow v={v} />

      {v.quickActions.length > 0 && (
        <section aria-labelledby="qa-h">
          <h2 id="qa-h" class="section-h">{t('Routines')}</h2>
          <div class="quicks">{v.quickActions.map(q => <QuickAction {...q} />)}</div>
        </section>
      )}

      {v.home && <ShoppingCard home={v.home} />}

      <section aria-labelledby="rooms-h">
        <h2 id="rooms-h" class="section-h">{t('Rooms')}</h2>
        {v.rooms.length === 0 ? <p class="empty">{t('Ask the owner to add rooms in Settings.')}</p> : (
          <div class="tiles">
            {v.rooms.map(r => {
              const sum = roomSummary(r.devices);
              return (
                <a class={`tile${sum.lit ? ' lit' : ''}`} href={`#/room/${r.id}`}>
                  <Icon name={r.icon} size={26} />
                  <span><b>{r.name}</b><small>{sum.text}</small>{r.climate && <ClimateLine c={r.climate} />}</span>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {v.home && <Cameras home={v.home} />}

      <OwnerSheet open={owner} onClose={() => setOwner(false)} />
    </main>
  );
}
