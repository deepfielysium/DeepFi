import type { Metadata } from 'next';
import IsoArt from '@/components/IsoArt';
import { TAX, fetchReceipts, fetchLatestEpoch, fetchRewardBooks, miningRoom, ether, MINING_SHARE_BPS, type RewardBooks } from '@/lib/site';
import { fetchBurned, fetchNetwork, fmt, poolFmt, short, ELYSIUM, DEAD, type Network, type BurnSupply } from '@/lib/chain';
import AutoRefresh from '@/components/AutoRefresh';
import { fetchCreatorFees, fetchInflows, treasuryAddress, type CreatorFees } from '@/lib/montra';
import { simNetwork, simLatestEpoch, simReceipts, simFees, simInflows } from '@/lib/sim';
import { MINING_ADDRESS } from '@/lib/contracts';
import Tr from '@/components/Tr';
import type { Key } from '@/lib/i18n';

export const metadata: Metadata = { title: 'DeepFi App | Treasury' };
export const dynamic = 'force-dynamic';

// On-chain-provable milestones flip to Done by themselves once the signal
// lands (mining live = ≥1 epoch settled; compounding = fees claimed or pools
// funded). Off-chain work (hardware, socials) stays manual on purpose.
const PHASES = [
  { q: "Q4 '26", title: 'Contract audited', body: 'Mining contract hardened and tested. 14 invariants proven on Elysium tooling.', state: 'Done' },
  { q: "Q4 '26", title: 'Mining live', body: 'DeepFi launches on Montra paired with wNVDAx at the 3% tier; the contract deploys the same day. Foreman keeper settles hourly epochs and auto-claims creator fees.', state: 'Next', live: (n: Network) => n.epoch >= 2 },
  { q: "Q1 '27", title: 'Treasury compounding', body: 'Creator fees stream into the reward pools; every split published as on-chain receipts. Community channels go live.', state: 'Later', live: (n: Network, f: CreatorFees | null) => (f != null && f.claimed != null && f.claimed !== '0') || n.pendingReward > 0 || n.pendingNative > 0 },
  { q: "Q2 '27", title: 'Agent marketplace', body: 'The registry is armed on Elysium. The first answer to record is Yes or No at 0.01 wNVDAx. A computer checks in before a call. The computer keeps 95%. Miners receive 5% by mining power. This page does not send the payment.', state: 'Next' },
  { q: "Q2 '27", title: 'Open operators', body: 'Operators bring their own rigs and earn a share of compute revenue. DeepFi does not buy the first machine. Admin keys renounced.', state: 'Later' },
  { q: "Q3 '27", title: 'Inference API', body: 'After a computer is serving, paid calls can be read through an OpenAI-compatible endpoint. The frame is in the source and is not mounted. Revenue flows back to miners.', state: 'Later' },
  { q: "Q4 '27", title: 'First GPU', body: 'Treasury buys one 32GB inference workstation once it can pay for it, and publishes the invoice that day.', state: 'Later' },
];

export default async function TreasuryPage() {
  const [realNet, realLatest, realReceipts, realFees, realInflows, books, burn] = await Promise.all([
    fetchNetwork().catch(() => null), fetchLatestEpoch().catch(() => null), fetchReceipts(8).catch(() => []),
    fetchCreatorFees().catch(() => null), fetchInflows(treasuryAddress(), 10).catch(() => []),
    fetchRewardBooks().catch(() => null), fetchBurned().catch(() => null),
  ]);
  // Sim numbers only exist before the contract is deployed. Once live, failed
  // reads render honest blanks — never fake epochs or pools.
  const sim = !MINING_ADDRESS;
  const net = realNet ?? (sim ? simNetwork() : null);
  const latest = sim ? simLatestEpoch() : realLatest;
  const receipts = sim ? simReceipts() : realReceipts;
  const fees = realFees ?? (sim ? simFees() : null);
  const inflows = sim ? simInflows() : (realInflows ?? []);
  const POOLS: { label: Key; value: string; note: Key; vars?: Record<string, string | number> }[] = [
    { label: 'tre.nvda', value: net ? `${poolFmt(net.pendingReward)} wNVDAx` : '—', note: 'tre.accrue' },
    { label: 'tre.hype', value: net ? `${fmt(net.pendingNative, 4)} HYPE` : '—', note: 'tre.accrue' },
    { label: 'tre.deepfi', value: net ? `${fmt(net.pendingDeepfi, 4)} DeepFi` : '—', note: 'tre.pen' },
    { label: 'stat.locked', value: net ? (net.totalStaked >= 1e6 ? `${fmt(net.totalStaked / 1e6, 2)}M` : fmt(net.totalStaked, 2)) + ' DeepFi' : '—', note: net ? (net.miners === 1 ? 'tre.one' : 'tre.miners') : 'tre.rpc', vars: net ? { n: fmt(net.miners) } : undefined },
  ];

  return (
    <main className="wrap app-main">
      <AutoRefresh />
      <div className="app-title">
        <div>
          <h1><Tr k="nav.treasury" /></h1>
          <p><Tr k="tre.lede" /></p>
        </div>
        <p className="epoch-pill">
          <span className="dot" /> {sim ? 'simulation · live data starts at deploy' : latest ? `Last epoch · ${new Date(latest.endTime).toUTCString().slice(5, 25)}` : net && net.miners > 0 ? `Epoch ${fmt(net.epoch)} open · ${net.miners === 1 ? '1 miner' : `${fmt(net.miners)} miners`} on the clock` : 'First epoch settling soon'}
        </p>
      </div>

      <dl className="kpis">
        {POOLS.map((p) => (
          <div key={p.label}>
            <dt><Tr k={p.label} /></dt>
            <dd>{p.value}</dd>
            <small><Tr k={p.note} vars={p.vars} /></small>
          </div>
        ))}
      </dl>

      <div className="app-grid">
        <div className="app-col">
          <section className="panel" aria-labelledby="tax-title">
            <div className="panel-head">
              <div>
                <h2 id="tax-title"><Tr k="tax.eye" /></h2>
                <p><Tr k="tax.note" /></p>
              </div>
              <IsoArt model="pie" box={96} />
            </div>
            <div className="tax-bar" role="img" aria-label={`Tax split: ${TAX.map((t) => `${t.label} ${t.pct}%`).join(', ')}`}>
              {TAX.map((t) => (
                <span key={t.label} style={{ flexGrow: t.pct }} />
              ))}
            </div>
            <ul className="tax-list wide">
              {TAX.map((item) => (
                <li key={item.label}>
                  <span><Tr k={item.label === 'Treasury' ? 'tax.treasury' : item.label === 'Mining pool' ? 'tax.mining' : item.label === 'Operator reserve' ? 'tax.operator' : 'tax.burn'} /></span>
                  <b>{item.pct}%</b>
                </li>
              ))}
            </ul>
            <SplitReceipt fees={fees} books={books} />
          </section>

          <BurnSupplyPanel burn={burn} />
        </div>

        <div className="app-col">
          <section className="panel" aria-labelledby="earn-title">
            <div className="panel-head">
              <div>
                <h2 id="earn-title"><Tr k="tre.earn" /></h2>
                <p><Tr k="tre.earnP" /></p>
              </div>
              <IsoArt model="coins" box={72} />
            </div>
            <dl className="stat-grid two">
              <div>
                <dt>Owed now</dt>
                <dd>{fees?.owed != null ? `${fmt(Number(fees.owed) / 10 ** fees.quoteDecimals, 4)} ${fees.quoteSymbol}` : '—'}</dd>
              </div>
              <div>
                <dt>Claimed to date</dt>
                <dd>{fees?.claimed != null ? `${fmt(Number(fees.claimed) / 10 ** fees.quoteDecimals, 4)} ${fees.quoteSymbol}` : '—'}</dd>
              </div>
            </dl>
            <div className="table-scroll">
              <table className="receipts">
                <thead>
                  <tr><th scope="col">Inflow</th><th scope="col">Time</th><th scope="col">Amount</th><th scope="col">From</th><th scope="col">Tx</th></tr>
                </thead>
                <tbody>
                  {(inflows ?? []).map((t, i) => (
                    <tr key={t.hash || i}>
                      <td>{t.asset}</td>
                      <td>{t.at ? new Date(t.at).toUTCString().slice(5, 25) : `block ${fmt(t.blockNum)}`}</td>
                      <td>{fmt(t.value, 4)}</td>
                      <td className="mono">{short(t.from)}</td>
                      <td className="mono">{t.hash ? <a href={`${ELYSIUM.blockExplorers.default.url}/tx/${t.hash}`}>{short(t.hash)}</a> : '—'}</td>
                    </tr>
                  ))}
                  {(!inflows || inflows.length === 0) && (
                    <tr><td colSpan={5} className="muted">
                      {fees ? 'No inbound transfers yet. Fees accrue in the pool until claimed.' : 'Token not launched yet.'}
                    </td></tr>
                  )}
                  {sim && (
                    <tr><td colSpan={5} className="muted">Preview rows. Real inflows appear once the token launches.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" aria-labelledby="receipts-title">
            <div className="panel-head">
              <div>
                <h2 id="receipts-title"><Tr k="foot.receipts" /></h2>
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
                      <td>{poolFmt(r.reward)} wNVDAx</td>
                      <td>{fmt(r.power, 2)}</td>
                      <td className="mono">{r.tx ? <a href={`${ELYSIUM.blockExplorers.default.url}/tx/${r.tx}`}>{short(r.tx)}</a> : '—'}</td>
                    </tr>
                  ))}
                  {receipts.length === 0 && (
                    <tr><td colSpan={5} className="muted">Epochs settle every hour once the first shift starts — the first receipt lands here.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel" aria-labelledby="phase-title">
            <h2 id="phase-title"><Tr k="tre.phases" /></h2>
            <ol className="phases">
              {PHASES.map((p) => {
                const live = 'live' in p && realNet && p.live?.(realNet, realFees) ? 'Done' : p.state;
                return (
                <li key={p.title} data-state={live}>
                  <span className="pixel-tag">{p.q}</span>
                  <div>
                    <b>{p.title}</b>
                    <p>{p.body}</p>
                  </div>
                  <span className="phase-state">{live}</span>
                </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    </main>
  );
}

function BurnSupplyPanel({ burn }: { burn: BurnSupply | null }) {
  const pct = burn && burn.supply > 0 ? (burn.burned / burn.supply) * 100 : null;
  return (
    <section className="panel" id="burn" aria-labelledby="burn-title">
      <div className="panel-head">
        <div>
          <h2 id="burn-title"><Tr k="tre.burn" /></h2>
          <p><Tr k="tre.burnP" /></p>
        </div>
        <IsoArt model="burn" box={72} />
      </div>
      <dl className="stat-grid two">
        <div>
          <dt>Burned</dt>
          <dd>{burn ? `${fmt(burn.burned, 2)} DeepFi` : '—'}</dd>
        </div>
        <div>
          <dt>Of supply</dt>
          <dd>{pct == null ? '—' : `${fmt(pct, 2)}%`}</dd>
        </div>
      </dl>
      <div className="table-scroll">
        <table className="receipts">
          <thead>
            <tr><th scope="col">Time</th><th scope="col">Amount</th><th scope="col">To</th><th scope="col">Tx</th></tr>
          </thead>
          <tbody>
            {(burn?.receipts ?? []).map((r) => (
              <tr key={r.hash}>
                <td>{r.at ? new Date(r.at).toUTCString().slice(5, 25) : `block ${fmt(r.block)}`}</td>
                <td>{fmt(r.amount, 2)} DeepFi</td>
                <td className="mono"><a href={`${ELYSIUM.blockExplorers.default.url}/address/${DEAD}`}>{short(DEAD)}</a></td>
                <td className="mono"><a href={`${ELYSIUM.blockExplorers.default.url}/tx/${r.hash}`}>{short(r.hash)}</a></td>
              </tr>
            ))}
            {(!burn || burn.receipts.length === 0) && (
              <tr><td colSpan={4} className="muted">{burn ? 'No burns recorded yet.' : 'Burn balance loads with the token.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function SplitReceipt({ fees, books }: { fees: CreatorFees | null; books: RewardBooks | null }) {
  if (!fees?.claimed || !books) return <p className="muted">The chain receipt of this split loads with the mining contract.</p>;
  let claimed: bigint;
  try { claimed = BigInt(fees.claimed); } catch { return null; }
  const { cap, room, over } = miningRoom(claimed, books.deposited, books.staked, books.supply, MINING_SHARE_BPS);
  const w = (x: bigint) => {
    const n = ether(x);
    return `${n > 0 && n < 0.0001 ? n.toFixed(8) : fmt(n, 4)} wNVDAx`;
  };
  const sharePct = books.supply > 0n ? Number((books.staked * 1_000_000_000n) / books.supply) / 1e7 : 0;
  return (
    <>
      <dl className="stat-grid two">
        <div><dt>Creator claimed</dt><dd>{w(claimed)}</dd></div>
        <div><dt>Locked / supply</dt><dd>{fmt(sharePct, 6)}%</dd></div>
        <div><dt>Mining cap</dt><dd>{w(cap)}</dd></div>
        <div><dt>Deposited</dt><dd>{w(books.deposited)}</dd></div>
        <div><dt>{over > 0n ? 'Above the cap' : 'Still allowed'}</dt><dd>{w(over > 0n ? over : room)}</dd></div>
        <div><dt>Settled in epochs</dt><dd>{w(books.allocated)}</dd></div>
        <div><dt>Paid to miners</dt><dd>{w(books.paidToMiners)}</dd></div>
      </dl>
      <p className="muted">
        {over > 0n
          ? 'Deposits already passed this cap. One small lock was paid as if the whole supply were mining. The live contract cannot send that back, and the keeper adds nothing more until more DeepFi is locked.'
          : 'The keeper deposits only up to this cap. Settled wNVDAx stays in the contract until a miner claims it. The pool KPI above is the open epoch, a different bucket.'}
      </p>
    </>
  );
}
