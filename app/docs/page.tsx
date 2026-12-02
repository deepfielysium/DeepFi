import type { Metadata } from 'next';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { TAX } from '@/lib/site';
import { ELYSIUM } from '@/lib/chain';
import chains from '@/config/chains.json' with { type: 'json' };

export const metadata: Metadata = {
  title: 'DeepFi Docs | Mining, rewards and the Foreman on Elysium',
  description:
    'How DeepFi works: hourly wNVDAx epochs on Elysium, the 21-day power ramp, the Foreman keeper, and where the 3% trade tax goes.',
};

export const dynamic = 'force-dynamic'; // contract addresses go live at deploy

const active = chains.chains[chains.active as keyof typeof chains.chains];
const explorer = active.explorer;

const RULES: [string, string][] = [
  ['Lock', 'Min 1,000 DeepFi per wallet · cap 20M (2% of supply)'],
  ['Power ramp', '5% at lock, +4.5% per day, 100% after 21 days'],
  ['Epoch', 'One hour. advanceEpoch() settles it — permissionless'],
  ['Keeper fee', '0.1% of each pool snapshot, paid to the settler'],
  ['Claims', 'claim(epoch) or claimBatch — pending epochs bundle into one tx'],
  ['Top-up', 'Adds to the lock and restarts the 21-day ramp for the whole lock'],
  ['Withdraw', 'From day 22: 10% of the original lock unlocks per full day'],
  ['Emergency exit', '90% back immediately; the 10% penalty recycles into the DeepFi reward pool'],
];

const POOLS: [string, string][] = [
  ['wNVDAx', 'The main reward. Funded via depositReward by the keeper from creator fees and revenue'],
  ['HYPE', 'Native revenue. Any plain HYPE transfer to the contract feeds this pool (receive)'],
  ['DeepFi', 'Recycled penalties from emergency exits — paid back to miners, not burned'],
];

const FUNCS: [string, string][] = [
  ['lock(uint256)', 'Stake DeepFi and start mining'],
  ['advanceEpoch()', 'Settle the hourly epoch — the Foreman’s job, callable by anyone'],
  ['claim(uint256) / claimBatch(uint256[])', 'Collect your share of a settled epoch'],
  ['withdraw()', 'Pull the unlocked portion (10%/day from day 22)'],
  ['emergencyExit()', 'Leave early: 90% back, 10% into the pool, rewards forfeited'],
  ['depositReward(uint256)', 'Fund the wNVDAx pool'],
  ['depositRevenue(uint256)', 'Fund HYPE (payable) + DeepFi pools'],
  ['setRewardToken(address)', 'Wire the wNVDAx address — owner, once, before keys are renounced'],
];

const contracts = active.contracts as Record<string, string>;

export default function DocsPage() {
  return (
    <>
      <header className="docs-head">
        <SiteNav />
      </header>

      <main id="main" className="wrap docs-main">
        <p className="eyebrow">Docs</p>
        <h1 className="h2">DeepFi on Elysium</h1>
        <p className="lead narrow">
          Lock $DeepFi, earn wNVDAx every hour. The Foreman keeps the shift: epochs settle on
          time, claims bundle, and every treasury move is a receipt on chain {active.chainId}.
        </p>

        <div className="docs-grid">
          <aside className="docs-toc" aria-label="Contents">
            <b>On this page</b>
            <a href="#mining">Mining rules</a>
            <a href="#pools">Reward pools</a>
            <a href="#foreman">The Foreman</a>
            <a href="#tax">Trade tax</a>
            <a href="#contract">Contract</a>
            <a href="#verify">Verify</a>
          </aside>

          <div className="docs-body">
            <section id="mining" className="panel docs-section">
              <h2>Mining rules</h2>
              <table className="receipts docs-table">
                <tbody>
                  {RULES.map(([k, v]) => (
                    <tr key={k}>
                      <td><b>{k}</b></td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="pools" className="panel docs-section">
              <h2>Reward pools</h2>
              <p>Every epoch snapshot splits three pools across miners by mining power.</p>
              <table className="receipts docs-table">
                <tbody>
                  {POOLS.map(([k, v]) => (
                    <tr key={k}>
                      <td><b>{k}</b></td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="foreman" className="panel docs-section">
              <h2>The Foreman</h2>
              <p>
                <code>advanceEpoch()</code> is permissionless — anyone can settle an epoch and take
                the 0.1% keeper fee. DeepFi runs a keeper that does it on schedule, so epochs never
                wait on a random caller. The same keeper auto-claims the pool’s Montra creator fees
                and forwards them into the reward pools: claim → deposit, no manual step.
              </p>
            </section>

            <section id="tax" className="panel docs-section">
              <h2>Where the 3% trade tax goes</h2>
              <p>
                DeepFi trades on Montra at the 3% tier, paired with wNVDAx. The creator side of
                every trade fee is claimed by the keeper and split to these published targets —
                each move lands on the treasury page with its transaction hash.
              </p>
              <ul className="tax-list wide docs-tax">
                {TAX.map((t) => (
                  <li key={t.label}>
                    <span>{t.label}</span>
                    <b>{t.pct}%</b>
                  </li>
                ))}
              </ul>
            </section>

            <section id="contract" className="panel docs-section">
              <h2>Contract</h2>
              <dl className="docs-kv">
                <div><dt>Chain</dt><dd>Elysium · chainId {active.chainId} · native HYPE</dd></div>
                <div><dt>Mining contract</dt><dd className="mono">{contracts.MINING_CONTRACT ?? 'pending deployment'}</dd></div>
                <div><dt>DeepFi token</dt><dd className="mono">{contracts.DEEPFI_TOKEN ?? 'launching on Montra'}</dd></div>
                <div><dt>Reward token</dt><dd className="mono">{contracts.REWARD_TOKEN ?? 'wNVDAx — wired at deploy'}</dd></div>
              </dl>
              <table className="receipts docs-table">
                <tbody>
                  {FUNCS.map(([k, v]) => (
                    <tr key={k}>
                      <td className="mono"><b>{k}</b></td>
                      <td>{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>

            <section id="verify" className="panel docs-section">
              <h2>Verify it yourself</h2>
              <ul className="docs-links">
                <li><a href={`${explorer}`}>Elysium explorer</a> — every contract call and receipt</li>
                <li><a href="/app/treasury">Treasury</a> — pools, creator earn, epoch receipts, live</li>
                <li><a href="https://github.com/tobiazlincoln/DeepFi_Elysium">Source</a> — contracts, tests and the keeper</li>
                <li><a href="https://montramarkets.xyz/docs">Montra docs</a> — the launchpad DeepFi trades on</li>
              </ul>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
