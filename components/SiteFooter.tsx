'use client';

import Logo from './Logo';
import { REPO, X_URL } from '@/lib/nav';
import { useI18n, type Key } from '@/lib/i18n';

type Link = { key?: Key; text?: string; href?: string };

const COLS: { head: Key; links: Link[] }[] = [
  {
    head: 'foot.protocol',
    links: [
      { key: 'nav.mining', href: '/app' },
      { key: 'foot.foreman', href: '/#foreman' },
      { key: 'foot.tokenomics', href: '/app/treasury' },
      { key: 'foot.roadmap', href: '/app/treasury' },
    ],
  },
  {
    head: 'foot.dev',
    links: [
      { key: 'foot.source', href: REPO },
      { key: 'foot.contracts', href: `${REPO}/tree/main/contracts` },
      { key: 'foot.montraDocs', href: 'https://montramarkets.xyz/docs' },
      { key: 'foot.explorer', href: 'https://elysium.kinetiq.xyz' },
    ],
  },
  {
    head: 'foot.trans',
    links: [
      { key: 'nav.treasury', href: '/app/treasury' },
      { key: 'foot.burns', href: '/app/treasury#burn' },
      { key: 'foot.receipts', href: '/app/treasury' },
      { key: 'foot.tests', href: `${REPO}/tree/main/test` },
    ],
  },
  {
    head: 'foot.eco',
    links: [
      { text: 'Montra', href: 'https://montramarkets.xyz' },
      { text: 'Elysium', href: 'https://elysium.kinetiq.xyz' },
    ],
  },
  {
    head: 'foot.comm',
    links: [
      { text: 'X', href: X_URL },
      { key: 'foot.telegram' },
      { text: 'GitHub', href: REPO },
      { key: 'foot.blog' },
    ],
  },
];

export default function SiteFooter() {
  const { t } = useI18n();
  return (
    <footer className="footer">
      <div className="wrap footer-grid">
        <div>
          <Logo tone="mint" />
          <p className="footer-note">© 2026 DeepFi.</p>
        </div>
        {COLS.map((col) => (
          <nav key={col.head} aria-label={t(col.head)}>
            <h3>{t(col.head)}</h3>
            <ul>
              {col.links.map((l) => {
                const label = l.text ?? t(l.key!);
                return (
                  <li key={`${col.head}-${label}`}>
                    {l.href ? <a href={l.href}>{label}</a> : <span>{label}</span>}
                  </li>
                );
              })}
            </ul>
          </nav>
        ))}
      </div>
      <div className="wrap footer-base">
        <p>{t('foot.line')}</p>
        <p>{t('foot.ecoLine')}</p>
      </div>
    </footer>
  );
}
