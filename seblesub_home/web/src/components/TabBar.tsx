import { Icon } from '../icons.tsx';
import { t } from '../i18n.ts';

export interface Tab { href: string; icon: string; label: string }
export function TabBar({ tabs, current }: { tabs: Tab[]; current: string }) {
  return (
    <nav class="tabbar" aria-label="Main">
      {tabs.map(tab => (
        <a href={tab.href} class="tab" aria-current={current === tab.href ? 'page' : undefined}>
          <Icon name={tab.icon} size={24} /><span>{t(tab.label)}</span>
        </a>
      ))}
    </nav>
  );
}
