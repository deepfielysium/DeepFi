import type { Metadata } from 'next';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { TAX } from '@/lib/site';
import chains from '@/config/chains.json' with { type: 'json' };

export const metadata: Metadata = {
  title: 'DeepFi Docs | Mining, rewards and the Foreman on Elysium',
  description:
    'The DeepFi manifesto and manual: hourly wNVDAx epochs on Elysium, the 21-day power ramp, the Foreman keeper, the 3% trade tax, and the ecosystem it plugs into.',
};

export const dynamic = 'force-dynamic'; // contract addresses go live at deploy

const active = chains.chains[chains.active as keyof typeof chains.chains];
const explorer = active.explorer;
const contracts = active.contracts as Record<string, string>;

const STEPS: { t: string; d: string }[] = [
  { t: 'Lock', d: 'Lock $DeepFi. 1,000 minimum, 20M cap per wallet. Your lock becomes mining power.' },
  { t: 'Ramp', d: 'Power climbs from 5% to 100% over 21 days. Patience is the edge; farmers can’t ape a payout.' },
  { t: 'Settle', d: 'Every hour the Foreman settles an epoch and snapshots the pools. 0.1% keeper fee, on-chain.' },
  { t: 'Claim', d: 'Claim wNVDAx whenever you want. Pending epochs bundle into a single transaction to save gas.' },
  { t: 'Unlock', d: 'From day 22 the lock releases 10% per full day. Emergency exit returns 90% instantly.' },
];

const RULES: [string, string][] = [
  ['Minimum lock', '1,000 DeepFi per wallet'],
  ['Wallet cap', '20M DeepFi, 2% of the 1B supply'],
  ['Power ramp', '5% at lock → 100% at day 21 (+4.5% per day)'],
  ['Epoch length', '1 hour. advanceEpoch() settles it, permissionless'],
  ['Keeper fee', '0.1% of each pool snapshot, paid to the settler'],
  ['Top-up', 'Adds to the lock and restarts the whole ramp'],
  ['Withdraw', 'Day 22 onward: 10% of the original lock per full day'],
  ['Emergency exit', '90% back at once; 10% recycles into the DeepFi pool'],
];

const POOLS: [string, string][] = [
  ['wNVDAx', 'The main reward asset. The keeper claims Montra creator fees and deposits them here via depositReward.'],
  ['HYPE', 'Native revenue. Any plain HYPE transfer to the contract feeds this pool.'],
  ['DeepFi', 'Emergency-exit penalties recycle here and get paid back to miners. Never burned.'],
];

const FUNCS: [string, string][] = [
  ['lock(uint256)', 'Stake DeepFi and start mining'],
  ['advanceEpoch()', 'Settle the hourly epoch. Anyone may call it'],
  ['claim(uint256) / claimBatch(uint256[])', 'Collect your share of settled epochs'],
  ['withdraw()', 'Pull the unlocked portion of a lock'],
  ['emergencyExit()', 'Leave early: 90% back, rewards forfeited'],
  ['depositReward(uint256)', 'Fund the wNVDAx reward pool'],
  ['depositRevenue(uint256)', 'Fund the HYPE (payable) and DeepFi pools'],
  ['setRewardToken(address)', 'Wire wNVDAx. Owner-only, once, before keys are renounced'],
];

const ECO: { name: string; role: string }[] = [
  { name: 'Elysium', role: 'The chain. An Arbitrum Orbit L2 settling to HyperEVM. ChainId 99901, native gas HYPE.' },
  { name: 'wNVDAx', role: 'The pair and the reward. DeepFi trades against it; miners are paid in it.' },
  { name: 'Montra', role: 'The launchpad. Token launch, Uniswap v4 pool, and the 3% creator fee route.' },
  { name: 'Hyperliquid', role: 'The settlement layer. Elysium reads HyperCore market data and settles to HyperEVM.' },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Does the Foreman hold my funds?',
    a: 'No. The contract is non-custodial: your wallet signs every lock, claim and withdraw. The keeper only settles epochs and forwards treasury revenue. It can never touch a user’s lock.',
  },
  {
    q: 'Can rewards change?',
    a: 'Reward amounts depend on real trading volume and treasury revenue. Nothing is a fixed APY promise. The pools only pay what actually arrived.',
  },
  {
    q: 'What happens if nobody settles an epoch?',
    a: 'advanceEpoch is permissionless. Anyone can call it and earn the keeper fee. The DeepFi keeper runs it on schedule as a guarantee, not a gate.',
  },
  {
    q: 'Where do creator fees actually go?',
    a: 'Montra pays them in the pool’s quote asset (wNVDAx). The keeper claims them and splits to the published targets below. Every transfer is a receipt on the treasury page.',
  },
];

export default function DocsPage() {
  return (
    <>
      <header className="docs-head">
        <SiteNav />
        <div className="wrap docs-hero">
          <p className="eyebrow">Documentation</p>
          <h1>The internet has money.<br /><span>It still needs compute.</span></h1>
          <p className="docs-lede">
            DeepFi is a mining protocol on Elysium. Lock $DeepFi, earn wNVDAx every
            hour, and fund the GPU rigs that agents pay to use.
          </p>
        </div>
      </header>

      <main id="main" className="wrap docs-main">
        <div className="docs-grid">
          <aside className="docs-toc" aria-label="Contents">
            <b>Contents</b>
            <a href="#manifesto">Manifesto</a>
            <a href="#what">What is DeepFi</a>
            <a href="#how">How it works</a>
            <a href="#rules">Mining rules</a>
            <a href="#pools">Reward pools</a>
            <a href="#foreman-doc">The Foreman</a>
            <a href="#tax">Trade tax</a>
            <a href="#ecosystem">Ecosystem</a>
            <a href="#contract">Contract</a>
            <a href="#faq">FAQ</a>
            <a href="#verify">Verify</a>
          </aside>

          <div className="docs-body">
            <section id="manifesto" className="docs-section docs-manifesto">
              <h2>Manifesto</h2>
              <blockquote>
                <p>
                  mining is not a click race. it is a shift. whoever stays longest
                  owns the yield.
                </p>
                <p>
                  power is not bought. it is earned: five percent on day one, full
                  power by day twenty-one. epochs settle every hour, and every
                  settlement is a public receipt. how much power, who got paid,
                  where the tax went. all on-chain.
                </p>
                <p>
                  trading volume becomes compute. the tax builds rigs, the rigs do
                  paid work, and the work feeds the pools again. when emissions end,
                  real revenue keeps the shift running.
                </p>
                <p>
                  we cannot expect markets to build this for us. DeepFi builds.
                </p>
              </blockquote>
            </section>

            <section id="what" className="docs-section panel">
              <h2>What is DeepFi</h2>
              <p>
                DeepFi is a time-locked mining protocol on Elysium. Holders lock $DeepFi
                to gain mining power, and every hour a settled epoch pays their share of
                the wNVDAx, HYPE and DeepFi pools.
              </p>
              <p>
                The vision is to turn trading volume into compute. The 3% trade tax on
                Montra accumulates in the treasury and buys GPU rigs over time. The rigs
                serve paid inference to AI agents, and that revenue returns to the pools.
                Yield that starts as emissions graduates into real work.
              </p>
              <p>
                Everything that matters is on-chain and readable: locks, epochs, pools,
                claims, treasury inflows. Where the site cannot prove a number it shows
                “—” instead of inventing one.
              </p>
            </section>

            <section id="how" className="docs-section panel">
              <h2>How it works</h2>
              <ol className="docs-steps">
                {STEPS.map((s, i) => (
                  <li key={s.t}>
                    <span className="docs-step-n">0{i + 1}</span>
                    <div><b>{s.t}</b><p>{s.d}</p></div>
                  </li>
                ))}
              </ol>
            </section>

            <section id="rules" className="docs-section panel">
              <h2>Mining rules</h2>
              <table className="receipts docs-table">
                <tbody>
                  {RULES.map(([k, v]) => (
                    <tr key={k}><td><b>{k}</b></td><td>{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="pools" className="docs-section panel">
              <h2>Reward pools</h2>
              <p>Each settled epoch splits three pools by mining power:</p>
              <table className="receipts docs-table">
                <tbody>
                  {POOLS.map(([k, v]) => (
                    <tr key={k}><td><b>{k}</b></td><td>{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="foreman-doc" className="docs-section panel">
              <h2>The Foreman</h2>
              <p>
                The Foreman is the protocol’s keeper: an automated agent that settles each
                hourly epoch, claims the pool’s creator fees on Montra, and forwards revenue
                into the reward pools. Claim, deposit, repeat. It never signs on behalf of
                users and never holds their funds.
              </p>
              <p>
                <code>advanceEpoch()</code> is permissionless, so settlement can’t be gated
                by the keeper failing; it’s a guarantee, not a gatekeeper.
              </p>
            </section>

            <section id="tax" className="docs-section panel">
              <h2>Where the 3% trade tax goes</h2>
              <p>
                DeepFi trades on Montra at the 3% tier, paired with wNVDAx. The creator side
                of each trade fee is claimed automatically and split to these published
                targets. Every move lands on the treasury page with its transaction hash.
              </p>
              <ul className="tax-list wide docs-tax">
                {TAX.map((t) => (
                  <li key={t.label}><span>{t.label}</span><b>{t.pct}%</b></li>
                ))}
              </ul>
            </section>

            <section id="ecosystem" className="docs-section panel">
              <h2>Ecosystem</h2>
              <div className="docs-eco">
                {ECO.map((e) => (
                  <article key={e.name}>
                    <b>{e.name}</b>
                    <p>{e.role}</p>
                  </article>
                ))}
              </div>
            </section>

            <section id="contract" className="docs-section panel">
              <h2>Contract</h2>
              <dl className="docs-kv">
                <div><dt>Chain</dt><dd>Elysium · chainId {active.chainId} · native HYPE</dd></div>
                <div><dt>Mining contract</dt><dd className="mono">{contracts.MINING_CONTRACT ?? 'pending deployment'}</dd></div>
                <div><dt>DeepFi token</dt><dd className="mono">{contracts.DEEPFI_TOKEN ?? 'launching on Montra'}</dd></div>
                <div><dt>Reward token</dt><dd className="mono">{contracts.REWARD_TOKEN ?? 'wNVDAx, wired at deploy'}</dd></div>
              </dl>
              <table className="receipts docs-table">
                <tbody>
                  {FUNCS.map(([k, v]) => (
                    <tr key={k}><td className="mono"><b>{k}</b></td><td>{v}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="faq" className="docs-section panel">
              <h2>FAQ</h2>
              <div className="docs-faq">
                {FAQ.map((f) => (
                  <details key={f.q}>
                    <summary>{f.q}</summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
            </section>

            <section id="verify" className="docs-section panel">
              <h2>Verify it yourself</h2>
              <ul className="docs-links">
                <li><a href={explorer}>Elysium explorer</a>. Every call and receipt</li>
                <li><a href="/app/treasury">Treasury</a>. Pools, creator earn, epoch receipts</li>
                <li><a href="https://github.com/tobiazlincoln/DeepFi_Elysium">Source</a>. Contracts, tests, keeper</li>
                <li><a href="https://montramarkets.xyz/docs">Montra docs</a>. The launchpad underneath</li>
              </ul>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
