'use client';

import quantum from '@/config/quantum-poc.json' with { type: 'json' };
import chains from '@/config/chains.json' with { type: 'json' };
import { useI18n } from '@/lib/i18n';

const explorer = chains.chains[chains.active as keyof typeof chains.chains].explorer;
const p = quantum.proof;
const cut = (hex: string) => `${hex.slice(0, 10)}…${hex.slice(-4)}`;

function Upgrade() {
  const { t } = useI18n();
  return (
    <div className="receipt-upgrade">
      <p className="eyebrow">{t('qp.up')}</p>
      <p>{t('qp.upb')}</p>
      <ul>
        {quantum.hardened.releases.map((r) => (
          <li key={r.releaseTx}>
            <b>{r.amount}</b>
            <a className="mono" href={`${explorer}/tx/${r.releaseTx}`}>{cut(r.releaseTx)}</a>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function QuantumProof({ variant = 'landing' }: { variant?: 'landing' | 'app' }) {
  const { t } = useI18n();
  const rows = [
    [t('qp.moved'), p.amount],
    [t('qp.bytes'), `${p.calldataBytes.toLocaleString('en-US')} bytes`],
    [t('qp.gas'), p.gasUsed.toLocaleString('en-US')],
    [t('qp.pre'), p.preimages],
  ] as const;
  const links = (
    <p className="muted">
      <a className="mono" href={`${explorer}/address/${p.vault}`}>{t('qp.vault')} {cut(p.vault)}</a>
      {' · '}
      <a className="mono" href={`${explorer}/tx/${p.releaseTx}`}>{t('qp.release')} {cut(p.releaseTx)}</a>
    </p>
  );
  const note = <p className="muted">{t('qp.note')}</p>;

  if (variant === 'app') {
    return (
      <section className="panel" aria-labelledby="quantum-app-title">
        <div className="panel-head">
          <div>
            <h2 id="quantum-app-title">{t('qp.h')}</h2>
            <p>{t('qp.lead')}</p>
          </div>
        </div>
        <dl className="stat-grid two">
          {rows.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        {links}
        {note}
        <Upgrade />
        <a href="/docs#quantum" className="link-arrow">{t('qp.scope')}</a>
      </section>
    );
  }

  return (
    <div className="receipt">
      <p className="eyebrow">{t('qp.eye')}</p>
      <p className="receipt-id">256</p>
      <p>{t('qp.lead')}</p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
        <div><dt>{t('qp.vault')}</dt><dd><a className="mono" href={`${explorer}/address/${p.vault}`}>{cut(p.vault)}</a></dd></div>
        <div><dt>{t('qp.release')}</dt><dd><a className="mono" href={`${explorer}/tx/${p.releaseTx}`}>{cut(p.releaseTx)}</a></dd></div>
      </dl>
      {note}
      <Upgrade />
      <a href="/docs#quantum" className="link-arrow">{t('qp.scope')}</a>
    </div>
  );
}
