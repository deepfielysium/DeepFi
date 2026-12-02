import type { Metadata } from 'next';
import IsoArt from '@/components/IsoArt';
import { TAX } from '@/lib/site';

export const metadata: Metadata = { title: 'DeepFi App | Treasury' };

// shortcut: sample treasury figures, replace with reads of the pool wallets and EpochAdvanced logs before launch.
const POOLS = [
  { label: 'Treasury', value: '6.84 wNVDAx', note: 'GPU fund and operations' },
  { label: 'Operator reserve', value: '4.51 wNVDAx', note: 'Paid to rig operators from phase 3' },
  { label: 'Holder sharing', value: '3.37 wNVDAx', note: 'Distributed weekly' },
  { label: 'Supply burned', value: '41.2M DeepFi', note: '4.1% of supply' },
];

const RIGS = [
  { name: 'Rig 01 · RTX 3090', funded: 1, status: 'Bought · 18 Nov' },
  { name: 'Rig 02 · RTX 3090', funded: 0.62, status: '62% funded' },
];

const PHASES = [
  { title: 'Mining live', body: 'Hourly NVDA epochs, Foreman keeper on mainnet.', state: 'Done' },
  { title: 'First GPUs', body: 'Treasury buys two RTX 3090 rigs and publishes the invoices.', state: 'Now' },
  { title: 'Open operators', body: 'External rig operators earn 70% of compute revenue. Admin keys renounced.', state: 'Next' },
  { title: 'Inference API', body: 'Rigs serve paid inference. Revenue flows back to miners.', state: 'Later' },
];

const RECEIPTS = Array.from({ length: 8 }, (_, i) => ({
  epoch: 1602 - i,
  pool: (0.264 - ((i * 37) % 9) * 0.006).toFixed(3),
  miners: 1212 - ((i * 13) % 40),
  time: `${String(14 - i).padStart(2, '0')}:00`,
  tx: `0x${(0x9c41 - i * 0x1f3).toString(16)}…${(0xe7b2 + i * 0x2a1).toString(16).slice(-4)}`,
}));

export default function TreasuryPage() {
  return (
    <main className="wrap app-main">
      <div className="app-title">
        <div>
          <h1>Treasury</h1>
          <p>Every tax split, burn and payout, each with its receipt.</p>
        </div>
        <p className="epoch-pill">
          <span className="dot" /> Last report · 26 Nov 2026
        </p>
      </div>

      <dl className="kpis">
        {POOLS.map((p) => (
          <div key={p.label}>
            <dt>{p.label}</dt>
            <dd>{p.value}</dd>
            <small>{p.note}</small>
          </div>
        ))}
      </dl>

      <div className="app-grid">
        <div className="app-col">
          <section className="panel" aria-labelledby="tax-title">
            <div className="panel-head">
              <div>
                <h2 id="tax-title">Where the 3% trade tax goes</h2>
                <p>Split on every buy and sell of $DeepFi, paired with wNVDAx.</p>
              </div>
              <IsoArt model="pie" box={96} />
            </div>
            <div className="tax-bar" role="img" aria-label={`Tax split: ${TAX.map((t) => `${t.label} ${t.pct}%`).join(', ')}`}>
              {TAX.map((t) => (
                <span key={t.label} style={{ flexGrow: t.pct }} />
              ))}
            </div>
            <ul className="tax-list wide">
              {TAX.map((t) => (
                <li key={t.label}>
                  <span>{t.label}</span>
                  <b>{t.pct}%</b>
                </li>
              ))}
            </ul>
          </section>

          <section className="panel" aria-labelledby="gpu-title">
            <div className="panel-head">
              <div>
                <h2 id="gpu-title">GPU fund</h2>
                <p>Phase 2: the treasury buys real hardware.</p>
              </div>
              <IsoArt model="gpu" box={130} />
            </div>
            <ul className="rigs">
              {RIGS.map((r) => (
                <li key={r.name}>
                  <div className="row-between">
                    <b>{r.name}</b>
                    <span className="muted">{r.status}</span>
                  </div>
                  <div className="progress" role="progressbar" aria-label={r.name} aria-valuenow={Math.round(r.funded * 100)} aria-valuemin={0} aria-valuemax={100}>
                    <span style={{ width: `${r.funded * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="app-col">
          <section className="panel" aria-labelledby="receipts-title">
            <div className="panel-head">
              <div>
                <h2 id="receipts-title">Epoch receipts</h2>
                <p>Settled by the Foreman, today in UTC.</p>
              </div>
              <IsoArt model="report" box={72} />
            </div>
            <div className="table-scroll">
              <table className="receipts">
                <thead>
                  <tr><th scope="col">Epoch</th><th scope="col">Time</th><th scope="col">Pool</th><th scope="col">Miners</th><th scope="col">Tx</th></tr>
                </thead>
                <tbody>
                  {RECEIPTS.map((r) => (
                    <tr key={r.epoch}>
                      <td>#{r.epoch.toLocaleString('en-US')}</td>
                      <td>{r.time}</td>
                      <td>{r.pool} NVDA</td>
                      <td>{r.miners.toLocaleString('en-US')}</td>
                      <td className="mono">{r.tx}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" aria-labelledby="phase-title">
            <h2 id="phase-title">Roadmap, as receipts</h2>
            <ol className="phases">
              {PHASES.map((p, i) => (
                <li key={p.title} data-state={p.state}>
                  <span className="pixel-tag">0{i + 1}</span>
                  <div>
                    <b>{p.title}</b>
                    <p>{p.body}</p>
                  </div>
                  <span className="phase-state">{p.state}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </main>
  );
}
