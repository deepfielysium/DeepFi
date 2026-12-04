'use client';

import Logo from './Logo';
import LanguageSwitch from './LanguageSwitch';
import { SOCIAL } from '@/lib/nav';
import { useI18n, type Key } from '@/lib/i18n';

const LINKS: { href: string; key: Key }[] = [
  { href: '/#protocol', key: 'nav.protocol' },
  { href: '/app', key: 'nav.mining' },
  { href: '/#foreman', key: 'nav.foreman' },
  { href: '/docs', key: 'nav.docs' },
  { href: '/app/treasury', key: 'nav.transparency' },
];

export default function SiteNav() {
  const { t } = useI18n();
  return (
    <nav className="nav wrap" aria-label="Main">
      <Logo />
      <ul className="nav-links">
        {LINKS.map((n) => (
          <li key={n.key}>
            <a href={n.href}>{t(n.key)}</a>
          </li>
        ))}
      </ul>
      <details className="nav-menu">
        <summary aria-label={t('nav.menu')}>{t('nav.menu')}</summary>
        <ul>
          {LINKS.map((n) => (
            <li key={n.key}>
              <a href={n.href}>{t(n.key)}</a>
            </li>
          ))}
          {SOCIAL.map((s) => (
            <li key={s.label}>
              <a href={s.href} target="_blank" rel="noreferrer">{s.label}</a>
            </li>
          ))}
        </ul>
      </details>
      <ul className="nav-social">
        {SOCIAL.map((s) => (
          <li key={s.label}>
            <a href={s.href} target="_blank" rel="noreferrer">{s.label}</a>
          </li>
        ))}
      </ul>
      <a href="/app" className="btn-nav">{t('nav.launch')}</a>
      <LanguageSwitch />
    </nav>
  );
}
