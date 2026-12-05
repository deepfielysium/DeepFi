import type { Metadata } from 'next';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { TAX, TOKEN_LIVE } from '@/lib/site';
import chains from '@/config/chains.json' with { type: 'json' };
import quantum from '@/config/quantum-poc.json' with { type: 'json' };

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
  { t: 'Lock', d: 'Lock $DeepFi to start mining. 1,000 minimum, 20M cap per wallet.' },
  { t: 'Ramp', d: 'Power grows from 5% to 100% over 21 days. Time is the edge.' },
  { t: 'Settle', d: 'Every hour the Foreman settles an epoch and snapshots the pools. 0.1% keeper fee, on-chain.' },
  { t: 'Claim', d: 'Claim wNVDAx whenever you want. Pending epochs bundle into one transaction.' },
  { t: 'Unlock', d: 'Day 22 onward the lock releases 10% per day. Emergency exit returns 90% at once.' },
];

const RULES: [string, string][] = [
  ['Minimum lock', '1,000 DeepFi per wallet'],
  ['Wallet cap', '20M DeepFi, 2% of the 1B supply'],
  ['Power ramp', '5% at lock → 100% at day 21 (+4.5% per day)'],
  ['Epoch length', '1 hour. advanceEpoch() settles it, permissionless'],
  ['Keeper fee', '0.1% of each pool snapshot, paid to the settler'],
  ['Mining deposit', '30% of creator fees × DeepFi locked ÷ 1B supply. The 30% is the ceiling at full supply'],
  ['Top-up', 'A new lock keeps its own clock. It does not restart an older lock'],
  ['Withdraw', 'Day 22 onward: 10% of the original lock per full day'],
  ['Emergency exit', '90% back at once; 10% recycles into the DeepFi pool'],
];

const POOLS: [string, string][] = [
  ['wNVDAx', 'The main reward asset. The keeper deposits creator fees only up to 30% × locked ÷ supply, then miners split that pool by power.'],
  ['HYPE', 'Native revenue. Any plain HYPE transfer to the contract feeds this pool.'],
  ['DeepFi', 'Emergency-exit penalties recycle here and get paid back to miners. Never burned.'],
];

const FUNCS: [string, string][] = [
  ['lock(uint256)', 'Stake DeepFi and start mining'],
  ['advanceEpoch()', 'Settle the hourly epoch. Anyone may call it'],
  ['claim(uint256) / claimBatch(uint256[])', 'Collect your share of settled epochs'],
  ['withdraw()', 'Pull the unlocked portion of a lock'],
  ['emergencyExit()', 'Any day: 90% back, 10% to the pool. A settled claim can still be collected'],
  ['depositReward(uint256)', 'Fund the wNVDAx reward pool'],
  ['depositRevenue(uint256)', 'Fund the HYPE (payable) and DeepFi pools'],
  ['setRewardToken(address)', 'Wire wNVDAx. Owner-only, once, before keys are renounced'],
];

const THESIS: [string, string][] = [
  ['Mining', 'Lock $DeepFi, earn wNVDAx every hour.'],
  ['Treasury', 'Every trade fee is claimed and published.'],
  ['Rigs', 'The treasury buys GPU compute over time.'],
  ['Agents', 'Agents pay per call. The answering computer is paid for the work. A fee share returns to miners by power.'],
];

const ECO: { name: string; role: string }[] = [
  { name: 'Elysium', role: 'The chain. An Arbitrum Orbit L2 settling to HyperEVM. ChainId 99901, gas in HYPE.' },
  { name: 'wNVDAx', role: 'The pair and the reward. DeepFi trades against it, miners are paid in it.' },
  { name: 'Montra', role: 'The launchpad. Token launch, Uniswap v4 pool, and the 3% creator fee.' },
  { name: 'Hyperliquid', role: 'The settlement layer. Elysium reads HyperCore market data and settles to HyperEVM.' },
];

const FAQ: { q: string; a: string }[] = [
  {
    q: 'Does the Foreman hold my funds?',
    a: 'No. Your wallet signs every lock, claim and withdraw. The keeper only settles epochs and forwards revenue. It can never touch a user’s lock.',
  },
  {
    q: 'Can rewards change?',
    a: 'Yes. Rewards depend on real trading volume and treasury revenue. There is no fixed APY. The pools only pay what actually arrived.',
  },
  {
    q: 'What happens if nobody settles an epoch?',
    a: 'Anyone can call advanceEpoch and earn the keeper fee. The DeepFi keeper runs it on schedule as a guarantee, not a gate.',
  },
  {
    q: 'Is DeepFi quantum-resistant?',
    a: `No. Elysium accounts stay ECDSA. Locks on the live mining contract stay on the account key. The first release of ${quantum.proof.amount} was authorized by 256 keccak preimages. The upgrade is a hardened vault: it rejects an empty or repeated next commitment and binds chain id. That vault has released three times, 0.003 HYPE, then 1 HYPE, then 0.1 HYPE, and each key signed once. Shor does not apply to that check. Grover lowers the ideal preimage search to about 2^128 queries, which is not the same thing as a quantum-proof chain. A separate mining contract uses that same check before a lock leaves. It is on Elysium at 0x26884F30F405a8ef2db8fDFA18182Faf55D1C3D4. The vault stays a vault.`,
  },
  {
    q: 'Where do creator fees actually go?',
    a: 'Montra pays them in wNVDAx. The published 30% mining slice is the ceiling when the whole supply is locked. The keeper deposits 30% × locked ÷ supply, and miners split that by power. Every transfer is a receipt on the treasury page.',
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
            DeepFi is a mining protocol on Elysium. Lock $DeepFi and earn wNVDAx every
            hour. The agent registry comes before DeepFi buys its own rig.
          </p>
        </div>
      </header>

      <main id="main" className="wrap docs-main">
        <div className="docs-grid">
          <aside className="docs-toc" aria-label="Contents">
            <b>Contents</b>
            <a href="#manifesto">Manifesto</a>
            <a href="#what">What is DeepFi</a>
            <a href="#thesis">The plan</a>
            <a href="#how">How it works</a>
            <a href="#rules">Mining rules</a>
            <a href="#pools">Reward pools</a>
            <a href="#foreman-doc">The Foreman</a>
            <a href="#tax">Trade tax</a>
            <a href="#ecosystem">Ecosystem</a>
            <a href="#contract">Contract</a>
            <a href="#registry">Agent registry</a>
            <a href="#next-lock">Next lock</a>
            <a href="#quantum">Quantum horizon</a>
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
                Montra accumulates in the treasury. The model registry comes first, then
                operators who bring their own machines. DeepFi buys one workstation once
                the treasury can pay for it and publishes the invoice that day. Served
                calls return their revenue to the pools. Yield that starts as emissions
                graduates into real work.
              </p>
              <p>
                Everything that matters is on-chain and readable: locks, epochs, pools,
                claims, treasury inflows. Before launch the site shows a clearly labeled
                simulation; after launch every number is a chain read.
              </p>
            </section>

            <section id="thesis" className="docs-section docs-thesis">
              <h2>Trading volume becomes compute.</h2>
              <ol>
                {THESIS.map(([t, d], i) => (
                  <li key={t}>
                    <span className="docs-thesis-n">0{i + 1}</span>
                    <div><b>{t}</b><p>{d}</p></div>
                  </li>
                ))}
              </ol>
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
                The Foreman is an automated keeper. It settles each hourly epoch, claims
                creator fees on Montra, and forwards them into the reward pools up to
                30% × locked ÷ supply. It
                never signs for users and never holds their funds.
              </p>
              <p>
                <code>advanceEpoch()</code> is permissionless, so settlement cannot be
                gated. The keeper runs it on schedule as a guarantee, not a gatekeeper.
              </p>
            </section>

            <section id="tax" className="docs-section panel">
              <h2>Where the 3% trade tax goes</h2>
              <p>
                DeepFi trades on Montra at the 3% tier, paired with wNVDAx. The creator side
                of each trade fee is claimed automatically. The percentages below are the
                targets. Mining’s 30% opens fully only when the whole supply is locked;
                until then the deposit is that 30% times locked ÷ supply. Every move
                lands on the treasury page with its transaction hash.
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
                <div><dt>DeepFi token</dt><dd className="mono">{TOKEN_LIVE ? (contracts.DEEPFI_TOKEN ?? 'launching on Montra') : 'launching on Montra'}</dd></div>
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

            <section id="registry" className="docs-section panel">
              <h2>Agent registry</h2>
              <p>
                {contracts.AGENT_REGISTRY ? (
                  <>
                    The registry is on Elysium at <a href={`${explorer}/address/${contracts.AGENT_REGISTRY}`}>{contracts.AGENT_REGISTRY}</a>.
                    A paid answer keeps 95% for the computer that did the work. The other 5% is split by mining power across the live lock and the next lock. The first answer to record is Yes or No at 0.01 wNVDAx. The chain has not recorded that row yet. This site does not send the payment.
                  </>
                ) : (
                  <>
                    The registry lists a model and a price in wNVDAx. It is in the source and
                    has no address, so this site takes no marketplace payment.
                  </>
                )}
              </p>
              <p>
                A caller names the highest price they will pay. A listed price above that
                max takes nothing. If the lister lowers the price, the caller pays the
                lower one. The payment is taken only while the operator’s computer has
                checked in within ninety seconds.
              </p>
              <p>
                An answer does not pay by itself. For one hour the caller can refund a
                bad answer, or accept it and release the split. After that hour the
                refund is closed and the same split can be settled. The hour is not a
                proof the computer did the work. If nobody answers, the caller calls
                refund and takes the payment back.
              </p>
              <p>
                The 95/5 shares are constants. They are not the 3% trade tax, and they
                are not the 0.1% keeper fee. The registry does not
                move a mining lock, and it does not call the vault. Hourly mining stays
                on the live contract above. The fee share also reaches the next lock,
                in proportion to its mining power.
              </p>
              <p>
                <a href="https://github.com/deepfielysium/DeepFi/blob/main/contracts/AgentRegistry.sol">Read the registry source</a>.
              </p>
            </section>

            <section id="next-lock" className="docs-section panel">
              <h2>Next lock</h2>
              <p>
                Day 21 is when a lock on the live contract reaches full mining power.
                The tokens do not all come home that day. From the next day, 10% of the
                lock can be withdrawn, and another 10% each full day. The whole lock
                can be withdrawn on day 31. What is still locked keeps mining.
              </p>
              <p>
                There is also an immediate exit, open any day, including after day 21.
                It returns 90% at once. The other 10% stays in the pool. An hourly
                reward that was already settled can still be claimed after either exit.
              </p>
              <p>
                A miner who wants the hash check leaves through one of those two exits
                first. The tokens return to that miner’s own wallet. They can then lock
                again in the next contract,{' '}
                <a href={`${explorer}/address/${contracts.MINING_CONTRACT_Q}`}>0x26884F30F405a8ef2db8fDFA18182Faf55D1C3D4</a>.
                Its reward token is wNVDAx. A lock of 1,000 DeepFi is already on it.
                A lock that is still inside the live contract stays there.
                The live contract does not gain a second exit.
              </p>
              <p>
                On the next contract, the account key can add to the lock and can claim
                an hour. It cannot withdraw the lock, and it cannot take the immediate
                exit. Those two exits use 256 keccak256 preimages. One key signs once.
                The vault already on Elysium stays a vault. It does not become the
                mining contract.
              </p>
              <p>
                <a href="https://github.com/deepfielysium/DeepFi/blob/main/contracts/MiningContractQ.sol">Read the next contract</a>.
              </p>
            </section>

            <section id="quantum" className="docs-section panel">
              <h2>Quantum horizon</h2>
              <p>
                The first receipt is unchanged. The upgrade is a second vault: the same Lamport check, with chain id inside the signed message, and a rejection of an empty or repeated next commitment. That vault has released three times. Each release spent one key. Account ownership, miner locks, and the chain stay as they are.
              </p>
              <table className="receipts docs-table">
                <tbody>
                  <tr><td><b>Vault</b></td><td className="mono"><a href={`${explorer}/address/${quantum.proof.vault}`}>{quantum.proof.vault.slice(0, 10)}…{quantum.proof.vault.slice(-4)}</a></td></tr>
                  <tr><td><b>Release</b></td><td className="mono"><a href={`${explorer}/tx/${quantum.proof.releaseTx}`}>{quantum.proof.releaseTx.slice(0, 10)}…{quantum.proof.releaseTx.slice(-4)}</a></td></tr>
                  <tr><td><b>Moved</b></td><td>{quantum.proof.amount}</td></tr>
                  <tr><td><b>Calldata</b></td><td>{quantum.proof.calldataBytes.toLocaleString('en-US')} bytes</td></tr>
                  <tr><td><b>Gas</b></td><td>{quantum.proof.gasUsed.toLocaleString('en-US')}</td></tr>
                  <tr><td><b>Preimages</b></td><td>{quantum.proof.preimages}</td></tr>
                  <tr><td><b>Rotated</b></td><td className="mono">{quantum.proof.oldCommitment.slice(0, 10)}…{quantum.proof.oldCommitment.slice(-4)} → {quantum.proof.newCommitment.slice(0, 10)}…{quantum.proof.newCommitment.slice(-4)}</td></tr>
                </tbody>
              </table>
              <h3 className="docs-steps-after">Upgrade</h3>
              <table className="receipts docs-table">
                <tbody>
                  <tr><td><b>Hardened vault</b></td><td className="mono"><a href={`${explorer}/address/${quantum.hardened.vault}`}>{quantum.hardened.vault.slice(0, 10)}…{quantum.hardened.vault.slice(-4)}</a></td></tr>
                  <tr><td><b>Message</b></td><td>Binds chain id. An empty or repeated next commitment is rejected.</td></tr>
                  <tr><td><b>Code</b></td><td>{quantum.hardened.bytecodeBytes.toLocaleString('en-US')} bytes, {quantum.hardened.bytecodeBytes - quantum.proof.bytecodeBytes} more than the first vault</td></tr>
                  <tr><td><b>Releases</b></td><td>{quantum.hardened.releases.length} on this vault. The current commitment is the last rotation.</td></tr>
                </tbody>
              </table>
              {quantum.hardened.releases.map((r) => (
                <table className="receipts docs-table docs-steps-after" key={r.releaseTx}>
                  <tbody>
                    <tr><td><b>Release {r.n}</b></td><td className="mono"><a href={`${explorer}/tx/${r.releaseTx}`}>{r.releaseTx.slice(0, 10)}…{r.releaseTx.slice(-4)}</a></td></tr>
                    <tr><td><b>Moved</b></td><td>{r.amount}</td></tr>
                    <tr><td><b>Calldata</b></td><td>{r.calldataBytes.toLocaleString('en-US')} bytes</td></tr>
                    <tr><td><b>Gas</b></td><td>{r.gasUsed.toLocaleString('en-US')}</td></tr>
                    <tr><td><b>Preimages</b></td><td>{r.preimages}</td></tr>
                    <tr><td><b>Rotated</b></td><td className="mono">{r.oldCommitment.slice(0, 10)}…{r.oldCommitment.slice(-4)} → {r.newCommitment.slice(0, 10)}…{r.newCommitment.slice(-4)}</td></tr>
                  </tbody>
                </table>
              ))}
              <h3 className="docs-steps-after">Seven checks on the current contract</h3>
              <p>Re-run with <span className="mono">forge test --match-contract PQVaultTest</span>. These are local measurements. They are not seven more receipts. Each Elysium receipt above verifies 256 of 256 preimages.</p>
              <h3 className="docs-steps-after">One million local replays</h3>
              <p>
                <span className="mono">{quantum.replay.command}</span> repeats the hardened check on random keys.
                The recorded run finished {quantum.replay.trials.toLocaleString('en-US')} trials in {quantum.replay.seconds.toLocaleString('en-US')} seconds.
                Every valid signature passed. A flipped secret was rejected, and so was a signature made for another chain id.
                The replays stay on the computer that runs them. The Elysium receipts are the three releases above.
              </p>
              <table className="receipts docs-table">
                <tbody>
                  {quantum.checks.map((c) => (
                    <tr key={c.test}><td className="mono"><b>{c.test}</b></td><td>{c.result}</td></tr>
                  ))}
                </tbody>
              </table>
              <ul className="docs-steps docs-steps-after">
                <li>
                  <span className="docs-step-n">01</span>
                  <div>
                    <b>Scheme</b>
                    <p>A Lamport one-time signature. 256 keccak256 preimages, checked on-chain. No oracle, no precompile, no trusted server.</p>
                  </div>
                </li>
                <li>
                  <span className="docs-step-n">02</span>
                  <div>
                    <b>Security</b>
                    <p>Shor does not apply to the hash check. Grover lowers an ideal preimage search from 2^256 to about 2^128 queries. That query count is not NIST category 1, and this is not SLH-DSA.</p>
                  </div>
                </li>
                <li>
                  <span className="docs-step-n">03</span>
                  <div>
                    <b>Two vaults</b>
                    <p>The first receipt is the original vault. Its message has no chain id, and that contract does not reject an empty or repeated next commitment. Do not send new funds to it. The upgrade is the hardened vault. It does both. Its releases are 0.003 HYPE, then 1 HYPE, then 0.1 HYPE.</p>
                  </div>
                </li>
                <li>
                  <span className="docs-step-n">04</span>
                  <div>
                    <b>Ethereum’s plan</b>
                    <p>leanXMSS for validators, aggregated with leanVM. Core L1 is aimed at about 2029, and that date can move. This vault does not inherit it.</p>
                  </div>
                </li>
              </ul>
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

            <section className="docs-section docs-closer">
              <h2>Stay on shift.</h2>
              <p>The miners own the yield. The receipts are public.</p>
            </section>

            <section id="verify" className="docs-section panel">
              <h2>Verify it yourself</h2>
              <ul className="docs-links">
                <li><a href={explorer}>Elysium explorer</a>. Every call and receipt</li>
                <li><a href="/app/treasury">Treasury</a>. Pools, creator earn, epoch receipts</li>
                <li><a href="https://github.com/deepfielysium/DeepFi">Source</a>. Contracts and tests. {contracts.AGENT_REGISTRY ? <>The registry is <a href={`${explorer}/address/${contracts.AGENT_REGISTRY}`}>{contracts.AGENT_REGISTRY}</a>.</> : <>The registry has no address.</>} The next lock is <a href={`${explorer}/address/${contracts.MINING_CONTRACT_Q}`}>0x26884F30F405a8ef2db8fDFA18182Faf55D1C3D4</a></li>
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
