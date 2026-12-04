'use client';

import HeroScene from '@/components/HeroScene';
import IsoArt from '@/components/IsoArt';
import UpdatesRail, { Arrow } from '@/components/UpdatesRail';
import RigBanner from '@/components/RigBanner';
import { AuditIcon, ClaimsIcon, EpochIcon, Orbit, RampIcon } from '@/components/LineIcons';
import CopyCA from '@/components/CopyCA';
import SiteNav from '@/components/SiteNav';
import SiteFooter from '@/components/SiteFooter';
import { CONTRACT_ADDRESS, FOMO_URL, MONTRA_TOKEN_URL, TAX, TOKEN_LIVE, type ShiftRow, type Stat } from '@/lib/site';
import quantum from '@/config/quantum-poc.json' with { type: 'json' };
import QuantumProof from '@/components/QuantumProof';
import { fmt, poolFmt, short, ELYSIUM, type Network } from '@/lib/chain';
import AutoRefresh from '@/components/AutoRefresh';
import { useI18n, type Key } from '@/lib/i18n';

function speak(what: string, meta: string, t: (key: Key, vars?: Record<string, string | number>) => string): [string, string] {
  const who = what.match(/^(0x[0-9A-Fa-f]+…)/);
  if (who && what.endsWith(' locked')) return [t('log.locked', { who: who[1] }), meta];
  if (who && what.endsWith(' withdrew')) return [t('log.withdrew', { who: who[1] }), meta];
  if (who && what.endsWith(' exited')) return [t('log.exited', { who: who[1] }), meta.endsWith(' back') ? t('log.back', { n: meta.slice(0, -5) }) : meta];
  const claimed = what.match(/^(0x[0-9A-Fa-f]+…) claimed epoch (\d+)$/);
  if (claimed) return [t('log.claimed', { who: claimed[1], epoch: claimed[2] }), meta];
  const settled = what.match(/^Epoch ([0-9,]+) settled$/);
  const pool = meta.match(/^(.*) pool$/);
  const detail = pool ? t('log.pool', { n: pool[1] }) : meta;
  if (settled) return [t('log.settled', { epoch: settled[1] }), detail];
  if (what === 'Reward pool funded') return [t('log.funded'), detail];
  if (what === 'Revenue deposited') return [t('log.revenue'), detail];
  if (what === 'Reward token set') return [t('log.token'), detail];
  if (what === 'Ownership renounced') return [t('log.owner'), detail];
  return [what, detail];
}

type Latest = { id: number; reward: number; native: number; power: number; keeper?: string | null; endTime: number; tx?: string | null } | null;

const STAT: Record<string, Key> = {
  'DeepFi locked': 'stat.locked',
  'Active miners': 'stat.miners',
  'Epochs settled': 'stat.epochs',
  'wNVDAx settled': 'stat.paid',
  'wNVDAx pool live': 'stat.pool',
  'DeepFi burned': 'stat.burned',
};

const TAX_KEY: Record<string, Key> = {
  Treasury: 'tax.treasury',
  'Mining pool': 'tax.mining',
  'Operator reserve': 'tax.operator',
  'Buyback & burn': 'tax.burn',
};

export default function HomeView({
  sim, stats, latest, shift, net, market,
}: {
  sim: boolean;
  stats: Stat[];
  latest: Latest;
  shift: ShiftRow[];
  net: Network | null;
  market: { read: 'ok' | 'failed'; deployed: boolean; armed: boolean; address: string | null; models: number; rigs: number; calls: number | null; operatorBps: number | null; minerBps: number | null };
}) {
  const { t, lang } = useI18n();
  const rows = stats.length ? stats : ['DeepFi locked', 'Active miners', 'Epochs settled'].map((label) => ({ label, value: '—' }));
  return (
    <>
      <AutoRefresh interval={30_000} />
      <a href="#main" className="skip">{t('skip')}</a>
      <header className="hero">
        <SiteNav />
        <div className="hero-copy wrap">
          <h1>
            <strong>{t('hero.1')}</strong>
            <span>{t('hero.2')}</span>
          </h1>
          <p>{t('hero.lede')}</p>
          <div className="hero-actions">
            <a href="/app" className="btn-primary">{t('hero.cta')}<span className="btn-chip"><Arrow /></span></a>
            {TOKEN_LIVE && CONTRACT_ADDRESS && <CopyCA address={CONTRACT_ADDRESS} />}
            <a className="trade-btn" href={FOMO_URL} target="_blank" rel="noreferrer">FOMO</a>
            <a className="trade-btn" href={MONTRA_TOKEN_URL} target="_blank" rel="noreferrer">Montra</a>
          </div>
        </div>
        <HeroScene />
        <p className="hero-receipt" aria-live="polite">
          <span className="dot" /> {latest
            ? `${t('hero.settled', { id: fmt(latest.id), reward: poolFmt(latest.reward) })}${sim ? ` · ${t('hero.sim')}` : ''}`
            : net && net.miners > 0
              ? (net.miners === 1 ? t('hero.one', { epoch: fmt(net.epoch) }) : t('hero.open', { epoch: fmt(net.epoch), miners: fmt(net.miners) }))
              : t('hero.first')}
        </p>
      </header>
      <main id="main">
        <section className="band-updates">
          <div className="wrap">
            <RigBanner />
            <UpdatesRail items={[
              { title: lang === 'en' ? quantum.rail : t('quantum.title'), model: 'vault', href: '/docs#quantum' },
              { title: lang === 'en' ? 'Mining contract audited, deploys with the DeepFi token launch' : t('res.1.t'), model: 'agent', href: '/docs#contract' },
              { title: lang === 'en' ? 'Epoch receipts: wNVDAx pool settles every hour' : t('foot.receipts'), model: 'coins', href: '/app/treasury' },
              { title: 'DeepFi live on Montra', model: 'gpu', href: 'https://montramarkets.xyz/token/0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f' },
              { title: lang === 'en' ? 'Treasury: every split published on-chain' : t('res.3.t'), model: 'burn', href: '/app/treasury' },
            ]} />
          </div>
        </section>
        <section
          className="section wrap"
          aria-labelledby="market-live"
          data-registry={market.read}
          data-deployed={market.read === 'ok' && market.deployed ? '1' : '0'}
          data-armed={market.read === 'ok' && market.armed ? '1' : '0'}
          data-operator={market.read === 'ok' && market.armed && market.operatorBps != null ? market.operatorBps : ''}
          data-miner={market.read === 'ok' && market.armed && market.minerBps != null ? market.minerBps : ''}
        >
          <h2 id="market-live" className="h2">{t('mkt.h')}</h2>
          <p className="lead">{t(market.read === 'ok' && market.deployed ? (market.armed ? 'mkt.set' : 'mkt.quiet') : 'mkt.p')}</p>
          {market.read === 'ok' && market.deployed && market.address && (
            <p className="mono"><a href={`${ELYSIUM.blockExplorers.default.url}/address/${market.address}`}>{market.address}</a></p>
          )}
          {market.read === 'ok' && market.armed && market.operatorBps != null && market.minerBps != null && (
            <p className="muted">{t('mkt.worker')} {market.operatorBps / 100}% · {t('mkt.pool')} {market.minerBps / 100}%</p>
          )}
          <dl className="kpis">
            <div><dt>{t('mkt.models')}</dt><dd>{market.read === 'ok' && market.deployed ? fmt(market.models) : '—'}</dd></div>
            <div><dt>{t('mkt.rigs')}</dt><dd>{market.read === 'ok' && market.deployed ? fmt(market.rigs) : '—'}</dd></div>
            <div><dt>{t('mkt.calls')}</dt><dd>{market.read === 'ok' && market.deployed && market.calls != null ? fmt(market.calls) : '—'}</dd></div>
          </dl>
          {market.read !== 'ok' && <p className="muted">{t('mkt.unread')}</p>}
          {market.read === 'ok' && market.deployed && market.models === 0 && <p className="muted">{t('mkt.none')}</p>}
          <p><a href="/app/marketplace">{t('nav.market')}</a></p>
        </section>
        <section className="section wrap" aria-labelledby="quantum-title">
          <h2 id="quantum-title" className="h2 center">{t('quantum.title')}</h2>
          <p className="lead narrow center">{lang === 'en' ? quantum.whatItIs : t('quantum.what')}</p>
          <div className="narrow"><QuantumProof /></div>
        </section>
        <section className="stats wrap" aria-labelledby="stats-title">
          <p id="stats-title" className="eyebrow center">{t('stats.for')}</p>
          <dl className="stats-row">
            {rows.map((s) => (
              <div key={s.label}><dt>{STAT[s.label] ? t(STAT[s.label]) : s.label}</dt><dd>{s.value}</dd></div>
            ))}
          </dl>
          <p className="built-on">
            <span>{t('stats.on')}</span> Elysium <i /> Uniswap v4 <i /> Montra <i /> Alchemy RPC
            {sim && <><i /> {t('stats.preview')}</>}
          </p>
        </section>
        <section id="protocol" className="section wrap">
          <h2 className="h2 center narrow">{t('prob.title')}</h2>
          <div className="grid-4">
            {(['1', '2', '3', '4'] as const).map((n) => (
              <article key={n} className="card problem">
                <div className="problem-art">
                  <Orbit variant={(['ring', 'line', 'arc', 'rings'] as const)[Number(n) - 1]} />
                  <IsoArt model={(['hourglass', 'coins', 'lock', 'vault'] as const)[Number(n) - 1]} box={160} />
                </div>
                <h3>{t(`prob.${n}.t` as Key)}</h3>
                <p>{t(`prob.${n}.b` as Key)}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="wrap">
          <div className="dark-panel">
            <div className="dark-copy">
              <h2>{t('shift.h')}</h2>
              <p>{t('shift.p')}</p>
              <a href="#foreman" className="btn-ghost">{t('shift.meet')}</a>
            </div>
            <div className="console" role="group" aria-label={t('shift.log')}>
              <div className="console-tabs" aria-hidden="true">
                <span className="on">{t('shift.log')}</span>
                <span>{t('shift.claims')}</span>
                <span>{t('shift.treasury')}</span>
              </div>
              <ol>
                {(shift.length ? shift : [['--:--:--', t('shift.empty'), t('shift.emptyMeta')]] as ShiftRow[]).map(([time, what, meta]) => {
                  const [said, detail] = speak(what, meta, t);
                  return <li key={`${time}-${what}`}><time>{time}</time><span>{said}</span><small>{detail}</small></li>;
                })}
              </ol>
              <p className="console-foot"><span className="dot" /> {sim ? t('shift.sim') : t('shift.live')}</p>
            </div>
          </div>
        </section>
        <section id="foreman" className="section wrap center">
          <h2 className="h2">{t('fore.h')}</h2>
          <p className="lead narrow">{t('fore.p')}</p>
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
            {(['1', '2', '3', '4'] as const).map((n, i) => (
              <div key={n} className={`duty duty-${['tl', 'tr', 'bl', 'br'][i]}`}>
                <span className="duty-art"><IsoArt model={(['hourglass', 'coins', 'ramp', 'report'] as const)[i]} box={56} /></span>
                <span><strong>{t(`duty.${n}` as Key)}</strong><small>{t(`duty.${n}n` as Key)}</small></span>
              </div>
            ))}
          </div>
        </section>
        <section className="section wrap split">
          <div>
            <h2 className="h2">{t('adv.h')}</h2>
            <p className="lead">{t('adv.p')}</p>
            <div className="adv-art"><IsoArt model="gpu" box={380} /></div>
          </div>
          <div className="accordion">
            {(['1', '2', '3', '4'] as const).map((n, i) => (
              <details key={n} name="advantage" open={i === 0}>
                <summary>{t(`adv.${n}.t` as Key)}</summary>
                <p>{t(`adv.${n}.b` as Key)}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="section wrap">
          <h2 className="h2 center">{t('rec.h')}</h2>
          <div className="receipt-row">
            <div className="receipt">
              <p className="eyebrow">{t('rec.eye')}</p>
              <p className="receipt-id">{latest ? `#${fmt(latest.id)}` : '—'}</p>
              {latest ? (
                <dl>
                  <div><dt>{t('rec.pool')}</dt><dd>{fmt(latest.reward, 4)}</dd></div>
                  <div><dt>{t('rec.hype')}</dt><dd>{fmt(latest.native, 4)}</dd></div>
                  <div><dt>{t('rec.power')}</dt><dd>{fmt(latest.power, 2)}</dd></div>
                  <div><dt>{t('rec.keeper')}</dt><dd><span className="mono">{latest.keeper ? short(latest.keeper) : '—'}</span></dd></div>
                  <div><dt>{t('rec.settled')}</dt><dd>{new Date(latest.endTime).toUTCString().slice(5, 25)}</dd></div>
                  <div><dt>{t('rec.tx')}</dt><dd>{latest.tx ? <a href={`${ELYSIUM.blockExplorers.default.url}/tx/${latest.tx}`} className="mono">{short(latest.tx)}</a> : '—'}</dd></div>
                </dl>
              ) : <p className="muted">{t('rec.empty')}</p>}
              <a href="/app/treasury" className="link-arrow">{t('rec.all')}</a>
            </div>
            <div className="tax-card">
              <p className="eyebrow">{t('tax.eye')}</p>
              <div className="tax-bar" role="img" aria-label={t('tax.eye')}>
                {TAX.map((item) => <span key={item.label} style={{ flexGrow: item.pct }} />)}
              </div>
              <ul className="tax-list">
                {TAX.map((item) => (
                  <li key={item.label}><span>{TAX_KEY[item.label] ? t(TAX_KEY[item.label]) : item.label}</span><b>{item.pct}%</b></li>
                ))}
              </ul>
              <p className="muted">{t('tax.note')}</p>
              <div className="tax-art"><IsoArt model="pie" box={170} /></div>
            </div>
          </div>
        </section>
        <section className="journey">
          <div className="wrap">
            <p className="eyebrow center on-dark">{t('journey.eye')}</p>
            <h2 className="h2 center on-dark">{t('journey.h')}</h2>
            <ol className="journey-grid">
              {(['1', '2', '3', '4'] as const).map((n) => (
                <li key={n}>
                  <span className="pixel-tag">0{n}</span>
                  <h3>{t(`j.${n}` as Key)}</h3>
                  <p className="q">{t(`j.${n}q` as Key)}</p>
                  <p>{t(`j.${n}a` as Key)}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section className="section wrap">
          <h2 className="h2 center">{t('out.h')}</h2>
          <div className="grid-4 outcomes">
            {([EpochIcon, ClaimsIcon, RampIcon, AuditIcon] as const).map((Icon, i) => {
              const n = String(i + 1) as '1' | '2' | '3' | '4';
              return (
                <article key={n}>
                  <Icon />
                  <h3>{t(`out.${n}.t` as Key)}</h3>
                  <p>{t(`out.${n}.b` as Key)}</p>
                </article>
              );
            })}
          </div>
        </section>
        <section className="section wrap">
          <h2 className="h2">{t('res.h')}</h2>
          <div className="grid-3">
            {([
              ['1', 'book', '/docs#contract'],
              ['2', 'terminal', '/docs'],
              ['3', 'report', '/app/treasury'],
            ] as const).map(([n, model, href]) => (
              <a key={n} href={href} className="card resource">
                <span className="resource-art"><IsoArt model={model} box={190} /></span>
                <span className="pixel-tag">{t(`res.${n}.tag` as Key)}</span>
                <span className="resource-title">{t(`res.${n}.t` as Key)}</span>
              </a>
            ))}
          </div>
        </section>
        <section className="cta">
          <div className="wrap cta-grid">
            <div>
              <h2>{t('cta.h1')}<br />{t('cta.h2')}</h2>
              <a href="/app" className="btn-primary">{t('hero.cta')}<span className="btn-chip"><Arrow /></span></a>
            </div>
            <div className="cta-art"><IsoArt model="agent" box={280} /></div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
