import { useState } from 'preact/hooks';
import type { ViewModel } from '../types.ts';
import { Icon } from '../icons.tsx';
import { t, lang, setLang } from '../i18n.ts';
import { theme, applyTheme, say, errorText } from '../store.ts';
import { roomSummary, greeting } from '../summary.ts';
import { PupFace } from '../components/PupFace.tsx';
import { OwnerSheet } from '../components/OwnerSheet.tsx';
import { api } from '../api.ts';

function QuickAction({ id, name, icon }: { id: string; name: string; icon: string }) {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  return (
    <button type="button" class="quick" aria-busy={state === 'busy'} disabled={state === 'busy'} onClick={async () => {
      setState('busy');
      try { await api.action(id, 'activate'); setState('done'); setTimeout(() => setState('idle'), 2000); }
      catch (e) { setState('idle'); say(errorText(e)); }
    }}>
      <span class="quick-icon"><Icon name={state === 'done' ? 'check' : icon} /></span>{name}
    </button>
  );
}

export function Home({ v }: { v: ViewModel }) {
  const [owner, setOwner] = useState(false);
  const nextTheme = theme.value === 'auto' ? 'dark' : theme.value === 'dark' ? 'light' : 'auto';
  const sensors = v.rooms.flatMap(r => r.devices).filter(d => d.type === 'sensor' && d.available).slice(0, 4);
  return (
    <main class="screen">
      <div class="topbar">
        <span class="eyebrow">{new Date().toLocaleDateString(lang.value === 'nl' ? 'nl-NL' : 'en-GB', { weekday: 'long' })}</span>
        <div class="top-actions">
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

      {sensors.length > 0 && (
        <div class="chips">{sensors.map(d => <span class="chip">{d.name} {String(d.attrs.value ?? d.state)}{d.attrs.unit ? String(d.attrs.unit) : ''}</span>)}</div>
      )}

      {v.quickActions.length > 0 && (
        <section aria-labelledby="qa-h">
          <h2 id="qa-h" class="section-h">{t('Shortcuts')}</h2>
          <div class="quicks">{v.quickActions.map(q => <QuickAction {...q} />)}</div>
        </section>
      )}

      <section aria-labelledby="rooms-h">
        <h2 id="rooms-h" class="section-h">{t('Rooms')}</h2>
        {v.rooms.length === 0 ? <p class="empty">{t('Ask the owner to add rooms in Settings.')}</p> : (
          <div class="tiles">
            {v.rooms.map(r => {
              const sum = roomSummary(r.devices);
              return (
                <a class={`tile${sum.lit ? ' lit' : ''}`} href={`#/room/${r.id}`}>
                  <Icon name={r.icon} size={26} />
                  <span><b>{r.name}</b><small>{sum.text}</small></span>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {v.pup.enabled && v.pup.line && (
        <a class="card pupnote" href="#/pup"><PupFace size={44} /><p><b>Pup:</b> {v.pup.line}</p></a>
      )}

      <footer class="foot">
        {v.role === 'owner'
          ? <button type="button" class="link-btn" onClick={async () => { try { await api.lock(); } catch (e) { say(errorText(e)); } }}><Icon name="lock" size={16} />{t('Lock')} {t('Owner mode').toLowerCase()}</button>
          : <button type="button" class="link-btn" onClick={() => setOwner(true)}><Icon name="unlock" size={16} />{t('Owner')}</button>}
      </footer>
      <OwnerSheet open={owner} onClose={() => setOwner(false)} />
    </main>
  );
}
