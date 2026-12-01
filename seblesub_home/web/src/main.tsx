import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import './theme.css';
import './app.css';
import { view, bootError, toast, connect, applyTheme } from './store.ts';
import { lang, t } from './i18n.ts';
import { TabBar, type Tab } from './components/TabBar.tsx';
import { OfflineBanner } from './components/OfflineBanner.tsx';
import { Home } from './screens/Home.tsx';
import { Rooms, Room } from './screens/Rooms.tsx';
import { Music } from './screens/Music.tsx';
import { Pup } from './screens/Pup.tsx';
import { Settings } from './screens/Settings.tsx';
import { PupFace } from './components/PupFace.tsx';
import { DeviceSheet } from './components/Details.tsx';

function useHash() {
  const [hash, setHash] = useState(location.hash || '#/');
  useEffect(() => {
    const on = () => { setHash(location.hash || '#/'); window.scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return hash;
}

function App() {
  const hash = useHash();
  void lang.value; // re-render on language change
  const v = view.value;
  if (!v) {
    return (
      <main class="screen boot">
        <PupFace size={88} sleepy={!!bootError.value} />
        <p>{bootError.value ?? t('Loading…')}</p>
      </main>
    );
  }
  const hasMusic = !!v.music?.players.length || v.rooms.some(r => r.devices.some(d => d.type === 'media' || d.type === 'tv'));
  const tabs: Tab[] = [
    { href: '#/', icon: 'home', label: 'Home' },
    { href: '#/rooms', icon: 'rooms', label: 'Rooms' },
    ...(hasMusic ? [{ href: '#/music', icon: 'music', label: 'Music' }] : []),
    ...(v.pup.enabled ? [{ href: '#/pup', icon: 'pup', label: 'Pup' }] : []),
    ...(v.role === 'owner' ? [{ href: '#/settings', icon: 'settings', label: 'Settings' }] : []),
  ];
  const [, route, arg] = hash.split('/');
  const current = route === 'room' ? '#/rooms' : `#/${route ?? ''}`;
  let screen;
  switch (route) {
    case 'rooms': screen = <Rooms v={v} />; break;
    case 'room': screen = <Room v={v} id={decodeURIComponent(arg ?? '')} />; break;
    case 'music': screen = <Music v={v} />; break;
    case 'pup': screen = <Pup v={v} />; break;
    case 'settings': screen = v.role === 'owner' ? <Settings /> : <Home v={v} />; break;
    default: screen = <Home v={v} />;
  }
  return (
    <div class="app">
      <OfflineBanner />
      {screen}
      {toast.value && <div class="toast" role="status" key={toast.value.id}>{toast.value.text}</div>}
      <DeviceSheet />
      <TabBar tabs={tabs} current={current} />
    </div>
  );
}

applyTheme();
document.documentElement.lang = lang.value;
void connect();
render(<App />, document.getElementById('app')!);
