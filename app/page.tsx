import HeroScene from '@/components/HeroScene';
import IsoArt from '@/components/IsoArt';
import UpdatesRail, { Arrow } from '@/components/UpdatesRail';
import { AuditIcon, ClaimsIcon, EpochIcon, Orbit, RampIcon } from '@/components/LineIcons';
import Logo from '@/components/Logo';
import CopyCA from '@/components/CopyCA';
import { CONTRACT_ADDRESS, TAX, fetchLatestEpoch, fetchShiftLog, fetchStats } from '@/lib/site';
import { fmt, short, ELYSIUM } from '@/lib/chain';

const NAV = ['Protocol', 'Mining', 'Foreman', 'Docs', 'Transparency'];
const NAV_HREF: Record<string, string> = { Protocol: '#protocol', Mining: '/app', Foreman: '#foreman', Docs: 'https://github.com/tobiazlincoln/DeepFi_Elysium', Transparency: '/app/treasury' };

const PROBLEMS = [
  { title: 'Missed epochs', body: 'An epoch only settles when someone calls it. With no keeper on shift, rewards sit idle in the pool.', model: 'hourglass', orbit: 'ring' },
  { title: 'Forgotten claims', body: 'Rewards land every hour. Claiming dozens of epochs one at a time wastes gas and attention.', model: 'coins', orbit: 'line' },
  { title: 'Lock-time traps', body: 'A badly timed top-up restarts your ramp, and an early exit costs 10% of your lock.', model: 'lock', orbit: 'arc' },
  { title: 'Opaque treasury', body: 'Tax flows into five pools. Without a public report, nobody can check where it went.', model: 'vault', orbit: 'rings' },
] as const;

const DUTIES = [
  { name: 'Epoch keeper', note: 'Settles every hour', model: 'hourglass', pos: 'tl' },
  { name: 'Claim planner', note: 'Bundles your epochs', model: 'coins', pos: 'tr' },
  { name: 'Lock advisor', note: 'Flags ramp resets', model: 'ramp', pos: 'bl' },
  { name: 'Treasury reporter', note: 'Publishes every move', model: 'report', pos: 'br' },
] as const;

const ADVANTAGES = [
  { title: 'Non-custodial by design', body: 'The Foreman reads the chain and prepares transactions. Your wallet signs every one. The agent never holds keys or funds.' },
  { title: 'Paid in wNVDAx, every hour', body: 'Mining rewards settle in the wNVDAx token on Elysium at the end of each one-hour epoch.' },
  { title: 'Power has to be earned', body: 'Mining power ramps from 5% to 100% over 21 days, so a last-minute deposit cannot farm a payout.' },
  { title: 'Receipts, not roadmaps', body: 'Every epoch, burn and treasury transfer is published with its transaction hash on the Elysium explorer.' },
];

const JOURNEY = [
  { step: 'Commit', q: 'How much $DeepFi do you lock?', a: 'Up to 20M per wallet, 2% of supply.' },
  { step: 'Ramp', q: 'How fast does your power grow?', a: 'From 5% on day one to 100% on day 21.' },
  { step: 'Mine', q: 'What does an epoch pay?', a: 'Your share of the hourly wNVDAx pool.' },
  { step: 'Claim', q: 'When do you collect?', a: 'Any time, batched by the Foreman.' },
];

const OUTCOMES = [
  { title: 'Never miss an epoch', body: 'The Foreman settles each hour on time and takes the 0.1% keeper fee, not a cut of your rewards.', Icon: EpochIcon },
  { title: 'Claim in fewer transactions', body: 'Pending epochs are bundled into one claim when gas is low.', Icon: ClaimsIcon },
  { title: 'Avoid penalty traps', body: 'See what a top-up or an early exit costs before you sign it.', Icon: RampIcon },
  { title: 'Audit the treasury yourself', body: 'Every tax split is traceable from trade to pool to payout.', Icon: AuditIcon },
];

const RESOURCES = [
  { tag: 'Source', title: 'DeepFi contracts: mining, ramps and the 21-day lock', model: 'book', href: 'https://github.com/tobiazlincoln/DeepFi_Elysium/tree/main/contracts' },
  { tag: 'Developers', title: 'Chain library: read epochs and build claim flows', model: 'terminal', href: 'https://github.com/tobiazlincoln/DeepFi_Elysium/tree/main/lib' },
  { tag: 'Transparency', title: 'Treasury receipts: every payout traceable on-chain', model: 'report', href: '/app/treasury' },
] as const;

const REPO = 'https://github.com/tobiazlincoln/DeepFi_Elysium';

const FOOTER = {
  Protocol: [
    { label: 'Mining', href: '/app' },
    { label: 'Foreman agent', href: '#foreman' },
    { label: 'Tokenomics', href: '/app/treasury' },
    { label: 'Roadmap', href: '/app/treasury' },
  ],
  Developers: [
    { label: 'Source', href: REPO },
    { label: 'Contracts', href: `${REPO}/tree/main/contracts` },
    { label: 'Montra docs', href: 'https://montramarkets.xyz/docs' },
    { label: 'Elysium explorer', href: 'https://elysium.kinetiq.xyz' },
  ],
  Transparency: [
    { label: 'Treasury', href: '/app/treasury' },
    { label: 'Burns', href: '/app/treasury' },
    { label: 'Epoch receipts', href: '/app/treasury' },
    { label: 'Contract tests', href: `${REPO}/tree/main/test` },
  ],
  Ecosystem: [
    { label: 'Montra', href: 'https://montramarkets.xyz' },
    { label: 'Elysium', href: 'https://elysium.kinetiq.xyz' },
  ],
  Community: [
    { label: 'X' },
    { label: 'Telegram' },
    { label: 'GitHub', href: REPO },
    { label: 'Blog' },
  ],
};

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
  const [stats, latest, shift] = await Promise.all([fetchStats(), fetchLatestEpoch(), fetchShiftLog()]);
  return (
    <>
      <a href="#main" className="skip">Skip to content</a>


      <header className="hero">
        <nav className="nav wrap" aria-label="Main">
          <Logo />
          <ul className="nav-links">
            {NAV.map((n) => (
              <li key={n}>
                <a href={NAV_HREF[n] ?? '#'}>{n}</a>
              </li>
            ))}
          </ul>
          <a href="/app" className="btn-nav">Launch app</a>
          <details className="nav-menu">
            <summary aria-label="Open menu">Menu</summary>
            <ul>
              {NAV.map((n) => (
                <li key={n}>
                  <a href={NAV_HREF[n] ?? '#'}>{n}</a>
                </li>
              ))}
            </ul>
          </details>
        </nav>

        <div className="hero-copy wrap">
          <h1>
            <strong>Mine with an AI foreman.</strong>
            <span>Keep every shift on record.</span>
          </h1>
          <p>Lock $DeepFi and earn wNVDAx every hour. You sign, the agent keeps the shift.</p>
          <div className="hero-actions">
            <ButtonPrimary>Start mining</ButtonPrimary>
            {CONTRACT_ADDRESS && <CopyCA address={CONTRACT_ADDRESS} />}
          </div>
        </div>

        <HeroScene />

        <p className="hero-receipt" aria-live="polite">
          <span className="dot" /> {latest ? `Epoch ${fmt(latest.id)} settled · ${fmt(latest.reward, 4)} wNVDAx` : 'First epoch settling on Elysium'}
        </p>
      </header>

      <main id="main">
        <section className="band-updates">
          <div className="wrap">
            <UpdatesRail
              items={[
                { title: 'Mining contract audited — deploys with the DeepFi token launch', model: 'agent', href: 'https://github.com/tobiazlincoln/DeepFi_Elysium/tree/main/contracts' },
                { title: 'Epoch receipts: wNVDAx pool settles every hour', model: 'coins', href: '/app/treasury' },
                { title: 'DeepFi paired with wNVDAx', model: 'gpu', href: 'https://montramarkets.xyz' },
                { title: 'Treasury: every split published on-chain', model: 'burn', href: '/app/treasury' },
              ]}
            />
          </div>
        </section>

        <section className="stats wrap" aria-labelledby="stats-title">
          <p id="stats-title" className="eyebrow center">Built for Elysium mainnet</p>
          <dl className="stats-row">
            {stats.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
          <p className="built-on">
            <span>Built on</span> Elysium <i /> Uniswap v4 <i /> Montra <i /> Alchemy RPC
          </p>
        </section>

        <section id="protocol" className="section wrap">
          <h2 className="h2 center narrow">Mining is the opportunity. Missed shifts are the leak.</h2>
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
              <h2>An agent changes how mining <em>works</em></h2>
              <p>Mining on DeepFi runs on the clock. The Foreman watches the chain every second so no epoch, claim or lock slips past you.</p>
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
                <span className="dot" /> Foreman online · signs nothing on your behalf
              </p>
            </div>
          </div>
        </section>

        <section id="foreman" className="section wrap center">
          <h2 className="h2">DeepFi Foreman</h2>
          <p className="lead narrow">One agent that keeps the whole shift: epochs, claims, locks and the treasury.</p>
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
            <p className="lead">An agent that works the night shift, on a protocol designed to turn its trading tax into real GPUs.</p>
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
                  <div><dt>Total power</dt><dd>{fmt(latest.power)}</dd></div>
                  <div><dt>Keeper</dt><dd><span className="mono">{latest.keeper ? short(latest.keeper) : '—'}</span></dd></div>
                  <div><dt>Settled</dt><dd>{new Date(latest.endTime).toUTCString().slice(5, 25)}</dd></div>
                  <div><dt>Transaction</dt><dd>{latest.tx ? <a href={`${ELYSIUM.blockExplorers.default.url}/tx/${latest.tx}`} className="mono">{short(latest.tx)}</a> : '—'}</dd></div>
                </dl>
              ) : (
                <p className="muted">No epoch settled yet — the first one finalizes an hour after the contract goes live.</p>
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
                The yield you want.
                <br />
                The foreman you need.
              </h2>
              <ButtonPrimary>Start mining</ButtonPrimary>
            </div>
            <div className="cta-art">
              <IsoArt model="agent" box={280} />
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="wrap footer-grid">
          <div>
            <Logo />
            <p className="footer-note">Mining with an AI foreman on Elysium.</p>
          </div>
          {Object.entries(FOOTER).map(([head, links]) => (
            <nav key={head} aria-label={head}>
              <h3>{head}</h3>
              <ul>
                {links.map((l) => (
                  <li key={l.label}>
                    {'href' in l && l.href ? <a href={l.href}>{l.label}</a> : <span>{l.label}</span>}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="wrap footer-base">
          <p>© 2026 DeepFi. Rewards depend on trading volume. Not investment advice.</p>
          <p>Not affiliated with NVIDIA or Kinetiq.</p>
        </div>
      </footer>
    </>
  );
}
