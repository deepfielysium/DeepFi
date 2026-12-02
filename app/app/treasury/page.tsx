import type { Metadata } from 'next';
import IsoArt from '@/components/IsoArt';
import { TAX, fetchReceipts, fetchLatestEpoch } from '@/lib/site';
import { fetchNetwork, fmt, short, ELYSIUM } from '@/lib/chain';
import AutoRefresh from '@/components/AutoRefresh';

export const metadata: Metadata = { title: 'DeepFi App | Treasury' };
export const dynamic = 'force-dynamic';

const PHASES = [
  { title: 'Contract audited', body: 'Mining contract hardened and tested — 14 invariants proven on Elysium tooling.', state: 'Done' },
  { title: 'Mining live', body: 'Deploys with the DeepFi token launch. Hourly wNVDAx epochs, Foreman keeper on mainnet.', state: 'Next' },
  { title: 'First GPUs', body: 'Treasury buys GPU rigs once tax revenue lands, and publishes the invoices.', state: 'Later' },
  { title: 'Open operators', body: 'External rig operators earn a share of compute revenue. Admin keys renounced.', state: 'Later' },
  { title: 'Inference API', body: 'Rigs serve paid inference. Revenue flows back to miners.', state: 'Later' },
];

export default async function TreasuryPage() {
  const [net, latest, receipts] = await Promise.all([fetchNetwork(), fetchLatestEpoch(), fetchReceipts(8)]);
  const POOLS = [
    { label: 'wNVDAx reward pool', value: net ? `${fmt(net.pendingReward, 4)} wNVDAx` : '—', note: 'Accumulating this epoch' },
    { label: 'HYPE reward pool', value: net ? `${fmt(net.pendingNative, 4)} HYPE` : '—', note: 'Accumulating this epoch' },
    { label: 'DeepFi reward pool', value: net ? `${fmt(net.pendingDeepfi, 4)} DeepFi` : '—', note: 'Penalties recycle here' },
    { label: 'DeepFi locked', value: net ? `${fmt(net.totalStaked / 1e6, 2)}M DeepFi` : '—', note: net ? `${fmt(net.miners)} active miners` : 'contract pending' },
  ];

  return (
    <main className="wrap app-main">
      <AutoRefresh />
      <div className="app-title">
        <div>
          <h1>Treasury</h1>
          <p>Every tax split, burn and payout, each with its receipt.</p>
        </div>
        <p className="epoch-pill">
          <span className="dot" /> {latest ? `Last epoch · ${new Date(latest.endTime).toUTCString().slice(5, 25)}` : 'No epoch settled yet'}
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
                  <tr><th scope="col">Epoch</th><th scope="col">Time</th><th scope="col">Pool</th><th scope="col">Power</th><th scope="col">Tx</th></tr>
                </thead>
                <tbody>
                  {receipts.map((r) => (
                    <tr key={r.id}>
                      <td>#{fmt(r.id)}</td>
                      <td>{new Date(r.endTime).toUTCString().slice(17, 25)}</td>
                      <td>{fmt(r.reward, 4)} wNVDAx</td>
                      <td>{fmt(r.power)}</td>
                      <td className="mono">{r.tx ? <a href={`${ELYSIUM.blockExplorers.default.url}/tx/${r.tx}`}>{short(r.tx)}</a> : '—'}</td>
                    </tr>
                  ))}
                  {receipts.length === 0 && (
                    <tr><td colSpan={5} className="muted">No settled epochs yet.</td></tr>
                  )}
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
