'use client';

import { useState } from 'react';
import IsoArt from '@/components/IsoArt';
import { useMiner } from '@/components/dapp/MinerProvider';
import {
  DAY, RULES, activeLock, claimEpochs, emergencyExit, epochEstimate, fmt, lock, lockDay,
  poolFmt, powerShare, short, unlockedShare, withdraw,
} from '@/lib/chain';
import type { Network, Position } from '@/lib/chain';
import { simNetwork } from '@/lib/sim';
import { MINING_ADDRESS } from '@/lib/contracts';
import { MONTRA_TOKEN_URL } from '@/lib/site';
import quantum from '@/config/quantum-poc.json' with { type: 'json' };
import chains from '@/config/chains.json' with { type: 'json' };
import { useI18n } from '@/lib/i18n';

const activeChain = chains.chains[chains.active as keyof typeof chains.chains];
const NEXT_LOCK =
  'MINING_CONTRACT_Q' in activeChain.contracts ? activeChain.contracts.MINING_CONTRACT_Q : '';

const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const nvda = (x: number) => poolFmt(x);
const utc = (t: number) => new Date(t).toUTCString().slice(5, 25);

export default function MinePage() {
  const { t } = useI18n();
  const { address, pos, net: realNet, live, now, busy, receipt, connect } = useMiner();
  // Sim numbers only exist before the contract is deployed. Once live, a
  // failed RPC read must render honest blanks — never fake epochs.
  const sim = !MINING_ADDRESS;
  const net = realNet ?? (sim ? simNetwork(now || Date.now()) : null);

  if (!address || !pos || !now) {
    return (
      <main className="wrap app-main">
        <section className="gate">
          <IsoArt model="agent" box={150} />
          <h1>{t('gate.h')}</h1>
          <p>{t('gate.p')}</p>
          <button type="button" className="btn-solid" onClick={connect} disabled={!!busy}>
            {busy ? t('app.connecting') : t('app.connect')}
          </button>
        </section>
        <dl className="kpis">
          {[
            { label: t('stat.locked'), value: net ? (net.totalStaked >= 1e6 ? `${fmt(net.totalStaked / 1e6, 2)}M` : fmt(net.totalStaked, 2)) : '—' },
            { label: t('stat.miners'), value: net ? fmt(net.miners) : '—' },
            { label: t('stat.epochs'), value: net?.settled == null ? '—' : fmt(net.settled) },
            { label: t('stat.pool'), value: net ? poolFmt(net.pendingReward) : '—' },
          ].map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
        {sim && <p className="sim-tag">{t('gate.sim')}</p>}
        {!sim && !net && <p className="sim-tag">{t('gate.rpc')}</p>}
        <BurnLine burned={live?.burned} supply={live?.supply} />
        <FeesArriving />
        <VaultFrame />
      </main>
    );
  }

  const day = lockDay(pos, now);
  const share = powerShare(pos);
  const pending = pos.pending.reduce((s, x) => s + x.reward, 0);
  const left = net ? Math.max(0, net.nextSettle - now) : 0;

  return (
    <main className="wrap app-main">
      <div className="app-title">
        <div>
          <h1>{t('shiftTitle')}</h1>
          <p>{activeLock(pos) ? t('shiftDay', { day, pct: pct(share) }) : t('shiftEmpty')}</p>
        </div>
        <p className="epoch-pill" aria-live="off">
          <span className="dot" /> {t('epochIn', { epoch: net ? fmt(net.epoch) : '—' })}{' '}
          <b className="mono">{String(Math.floor(left / 60000)).padStart(2, '0')}:{String(Math.floor(left / 1000) % 60).padStart(2, '0')}</b>
        </p>
      </div>

      <BurnLine burned={live?.burned} supply={live?.supply} />
      <dl className="kpis">
        <div><dt>{t('k.locked')}</dt><dd>{fmt(activeLock(pos), 2)} <small>DeepFi</small></dd></div>
        <div><dt>{t('k.power')}</dt><dd>{fmt(pos.power, 2)} <small>{pct(share)}</small></dd></div>
        <div><dt>{t('k.pending')}</dt><dd>{nvda(pending)} <small>wNVDAx</small></dd></div>
        <div><dt>{t('k.epoch')}</dt><dd>{net ? <>{nvda(epochEstimate(pos, net))} <small>wNVDAx</small></> : '—'}</dd></div>
      </dl>

      <FeesArriving />

      <div className="app-grid">
        <div className="app-col">
          <LockCard pos={pos} net={net} now={now} />
          <RampCard pos={pos} now={now} />
          <ExitCard pos={pos} now={now} />
        </div>
        <div className="app-col">
          <ClaimCard pos={pos} pending={pending} />
          <VaultFrame />
          <ForemanCard pos={pos} net={net} now={now} pending={pending} left={left} />
        </div>
      </div>

      <div className="tx-toast" role="status">
        {busy && <p><span className="spinner" /> {t('toast.busy', { what: busy })}</p>}
        {receipt && (
          <p>
            <span className="dot" /> {receipt.text}
            {receipt.tx && <span className="mono"> · {short(receipt.tx)}</span>}
          </p>
        )}
      </div>
    </main>
  );
}

function LockCard({ pos, net, now }: { pos: Position; net: Network | null; now: number }) {
  const { t } = useI18n();
  const { busy, send } = useMiner();
  const [amt, setAmt] = useState('');
  const n = Number(amt.replace(/,/g, '')) || 0;
  const room = RULES.cap - activeLock(pos);
  const error = n < 0 ? t('lock.bad') : n > pos.wallet ? t('lock.overWallet') : n > room ? t('lock.overCap') : n > 0 && n < RULES.minLock ? t('lock.min', { n: fmt(RULES.minLock) }) : '';
  const topUp = activeLock(pos) > 0 && n > 0;
  const thisEpoch = net ? epochEstimate(pos, net, pos.locked + n) : 0;

  return (
    <section className="panel" aria-labelledby="lock-title">
      <div className="panel-head">
        <div>
          <h2 id="lock-title">{activeLock(pos) ? t('lock.top') : t('lock.h')}</h2>
          <p>{t('lock.p')}</p>
        </div>
        <IsoArt model="lock" box={72} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!n || error) return;
          send('Approve and lock', `Locked ${fmt(n)} DeepFi`, () => lock(n)).then(() => setAmt(''));
        }}
      >
        <label htmlFor="lock-amt" className="field-label">{t('lock.amount')}</label>
        <div className="amount">
          <input id="lock-amt" inputMode="decimal" autoComplete="off" placeholder="0" value={amt} onChange={(e) => setAmt(e.target.value)} aria-describedby="lock-hint lock-error" />
          <button type="button" onClick={() => setAmt(String(Math.max(0, Math.min(pos.wallet, room))))}>{t('lock.max')}</button>
          <span>DeepFi</span>
        </div>
        <p id="lock-hint" className="hint">
          {t('lock.wallet', { n: fmt(pos.wallet), room: fmt(room) })}
          {pos.wallet < RULES.minLock && <> · <a className="link-arrow" href={MONTRA_TOKEN_URL} target="_blank" rel="noreferrer">{t('lock.get')}</a></>}
        </p>
        <p id="lock-error" className="field-error" role="alert">{error}</p>
        {topUp && (
          <p className="foreman-note warn">
            <b>Foreman:</b> a top-up restarts the ramp for your whole lock. Power drops from {pct(powerShare(pos))} to {pct(0.05)} and reaches full power {date(now + RULES.rampDays * DAY)}.
            {pos.pending.length > 0 && ` It also forfeits ${pos.pending.length} unclaimed epoch${pos.pending.length === 1 ? '' : 's'} — claim first.`}
          </p>
        )}
        <dl className="mini">
          <div><dt>This epoch at full power</dt><dd>≈ {nvda(thisEpoch)} wNVDAx</dd></div>
          <div><dt>Full power on</dt><dd>{n ? date(now + RULES.rampDays * DAY) : '—'}</dd></div>
        </dl>
        <button type="submit" className="btn-solid wide" disabled={!n || !!error || !!busy}>
          {busy === 'Approve and lock' ? t('app.confirm') : topUp ? t('lock.restart') : t('lock.submit')}
        </button>
      </form>
    </section>
  );
}

function RampCard({ pos, now }: { pos: Position; now: number }) {
  const { t } = useI18n();
  const x = (d: number) => 24 + (d / 31) * 284;
  const y = (s: number) => 112 - s * 88;
  const day = Math.min(31, lockDay(pos, now));

  return (
    <section className="panel" aria-labelledby="ramp-title">
      <div className="panel-head">
        <div>
          <h2 id="ramp-title">{t('ramp.h')}</h2>
          <p>{activeLock(pos) ? t('ramp.full', { when: date(pos.lockStart + RULES.rampDays * DAY) }) : t('ramp.start')}</p>
        </div>
        <IsoArt model="ramp" box={72} />
      </div>
      <svg viewBox="0 0 320 140" className="ramp-chart" role="img" aria-label={`Mining power ramps to 100% on day 21, then unlocks 10% a day until day 31. You are on day ${day}.`}>
        <rect x={x(21)} y={y(1) - 8} width={x(31) - x(21)} height={y(0) - y(1) + 8} className="ramp-unlock" />
        <text x={(x(21) + x(31)) / 2} y={y(1) + 22} textAnchor="middle" className="ramp-small">{t('ramp.unlock')}</text>
        <path d={`M${x(0)} ${y(1)} H${x(31)}`} className="ramp-grid" />
        <path d={`M${x(0)} ${y(0)} H${x(31)}`} className="ramp-axis" />
        <path d={`M${x(0)} ${y(0.05)} L${x(21)} ${y(1)} H${x(31)}`} className="ramp-line" />
        {[1, 21, 31].map((d) => (
          <text key={d} x={x(d)} y={y(0) + 18} textAnchor="middle" className="ramp-small">{t('ramp.day', { d })}</text>
        ))}
        <text x={x(0) - 6} y={y(1) + 4} textAnchor="end" className="ramp-small">100%</text>
        {day > 0 && (() => {
          // Contract ramp: 5% at lock, +95% linear to 100% at 21 days.
          const rampShare = day >= RULES.rampDays ? 1 : 0.05 + (0.95 * day) / RULES.rampDays;
          return (
          <g>
            <path d={`M${x(day)} ${y(0)} V${y(rampShare)}`} className="ramp-now-line" />
            <rect x={x(day) - 5} y={y(rampShare) - 5} width="10" height="10" className="ramp-now" />
            <text x={x(day)} y={y(rampShare) - 12} textAnchor="middle" className="ramp-label">{t('ramp.today')}</text>
          </g>
          );
        })()}
      </svg>
    </section>
  );
}

function ExitCard({ pos, now }: { pos: Position; now: number }) {
  const { t } = useI18n();
  const { busy, send } = useMiner();
  const free = pos.unlocked;
  const opens = pos.lockStart + RULES.rampDays * DAY;
  const keep = activeLock(pos) * (1 - RULES.exitPenalty);
  if (!activeLock(pos)) return null;

  return (
    <section className="panel" aria-labelledby="exit-title">
      <h2 id="exit-title">{t('exit.h')}</h2>
      {unlockedShare(pos, now) > 0 ? (
        <>
          <div className="row-between">
            <p>{t('exit.ready', { n: fmt(free) })}</p>
            <button type="button" className="btn-line" disabled={!free || !!busy} onClick={() => send('Withdraw', `Withdrew ${fmt(free)} DeepFi`, () => withdraw())}>
              {t('exit.go')}
            </button>
          </div>
          {free >= activeLock(pos) && pos.pending.length > 0 && (
            <p className="foreman-note warn">
              <b>Foreman:</b> {t('exit.warn', { n: pos.pending.length })}
            </p>
          )}
        </>
      ) : (
        <p className="muted">{t('exit.wait', { when: date(opens) })}</p>
      )}
      <details className="danger-zone">
        <summary>{t('exit.em')}</summary>
        <p>{t('exit.take', { keep: fmt(keep), lose: fmt(activeLock(pos) - keep) })}</p>
        <button type="button" className="btn-danger" disabled={!!busy} onClick={() => send('Emergency exit', `Exited with ${fmt(keep)} DeepFi`, () => emergencyExit())}>
          {t('exit.pen')}
        </button>
      </details>
    </section>
  );
}

function ClaimCard({ pos, pending }: { pos: Position; pending: number }) {
  const { t } = useI18n();
  const { busy, send } = useMiner();
  const list = [...pos.pending].reverse();

  return (
    <section className="panel" aria-labelledby="claim-title">
      <div className="panel-head">
        <div>
          <h2 id="claim-title">{t('claim.h')}</h2>
          <p>{t('claim.done', { n: fmt(pos.claimedReward, 4) })}</p>
        </div>
        <IsoArt model="coins" box={72} />
      </div>
      <p className="claim-total">
        {nvda(pending)} <small>{list.length === 1 ? t('claim.one') : t('claim.from', { n: list.length })}</small>
      </p>
      {list.length > 0 ? (
        <ol className="epoch-list" aria-label="Unclaimed epochs">
          {list.map((e) => (
            <li key={e.epoch}>
              <span>Epoch #{fmt(e.epoch)}</span>
              <span className="mono">{nvda(e.reward)} wNVDAx</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{t('claim.empty')}</p>
      )}
      {list.length > 1 && <p className="foreman-note"><b>Foreman:</b> bundled into 1 transaction instead of {list.length}.</p>}
      <button type="button" className="btn-solid wide" disabled={!list.length || !!busy} onClick={() => send('Claim', `Claimed ${nvda(pending)} wNVDAx`, () => claimEpochs(list.map((e) => e.epoch)))}>
        {busy === 'Claim' ? t('app.confirm') : list.length === 1 ? t('claim.go1') : t('claim.go', { n: list.length })}
      </button>
    </section>
  );
}

function VaultFrame() {
  const { t } = useI18n();
  const paid = [quantum.proof.amount, ...quantum.hardened.releases.map((r) => r.amount)].join(', ');
  const steps = [
    [t('vault.s1'), t('vault.s1t'), t('vault.s1b')],
    [t('vault.s2'), t('vault.s2t'), t('vault.s2b')],
    [t('vault.s3'), t('vault.s3t'), t('vault.s3b')],
    [t('vault.s4'), t('vault.s4t'), t('vault.s4b', { paid })],
  ];
  return (
    <section className="panel" aria-labelledby="vault-frame-title">
      <div className="panel-head">
        <div>
          <h2 id="vault-frame-title">{t('vault.h')}</h2>
          <p>{t('vault.p')}</p>
        </div>
      </div>
      <ol className="frame-steps">
        {steps.map(([state, title, body], i) => (
          <li key={title}>
            <span className="eyebrow">{state}</span>
            <b>{title}</b>
            <p className="muted">{body}</p>
            {i === 2 && NEXT_LOCK && (
              <p className="muted"><a href={`${activeChain.explorer}/address/${NEXT_LOCK}`}>{short(NEXT_LOCK)}</a></p>
            )}
          </li>
        ))}
      </ol>
      <a className="btn-solid wide" href="/docs#quantum">{t('vault.btn')}</a>
      <p className="muted">{t('vault.note')} <a href="https://github.com/deepfielysium/Quantum-Horizon">Quantum Horizon</a>.</p>
    </section>
  );
}

function BurnLine({ burned, supply }: { burned?: number | null; supply?: number | null }) {
  const { t } = useI18n();
  if (burned == null) return null;
  const pct = supply ? (burned / supply) * 100 : null;
  return <p className="muted">{t('burn.line', { n: fmt(burned, 2), pct: pct == null ? '' : ` · ${fmt(pct, 2)}%` })}</p>;
}

function FeesArriving() {
  const { t } = useI18n();
  const { live } = useMiner();
  const rows = live?.inflows ?? null;
  const when = live?.at ? utc(live.at) : null;

  return (
    <section className="panel" aria-labelledby="arriving-title">
      <div className="panel-head">
        <div>
          <h2 id="arriving-title">{t('fees.h')}</h2>
          <p>
            {t('fees.p', { when: when ? t('fees.read', { when }) : '' })}
          </p>
        </div>
      </div>
      <dl className="mini">
        <div><dt>{t('fees.pool')}</dt><dd>{live?.pool == null ? '—' : <>{nvda(live.pool)} <small>wNVDAx</small></>}</dd></div>
      </dl>
      {!live ? (
        <p className="muted">{t('fees.reading')}</p>
      ) : rows && rows.length > 0 ? (
        <ol className="epoch-list" aria-label={t('fees.list')}>
          {rows.map((row) => (
            <li key={row.hash || `${row.asset}-${row.at}`}>
              <span>{row.at ? `${utc(row.at)} UTC` : t('fees.pending')}</span>
              <span className="mono">{nvda(row.value)} {row.asset}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">{rows ? t('fees.none') : t('fees.miss')}</p>
      )}
    </section>
  );
}

function ForemanCard({ pos, net, now, pending, left }: { pos: Position; net: Network | null; now: number; pending: number; left: number }) {
  const { t } = useI18n();
  const day = lockDay(pos, now);
  const locked = activeLock(pos) > 0;
  const notes = [
    t('fore.epoch', { epoch: net ? fmt(net.epoch) : '—', min: Math.ceil(left / 60000) }),
    pos.pending.length > 1
      ? t('fore.bundle', { n: pos.pending.length, amt: nvda(pending) })
      : t('fore.caught'),
    !locked
      ? t('fore.none')
      : day < RULES.rampDays
        ? t('fore.day', { day, when: date(pos.lockStart + (RULES.rampDays - 1) * DAY) })
        : t('fore.full'),
    locked && unlockedShare(pos, now) < 1
      ? t('fore.cost', { n: fmt(activeLock(pos) * RULES.exitPenalty), when: date(pos.lockStart + (RULES.rampDays + RULES.unlockDays) * DAY) })
      : '',
  ].filter(Boolean);

  return (
    <section className="panel foreman" aria-labelledby="foreman-title">
      <div className="foreman-head">
        <IsoArt model="agent" box={96} theme="dark" />
        <div>
          <span className="pixel-tag">Foreman</span>
          <h2 id="foreman-title">{t('fore.on')}</h2>
        </div>
      </div>
      <ol className="foreman-notes">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ol>
      <p className="console-foot">
        <span className="dot" /> {t('fore.sign')}
      </p>
    </section>
  );
}
