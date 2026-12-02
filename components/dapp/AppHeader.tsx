'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Logo from '@/components/Logo';
import { useMiner } from './MinerProvider';
import { CHAIN, fmt, short } from '@/lib/chain';

const LINKS = [
  { href: '/app', label: 'Mine' },
  { href: '/app/treasury', label: 'Treasury' },
];

export default function AppHeader() {
  const path = usePathname();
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
                  {l.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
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
              <p className="eyebrow">Connected</p>
              <p className="mono wallet-addr">{address}</p>
              <button type="button" className="btn-line" onClick={disconnect}>
                Disconnect
              </button>
            </div>
          </details>
        ) : (
          <button type="button" className="btn-solid" onClick={connect} disabled={!!busy}>
            {busy === 'Connecting wallet' ? 'Connecting…' : 'Connect wallet'}
          </button>
        )}
      </div>
    </header>
  );
}
