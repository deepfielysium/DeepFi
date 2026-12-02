'use client';

import { useState } from 'react';
import IsoArt from '@/components/IsoArt';
import { useMiner } from '@/components/dapp/MinerProvider';
import { STATS } from '@/lib/site';
import {
  DAY, RULES, activeLock, claim, emergencyExit, epochReward, fmt, lock, lockDay, miningPower,
  nextEpochAt, powerShare, settledEpoch, short, unlockedShare, withdraw, withdrawable,
} from '@/lib/chain';
import type { Position } from '@/lib/chain';

const date = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const nvda = (x: number) => fmt(x, 4);

export default function MinePage() {
  const { address, pos, now, busy, receipt, connect } = useMiner();

  if (!address || !pos || !now) {
    return (
      <main className="wrap app-main">
        <section className="gate">
          <IsoArt model="agent" box={150} />
          <h1>Start your shift</h1>
          <p>Connect a wallet on Elysium to lock $DeepFi, watch your mining power ramp and claim NVDA every hour.</p>
          <button type="button" className="btn-solid" onClick={connect} disabled={!!busy}>
            {busy ? 'Connecting…' : 'Connect wallet'}
          </button>
        </section>
        <dl className="kpis">
          {STATS.slice(0, 4).map((s) => (
            <div key={s.label}>
              <dt>{s.label}</dt>
              <dd>{s.value}</dd>
            </div>
          ))}
        </dl>
      </main>
    );
  }

  const day = lockDay(pos, now);
  const share = powerShare(pos, now);
  const pending = pos.pending.reduce((s, x) => s + x.nvda, 0);
  const left = Math.max(0, nextEpochAt(now) - now);

  return (
    <main className="wrap app-main">
      <div className="app-title">
        <div>
          <h1>Your shift</h1>
          <p>{activeLock(pos) ? `Day ${day} of your lock · power at ${pct(share)}` : 'Nothing locked yet'}</p>
        </div>
        <p className="epoch-pill" aria-live="off">
          <span className="dot" /> Epoch {fmt(settledEpoch(now) + 1)} settles in{' '}
          <b className="mono">{String(Math.floor(left / 60000)).padStart(2, '0')}:{String(Math.floor(left / 1000) % 60).padStart(2, '0')}</b>
        </p>
      </div>

      <dl className="kpis">
        <div><dt>Locked</dt><dd>{fmt(activeLock(pos))} <small>DeepFi</small></dd></div>
        <div><dt>Mining power</dt><dd>{fmt(miningPower(pos, now))} <small>{pct(share)}</small></dd></div>
        <div><dt>Pending rewards</dt><dd>{nvda(pending)} <small>NVDA</small></dd></div>
        <div><dt>Earning now</dt><dd>{nvda(epochReward(pos, now) * 24)} <small>NVDA / day</small></dd></div>
      </dl>

      <div className="app-grid">
        <div className="app-col">
          <LockCard pos={pos} now={now} />
          <RampCard pos={pos} now={now} />
          <ExitCard pos={pos} now={now} />
        </div>
        <div className="app-col">
          <ClaimCard pos={pos} pending={pending} />
          <ForemanCard pos={pos} now={now} pending={pending} left={left} />
        </div>
      </div>

      <div className="tx-toast" role="status">
        {busy && <p><span className="spinner" /> {busy}: confirm in your wallet…</p>}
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

function LockCard({ pos, now }: { pos: Position; now: number }) {
  const { busy, send } = useMiner();
  const [amt, setAmt] = useState('');
  const n = Number(amt.replace(/,/g, '')) || 0;
  const room = RULES.cap - activeLock(pos);
  const error = n < 0 ? 'Enter a positive amount' : n > pos.wallet ? 'More than your wallet balance' : n > room ? 'Over the 20M per-wallet cap' : '';
  const topUp = activeLock(pos) > 0 && n > 0;
  const after = { ...pos, locked: pos.locked + n, lockStart: now - DAY * (RULES.rampDays + 1) };
  const fullDay = epochReward(after, now) * 24;

  return (
    <section className="panel" aria-labelledby="lock-title">
      <div className="panel-head">
        <div>
          <h2 id="lock-title">{activeLock(pos) ? 'Top up your lock' : 'Lock $DeepFi'}</h2>
          <p>Up to 20M per wallet. Power ramps to 100% over 21 days.</p>
        </div>
        <IsoArt model="lock" box={72} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!n || error) return;
          send('Approve and lock', `Locked ${fmt(n)} DeepFi`, (p, t) => lock(p, n, t)).then(() => setAmt(''));
        }}
      >
        <label htmlFor="lock-amt" className="field-label">Amount</label>
        <div className="amount">
          <input id="lock-amt" inputMode="decimal" autoComplete="off" placeholder="0" value={amt} onChange={(e) => setAmt(e.target.value)} aria-describedby="lock-hint lock-error" />
          <button type="button" onClick={() => setAmt(String(Math.max(0, Math.min(pos.wallet, room))))}>Max</button>
          <span>DeepFi</span>
        </div>
        <p id="lock-hint" className="hint">Wallet {fmt(pos.wallet)} · room under cap {fmt(room)}</p>
        <p id="lock-error" className="field-error" role="alert">{error}</p>
        {topUp && (
          <p className="foreman-note warn">
            <b>Foreman:</b> a top-up restarts the ramp for your whole lock. Power drops from {pct(powerShare(pos, now))} to {pct(1 / RULES.rampDays)} and climbs back by {date(now + (RULES.rampDays - 1) * DAY)}.
          </p>
        )}
        <dl className="mini">
          <div><dt>At full power</dt><dd>≈ {nvda(fullDay)} NVDA / day</dd></div>
          <div><dt>Full power on</dt><dd>{n ? date(now + (RULES.rampDays - 1) * DAY) : '—'}</dd></div>
        </dl>
        <button type="submit" className="btn-solid wide" disabled={!n || !!error || !!busy}>
          {busy === 'Approve and lock' ? 'Confirm in wallet…' : topUp ? 'Top up and restart ramp' : 'Approve and lock'}
        </button>
      </form>
    </section>
  );
}

function RampCard({ pos, now }: { pos: Position; now: number }) {
  const x = (d: number) => 24 + (d / 31) * 284;
  const y = (s: number) => 112 - s * 88;
  const day = Math.min(31, lockDay(pos, now));

  return (
    <section className="panel" aria-labelledby="ramp-title">
      <div className="panel-head">
        <div>
          <h2 id="ramp-title">Power ramp</h2>
          <p>{activeLock(pos) ? `Full power on ${date(pos.lockStart + (RULES.rampDays - 1) * DAY)}` : 'Lock $DeepFi to start the ramp'}</p>
        </div>
        <IsoArt model="ramp" box={72} />
      </div>
      <svg viewBox="0 0 320 140" className="ramp-chart" role="img" aria-label={`Mining power ramps to 100% on day 21, then unlocks 10% a day until day 31. You are on day ${day}.`}>
        <rect x={x(21)} y={y(1) - 8} width={x(31) - x(21)} height={y(0) - y(1) + 8} className="ramp-unlock" />
        <text x={(x(21) + x(31)) / 2} y={y(1) + 22} textAnchor="middle" className="ramp-small">unlock 10%/day</text>
        <path d={`M${x(0)} ${y(1)} H${x(31)}`} className="ramp-grid" />
        <path d={`M${x(0)} ${y(0)} H${x(31)}`} className="ramp-axis" />
        <path d={`M${x(0)} ${y(0)} L${x(21)} ${y(1)} H${x(31)}`} className="ramp-line" />
        {[1, 21, 31].map((d) => (
          <text key={d} x={x(d)} y={y(0) + 18} textAnchor="middle" className="ramp-small">day {d}</text>
        ))}
        <text x={x(0) - 6} y={y(1) + 4} textAnchor="end" className="ramp-small">100%</text>
        {day > 0 && (
          <g>
            <path d={`M${x(day)} ${y(0)} V${y(Math.min(1, day / 21))}`} className="ramp-now-line" />
            <rect x={x(day) - 5} y={y(Math.min(1, day / 21)) - 5} width="10" height="10" className="ramp-now" />
            <text x={x(day)} y={y(Math.min(1, day / 21)) - 12} textAnchor="middle" className="ramp-label">today</text>
          </g>
        )}
      </svg>
    </section>
  );
}

function ExitCard({ pos, now }: { pos: Position; now: number }) {
  const { busy, send } = useMiner();
  const free = withdrawable(pos, now);
  const opens = pos.lockStart + RULES.rampDays * DAY;
  const keep = activeLock(pos) * (1 - RULES.exitPenalty);
  if (!activeLock(pos)) return null;

  return (
    <section className="panel" aria-labelledby="exit-title">
      <h2 id="exit-title">Unlock and exit</h2>
      {unlockedShare(pos, now) > 0 ? (
        <div className="row-between">
          <p>{fmt(free)} DeepFi unlocked and ready to withdraw.</p>
          <button type="button" className="btn-line" disabled={!free || !!busy} onClick={() => send('Withdraw', `Withdrew ${fmt(free)} DeepFi`, withdraw)}>
            Withdraw
          </button>
        </div>
      ) : (
        <p className="muted">Unlock opens {date(opens)}, then 10% a day until {date(opens + RULES.unlockDays * DAY)}. No penalty on unlocked tokens.</p>
      )}
      <details className="danger-zone">
        <summary>Emergency exit</summary>
        <p>Take back {fmt(keep)} DeepFi now and forfeit {fmt(activeLock(pos) - keep)} DeepFi (10%). Your power and pending ramp are lost.</p>
        <button type="button" className="btn-danger" disabled={!!busy} onClick={() => send('Emergency exit', `Exited with ${fmt(keep)} DeepFi`, emergencyExit)}>
          Exit with 10% penalty
        </button>
      </details>
    </section>
  );
}

function ClaimCard({ pos, pending }: { pos: Position; pending: number }) {
  const { busy, send } = useMiner();
  const list = [...pos.pending].reverse();

  return (
    <section className="panel" aria-labelledby="claim-title">
      <div className="panel-head">
        <div>
          <h2 id="claim-title">Claim NVDA</h2>
          <p>{fmt(pos.claimed, 4)} NVDA claimed to date</p>
        </div>
        <IsoArt model="coins" box={72} />
      </div>
      <p className="claim-total">
        {nvda(pending)} <small>NVDA from {list.length} epoch{list.length === 1 ? '' : 's'}</small>
      </p>
      {list.length > 0 ? (
        <ol className="epoch-list" aria-label="Unclaimed epochs">
          {list.map((e) => (
            <li key={e.epoch}>
              <span>Epoch #{fmt(e.epoch)}</span>
              <span className="mono">{fmt(e.nvda, 5)} NVDA</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">All caught up. The next epoch adds to this list when it settles.</p>
      )}
      {list.length > 1 && <p className="foreman-note"><b>Foreman:</b> bundled into 1 transaction instead of {list.length}.</p>}
      <button type="button" className="btn-solid wide" disabled={!list.length || !!busy} onClick={() => send('Claim', `Claimed ${nvda(pending)} NVDA`, claim)}>
        {busy === 'Claim' ? 'Confirm in wallet…' : `Claim ${list.length} epoch${list.length === 1 ? '' : 's'}`}
      </button>
    </section>
  );
}

function ForemanCard({ pos, now, pending, left }: { pos: Position; now: number; pending: number; left: number }) {
  const day = lockDay(pos, now);
  const locked = activeLock(pos) > 0;
  const notes = [
    `Epoch ${fmt(settledEpoch(now) + 1)} settles in ${Math.ceil(left / 60000)} min. I call it and take the 0.1% keeper fee.`,
    pos.pending.length > 1
      ? `${pos.pending.length} epochs (${nvda(pending)} NVDA) are waiting. One bundled claim covers them all.`
      : 'Claims are up to date.',
    !locked
      ? 'You have nothing locked. Power starts at 4.8% on day 1.'
      : day < RULES.rampDays
        ? `Day ${day} of 21. Hold top-ups until ${date(pos.lockStart + (RULES.rampDays - 1) * DAY)} or the ramp restarts.`
        : 'Full power. A top-up now would restart your ramp.',
    locked && unlockedShare(pos, now) < 1
      ? `An emergency exit today costs ${fmt(activeLock(pos) * RULES.exitPenalty)} DeepFi. Waiting until ${date(pos.lockStart + (RULES.rampDays + RULES.unlockDays) * DAY)} costs nothing.`
      : '',
  ].filter(Boolean);

  return (
    <section className="panel foreman" aria-labelledby="foreman-title">
      <div className="foreman-head">
        <IsoArt model="agent" box={96} theme="dark" />
        <div>
          <span className="pixel-tag">Foreman</span>
          <h2 id="foreman-title">On shift for you</h2>
        </div>
      </div>
      <ol className="foreman-notes">
        {notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ol>
      <p className="console-foot">
        <span className="dot" /> Prepares transactions, never signs them
      </p>
    </section>
  );
}
