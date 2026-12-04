'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logo from '@/components/Logo';
import { useMiner } from './MinerProvider';
import { CHAIN, fmt, short } from '@/lib/chain';
import LanguageSwitch from '@/components/LanguageSwitch';
import { useI18n } from '@/lib/i18n';

const LINKS = [
  { href: '/app', key: 'nav.mine' as const },
  { href: '/app/treasury', key: 'nav.treasury' as const },
  { href: '/app/marketplace', key: 'nav.market' as const },
];

export default function AppHeader() {
  const path = usePathname();
  const { t } = useI18n();
  const { address, pos, busy, connect, disconnect } = useMiner();

  return (
    <header className="app-head">
      <div className="wrap app-head-row">
        <Logo />
        <nav aria-label="App">
          <ul className="app-links">
            {LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href} aria-current={path === l.href ? 'page' : undefined}>
                  {t(l.key)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <LanguageSwitch />
        <span className="chain-chip">
          <span className="dot" /> {CHAIN.name}
        </span>
        {address && pos ? (
          <details className="wallet">
            <summary>
              <span className="mono">{short(address)}</span>
              <span className="wallet-bal">{fmt(pos.wallet)} DeepFi</span>
            </summary>
            <div className="wallet-menu">
              <p className="eyebrow">{t('app.connected')}</p>
              <p className="mono wallet-addr">{address}</p>
              <button type="button" className="btn-line" onClick={disconnect}>
                {t('app.disconnect')}
              </button>
            </div>
          </details>
        ) : (
          <button type="button" className="btn-solid" onClick={connect} disabled={!!busy}>
            {busy === 'Connecting wallet' ? t('app.connecting') : t('app.connect')}
          </button>
        )}
      </div>
    </header>
  );
}
