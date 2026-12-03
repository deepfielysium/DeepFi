import quantum from '@/config/quantum-poc.json' with { type: 'json' };
import chains from '@/config/chains.json' with { type: 'json' };

const explorer = chains.chains[chains.active as keyof typeof chains.chains].explorer;
const p = quantum.proof;
const cut = (hex: string) => `${hex.slice(0, 10)}…${hex.slice(-4)}`;

const rows = [
  ['Moved', p.amount],
  ['Calldata', `${p.calldataBytes.toLocaleString('en-US')} bytes`],
  ['Gas', p.gasUsed.toLocaleString('en-US')],
  ['Preimages', p.preimages],
] as const;

export default function QuantumProof({ variant = 'landing' }: { variant?: 'landing' | 'app' }) {
  const links = (
    <p className="muted">
      <a className="mono" href={`${explorer}/address/${p.vault}`}>Vault {cut(p.vault)}</a>
      {' · '}
      <a className="mono" href={`${explorer}/tx/${p.releaseTx}`}>Release {cut(p.releaseTx)}</a>
    </p>
  );
  const note = <p className="muted">This spend rotated the commitment. This vault does not reject an empty or repeated next commitment. The hardened vault does.</p>;

  if (variant === 'app') {
    return (
      <section className="panel" aria-labelledby="quantum-app-title">
        <div className="panel-head">
          <div>
            <h2 id="quantum-app-title">Lamport vault</h2>
            <p>One release, authorized by 256 keccak preimages. One key signs once.</p>
          </div>
        </div>
        <dl className="stat-grid two">
          {rows.map(([k, v]) => (
            <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
          ))}
        </dl>
        {links}
        {note}
        <a href="/docs#quantum" className="link-arrow">The measured scope</a>
      </section>
    );
  }

  return (
    <div className="receipt">
      <p className="eyebrow">Custody proof</p>
      <p className="receipt-id">256</p>
      <p>One release, authorized by keccak preimages. One key signs once.</p>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
        <div><dt>Vault</dt><dd><a className="mono" href={`${explorer}/address/${p.vault}`}>{cut(p.vault)}</a></dd></div>
        <div><dt>Release</dt><dd><a className="mono" href={`${explorer}/tx/${p.releaseTx}`}>{cut(p.releaseTx)}</a></dd></div>
      </dl>
      {note}
      <a href="/docs#quantum" className="link-arrow">The measured scope</a>
    </div>
  );
}
