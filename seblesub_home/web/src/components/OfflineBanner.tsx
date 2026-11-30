import { view, link } from '../store.ts';
import { Icon } from '../icons.tsx';
import { t } from '../i18n.ts';

export function OfflineBanner() {
  const text = link.value === 'lost' ? t('Reconnecting…') : view.value && !view.value.connected ? t('Home Assistant is offline. Controls come back by themselves.') : null;
  if (!text) return null;
  return <div class="banner" role="status"><Icon name="wifi" size={18} />{text}</div>;
}
