import HeroScene from '@/components/HeroScene';
import IsoArt from '@/components/IsoArt';
import UpdatesRail, { Arrow } from '@/components/UpdatesRail';
import RigBanner from '@/components/RigBanner';
import { AuditIcon, ClaimsIcon, EpochIcon, Orbit, RampIcon } from '@/components/LineIcons';
import CopyCA from '@/components/CopyCA';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { CONTRACT_ADDRESS, FOMO_URL, MONTRA_TOKEN_URL, TAX, TOKEN_LIVE, fetchLatestEpoch, fetchShiftLog, fetchStats, type ShiftRow, type Stat } from '@/lib/site';
import quantum from '@/config/quantum-poc.json' with { type: 'json' };
import QuantumProof from '@/components/QuantumProof';
import { simStats, simLatestEpoch, simShiftLog } from '@/lib/sim';
import { fetchNetwork, fmt, poolFmt, short, ELYSIUM } from '@/lib/chain';
import { MINING_ADDRESS } from '@/lib/contracts';
import AutoRefresh from '@/components/AutoRefresh';

const PROBLEMS = [
  { title: 'Missed epochs', body: 'An epoch only settles when someone calls it. Without a keeper, rewards sit idle.', model: 'hourglass', orbit: 'ring' },
  { title: 'Forgotten claims', body: 'Rewards land every hour. Claiming them one by one wastes gas.', model: 'coins', orbit: 'line' },
  { title: 'Lock-time traps', body: 'A badly timed top-up restarts your ramp. An early exit costs 10% of your lock.', model: 'lock', orbit: 'arc' },
  { title: 'Opaque treasury', body: 'Fees flow into the pools. Without public receipts, nobody can check where they went.', model: 'vault', orbit: 'rings' },
] as const;

const DUTIES = [
  { name: 'Epoch keeper', note: 'Settles every hour', model: 'hourglass', pos: 'tl' },
  { name: 'Claim planner', note: 'Bundles your epochs', model: 'coins', pos: 'tr' },
  { name: 'Lock advisor', note: 'Flags ramp resets', model: 'ramp', pos: 'bl' },
  { name: 'Treasury reporter', note: 'Publishes every move', model: 'report', pos: 'br' },
] as const;

const ADVANTAGES = [
  { title: 'Non-custodial by design', body: 'The Foreman reads the chain and prepares transactions. Your wallet signs each one. It never holds keys or funds.' },
  { title: 'Paid in wNVDAx, every hour', body: 'Rewards settle in wNVDAx at the end of each hourly epoch on Elysium.' },
  { title: 'Power has to be earned', body: 'Mining power ramps from 5% to 100% over 21 days. A last-minute deposit cannot farm a payout.' },
  { title: 'Receipts, not roadmaps', body: 'Every epoch, split and transfer is published with its transaction hash on the explorer.' },
];

const JOURNEY = [
  { step: 'Commit', q: 'How much $DeepFi do you lock?', a: 'Up to 20M per wallet, 2% of supply.' },
  { step: 'Ramp', q: 'How fast does your power grow?', a: 'From 5% on day one to 100% on day 21.' },
  { step: 'Mine', q: 'What does an epoch pay?', a: 'Your lock’s share of supply, from the wNVDAx that actually arrived.' },
  { step: 'Claim', q: 'When do you collect?', a: 'Any time, batched by the Foreman.' },
];

const OUTCOMES = [
  { title: 'Never miss an epoch', body: 'The Foreman settles each hour and takes the 0.1% keeper fee, not a cut of your rewards.', Icon: EpochIcon },
  { title: 'Claim in fewer transactions', body: 'Pending epochs bundle into a single claim transaction.', Icon: ClaimsIcon },
  { title: 'Avoid penalty traps', body: 'See what a top-up or an early exit costs before you sign.', Icon: RampIcon },
  { title: 'Audit the treasury yourself', body: 'Every split is traceable from trade to pool to payout.', Icon: AuditIcon },
];

const RESOURCES = [
  { tag: 'Source', title: 'DeepFi contracts: mining, ramps and the 21-day lock', model: 'book', href: '/docs#contract' },
  { tag: 'Developers', title: 'Chain library: read epochs and build claim flows', model: 'terminal', href: '/docs' },
  { tag: 'Transparency', title: 'Treasury receipts: every payout traceable on-chain', model: 'report', href: '/app/treasury' },
] as const;


function ButtonPrimary({ children, href = '/app' }: { children: React.ReactNode; href?: string }) {
  return (
    <a href={href} className="btn-primary">
      {children}
      <span className="btn-chip">
        <Arrow />
      </span>
    </a>
  );
}

export const dynamic = 'force-dynamic'; // chain data must not be prerendered stale

export default async function Home() {
  const [realStats, realLatest, realShift, realNet] = await Promise.all([
    fetchStats().catch(() => [] as Stat[]),
    fetchLatestEpoch().catch(() => null),
    fetchShiftLog().catch(() => [] as ShiftRow[]),
    fetchNetwork().catch(() => null),
  ]);
  // Sim only before deploy. Live + failed RPC → honest empties, never fake epochs.
  const sim = !MINING_ADDRESS;
  const stats = sim ? simStats() : realStats;
  const latest = sim ? simLatestEpoch() : realLatest;
  const shift = sim ? simShiftLog() : realShift;
  return (
    <>
      <AutoRefresh interval={30_000} />
      <a href="#main" className="skip">Skip to content</a>


      <header className="hero">
        <SiteNav />

        <div className="hero-copy wrap">
          <h1>
            <strong>The internet has money.</strong>
            <span>It still needs compute.</span>
          </h1>
          <p>Earn wNVDAx every hour with $DeepFi. A quantum vault is already on chain.</p>
          <div className="hero-actions">
            <ButtonPrimary>Start mining</ButtonPrimary>
            {TOKEN_LIVE && CONTRACT_ADDRESS && <CopyCA address={CONTRACT_ADDRESS} />}
            <a className="trade-btn" href={FOMO_URL} target="_blank" rel="noreferrer">FOMO</a>
            <a className="trade-btn" href={MONTRA_TOKEN_URL} target="_blank" rel="noreferrer">Montra</a>
          </div>
        </div>

        <HeroScene />

        <p className="hero-receipt" aria-live="polite">
          <span className="dot" /> {latest
            ? `Epoch ${fmt(latest.id)} settled · ${poolFmt(latest.reward)} wNVDAx${sim ? ' · sim' : ''}`
            : realNet && realNet.miners > 0
              ? `Epoch ${fmt(realNet.epoch)} open · ${realNet.miners === 1 ? '1 miner' : `${fmt(realNet.miners)} miners`} on the clock`
              : 'First epoch settling on Elysium'}
        </p>
      </header>

      <main id="main">
        <section className="band-updates">
          <div className="wrap">
            <RigBanner />
            <UpdatesRail
              items={[
                { title: quantum.rail, model: 'vault', href: '/docs#quantum' },
                { title: 'Mining contract audited, deploys with the DeepFi token launch', model: 'agent', href: '/docs#contract' },
                { title: 'Epoch receipts: wNVDAx pool settles every hour', model: 'coins', href: '/app/treasury' },
                { title: 'DeepFi live on Montra', model: 'gpu', href: 'https://montramarkets.xyz/token/0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f' },
                { title: 'Treasury: every split published on-chain', model: 'burn', href: '/app/treasury' },
              ]}
            />
          </div>
        </section>

        <section className="section wrap" aria-labelledby="quantum-title">
          <h2 id="quantum-title" className="h2 center">Custody, proven once</h2>
          <p className="lead narrow center">{quantum.whatItIs}</p>
          <div className="narrow">
            <QuantumProof />
          </div>
        </section>

        <section className="stats wrap" aria-labelledby="stats-title">
          <p id="stats-title" className="eyebrow center">Built for Elysium mainnet</p>
          <dl className="stats-row">
            {(stats.length ? stats : ['DeepFi locked', 'Active miners', 'Epochs settled'].map((label) => ({ label, value: '—' }))).map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
          <p className="built-on">
            <span>Built on</span> Elysium <i /> Uniswap v4 <i /> Montra <i /> Alchemy RPC
            {sim && <><i /> preview data</>}
          </p>
        </section>

        <section id="protocol" className="section wrap">
          <h2 className="h2 center narrow">Mining pays the patient. Everything else leaks.</h2>
          <div className="grid-4">
            {PROBLEMS.map((p) => (
              <article key={p.title} className="card problem">
                <div className="problem-art">
                  <Orbit variant={p.orbit} />
                  <IsoArt model={p.model} box={160} />
                </div>
                <h3>{p.title}</h3>
                <p>{p.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="wrap">
          <div className="dark-panel">
            <div className="dark-copy">
              <h2>The Foreman keeps the <em>shift</em></h2>
              <p>Mining runs on the clock. The Foreman watches the chain so no epoch, claim or lock slips past you.</p>
              <a href="#foreman" className="btn-ghost">Meet the Foreman</a>
            </div>
            <div className="console" role="group" aria-label="Foreman shift log">
              <div className="console-tabs" aria-hidden="true">
                <span className="on">Shift log</span>
                <span>Claims</span>
                <span>Treasury</span>
              </div>
              <ol>
                {(shift.length ? shift : [['--:--:--', 'No on-chain events yet', 'first lock opens the log']]).map(([time, what, meta]) => (
                  <li key={time}>
                    <time>{time}</time>
                    <span>{what}</span>
                    <small>{meta}</small>
                  </li>
                ))}
              </ol>
              <p className="console-foot">
                <span className="dot" /> {sim ? 'Simulation · the Foreman goes live at deploy' : 'Foreman online · signs nothing on your behalf'}
              </p>
            </div>
          </div>
        </section>

        <section id="foreman" className="section wrap center">
          <h2 className="h2">DeepFi Foreman</h2>
          <p className="lead narrow">One keeper for the whole shift. Epochs, claims, locks, treasury.</p>
          <div className="orbit-map">
            <svg viewBox="0 0 600 420" className="orbit-lines" aria-hidden="true">
              <circle cx="300" cy="210" r="90" />
              <circle cx="300" cy="210" r="150" strokeDasharray="3 5" />
              <circle cx="300" cy="210" r="205" strokeOpacity="0.4" />
              <path d="M300 210 L120 90 M300 210 L480 90 M300 210 L120 330 M300 210 L480 330" strokeDasharray="2 4" />
            </svg>
            <div className="orbit-core">
              <IsoArt model="agent" box={150} />
              <span className="pixel-tag">Foreman</span>
            </div>
            {DUTIES.map((d) => (
              <div key={d.name} className={`duty duty-${d.pos}`}>
                <span className="duty-art">
                  <IsoArt model={d.model} box={56} />
                </span>
                <span>
                  <strong>{d.name}</strong>
                  <small>{d.note}</small>
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="section wrap split">
          <div>
            <h2 className="h2">The DeepFi advantage</h2>
            <p className="lead">Mining power is earned over time. The trading tax is spent on real GPUs.</p>
            <div className="adv-art">
              <IsoArt model="gpu" box={380} />
            </div>
          </div>
          <div className="accordion">
            {ADVANTAGES.map((a, i) => (
              <details key={a.title} name="advantage" open={i === 0}>
                <summary>{a.title}</summary>
                <p>{a.body}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="section wrap">
          <h2 className="h2 center">Every shift ends with a receipt</h2>
          <div className="receipt-row">
            <div className="receipt">
              <p className="eyebrow">Epoch receipt</p>
              <p className="receipt-id">{latest ? `#${fmt(latest.id)}` : '—'}</p>
              {latest ? (
                <dl>
                  <div><dt>wNVDAx pool</dt><dd>{fmt(latest.reward, 4)}</dd></div>
                  <div><dt>HYPE pool</dt><dd>{fmt(latest.native, 4)}</dd></div>
                  <div><dt>Total power</dt><dd>{fmt(latest.power, 2)}</dd></div>
                  <div><dt>Keeper</dt><dd><span className="mono">{latest.keeper ? short(latest.keeper) : '—'}</span></dd></div>
                  <div><dt>Settled</dt><dd>{new Date(latest.endTime).toUTCString().slice(5, 25)}</dd></div>
                  <div><dt>Transaction</dt><dd>{latest.tx ? <a href={`${ELYSIUM.blockExplorers.default.url}/tx/${latest.tx}`} className="mono">{short(latest.tx)}</a> : '—'}</dd></div>
                </dl>
              ) : (
                <p className="muted">Epochs settle every hour once the first shift starts — receipts land here as they finalize.</p>
              )}
              <a href="/app/treasury" className="link-arrow">All receipts</a>
            </div>
            <div className="tax-card">
              <p className="eyebrow">Where the 3% trade tax goes</p>
              <div className="tax-bar" role="img" aria-label={`Tax split: ${TAX.map((t) => `${t.label} ${t.pct}%`).join(', ')}`}>
                {TAX.map((t) => (
                  <span key={t.label} style={{ flexGrow: t.pct }} />
                ))}
              </div>
              <ul className="tax-list">
                {TAX.map((t) => (
                  <li key={t.label}>
                    <span>{t.label}</span>
                    <b>{t.pct}%</b>
                  </li>
                ))}
              </ul>
              <p className="muted">Mining’s 30% is the ceiling when the whole supply is locked. A miner earns that slice times their lock divided by supply.</p>
              <div className="tax-art">
                <IsoArt model="pie" box={170} />
              </div>
            </div>
          </div>
        </section>

        <section className="journey">
          <div className="wrap">
            <p className="eyebrow center on-dark">The miner&apos;s shift</p>
            <h2 className="h2 center on-dark">Commit. Ramp. Mine. Claim.</h2>
            <ol className="journey-grid">
              {JOURNEY.map((j, i) => (
                <li key={j.step}>
                  <span className="pixel-tag">0{i + 1}</span>
                  <h3>{j.step}</h3>
                  <p className="q">{j.q}</p>
                  <p>{j.a}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section wrap">
          <h2 className="h2 center">Outcomes</h2>
          <div className="grid-4 outcomes">
            {OUTCOMES.map(({ title, body, Icon }) => (
              <article key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="section wrap">
          <h2 className="h2">Additional resources</h2>
          <div className="grid-3">
            {RESOURCES.map((r) => (
              <a key={r.title} href={r.href} className="card resource">
                <span className="resource-art">
                  <IsoArt model={r.model} box={190} />
                </span>
                <span className="pixel-tag">{r.tag}</span>
                <span className="resource-title">{r.title}</span>
              </a>
            ))}
          </div>
        </section>

        <section className="cta">
          <div className="wrap cta-grid">
            <div>
              <h2>
                Stay on shift.
                <br />
                The receipts are public.
              </h2>
              <ButtonPrimary>Start mining</ButtonPrimary>
            </div>
            <div className="cta-art">
              <IsoArt model="agent" box={280} />
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
