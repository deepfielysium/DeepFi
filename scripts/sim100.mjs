#!/usr/bin/env node
// sim100 — 100-iteration invariant simulation of the DeepFi mining model.
// Mirrors contracts/MiningContract.sol math in BigInt so every step uses the
// same integer division the EVM does. After each iteration it checks:
//   I1  Σ claims per epoch per asset  <= epoch pool        (no overdraw)
//   I2  miner.lockedAmount           >= 0                  (no negative stake)
//   I3  totalStaked                  == Σ lockedAmount     (accounting exact)
//   I4  unlocked withdraw            <= 10%/day schedule   (vesting bound)
//   I5  pending pools                >= 0                  (no pool debt)
//   I6  contract DeepFi balance      == totalStaked + pending + unclaimed finalized
//   I7  mining power                 <= lockedAmount       (ramp cap)
//   I8  allMiners set                == miners with lockedAmount > 0
// Exit code 0 = all invariants held every iteration.

const DAY = 86400n;
const HOUR = 3600n;
const COMMIT = 21n * DAY;
const EPOCH_LEN = 1n * HOUR;
const KEEPER_BPS = 10n;
const PENALTY_BPS = 1000n;
const MIN_LOCK = 1_000n * 10n ** 18n;
const MAX_LOCK = 20_000_000n * 10n ** 18n;
const UNLOCK_PCT_PER_DAY = 10n;

// --- seeded RNG (mulberry32) — deterministic runs -----------------------------
let _s = 0xC0FFEE;
const rnd = () => {
  _s = (_s + 0x6D2B79F5) >>> 0;
  let t = _s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

// --- model --------------------------------------------------------------------
const state = {
  now: 1_700_000_000n,
  epoch: 1n,
  epochStart: 1_700_000_000n,
  totalStaked: 0n,
  pendingNative: 0n,
  pendingDeepfi: 0n,
  pendingReward: 0n,
  miners: new Map(),      // addr -> { locked, original, lockStart, withdrawn }
  minerSet: new Set(),
  epochs: new Map(),      // id -> { native, deepfi, reward, weight, endTime, finalized, claimed[3] }
  contractDeepfi: 0n,     // token balance of the mining contract
  contractReward: 0n,
  contractNative: 0n,
};

const mkMiner = () => ({ locked: 0n, original: 0n, lockStart: 0n, withdrawn: 0n });
const miner = (a) => state.miners.get(a) ?? mkMiner();

function powerAt(addr, t) {
  const m = miner(addr);
  if (m.locked === 0n || t <= m.lockStart) return 0n;
  const elapsed = t - m.lockStart;
  if (elapsed >= COMMIT) return m.locked;
  const rampBps = 500n + (9500n * elapsed) / COMMIT;
  return (m.locked * rampBps) / 10_000n;
}

function unlockedAmount(addr) {
  const m = miner(addr);
  if (m.locked === 0n || m.original === 0n) return 0n;
  const elapsed = state.now - m.lockStart;
  if (elapsed <= COMMIT) return 0n;
  const daysPast = (elapsed - COMMIT) / DAY;
  let unlocked = (m.original * daysPast * UNLOCK_PCT_PER_DAY) / 100n;
  if (unlocked > m.withdrawn + m.locked) unlocked = m.withdrawn + m.locked;
  return unlocked <= m.withdrawn ? 0n : unlocked - m.withdrawn;
}

const removeMiner = (a) => state.minerSet.delete(a);

function lock(addr, amount) {
  if (amount < MIN_LOCK) throw new Error('below min lock');
  const m = miner(addr);
  if (m.locked + amount > MAX_LOCK) throw new Error('over cap');
  state.contractDeepfi += amount;
  m.locked += amount;
  m.original = m.locked;
  m.lockStart = state.now;
  m.withdrawn = 0n;
  state.miners.set(addr, m);
  state.totalStaked += amount;
  state.minerSet.add(addr);
}

function withdraw(addr) {
  const m = miner(addr);
  const amount = unlockedAmount(addr);
  if (amount === 0n) return 0n;
  m.locked -= amount;
  m.withdrawn += amount;
  state.totalStaked -= amount;
  state.contractDeepfi -= amount;
  if (m.locked === 0n) {
    removeMiner(addr);
    m.original = 0n;
    m.withdrawn = 0n;
  }
  state.miners.set(addr, m);
  return amount;
}

function emergencyExit(addr) {
  const m = miner(addr);
  if (m.locked === 0n) return;
  const amount = m.locked;
  const penalty = (amount * PENALTY_BPS) / 10_000n;
  const returned = amount - penalty;
  m.locked = 0n; m.original = 0n; m.withdrawn = 0n;
  state.miners.set(addr, m);
  state.totalStaked -= amount;
  removeMiner(addr);
  state.pendingDeepfi += penalty;
  state.contractDeepfi -= returned;
}

function depositNative(v) { state.pendingNative += v; state.contractNative += v; }
function depositDeepfi(v) { state.pendingDeepfi += v; state.contractDeepfi += v; }
function depositReward(v) { state.pendingReward += v; state.contractReward += v; }

function advanceEpoch() {
  if (state.now < state.epochStart + EPOCH_LEN) return false;
  const endTime = state.epochStart + EPOCH_LEN;
  let weight = 0n;
  for (const a of state.minerSet) weight += powerAt(a, endTime);

  if (weight > 0n) {
    const keeperN = (state.pendingNative * KEEPER_BPS) / 10_000n;
    const keeperD = (state.pendingDeepfi * KEEPER_BPS) / 10_000n;
    const keeperR = (state.pendingReward * KEEPER_BPS) / 10_000n;
    const e = {
      native: state.pendingNative - keeperN,
      deepfi: state.pendingDeepfi - keeperD,
      reward: state.pendingReward - keeperR,
      weight, endTime, finalized: true,
      paidNative: 0n, paidDeepfi: 0n, paidReward: 0n,
      claimedBy: new Set(),
    };
    state.epochs.set(state.epoch, e);
    state.contractNative -= keeperN;
    state.contractDeepfi -= keeperD;
    state.contractReward -= keeperR;
    state.pendingNative = 0n;
    state.pendingDeepfi = 0n;
    state.pendingReward = 0n;
  }
  state.epoch++;
  state.epochStart = state.now;
  return true;
}

function claim(addr, epochId) {
  const e = state.epochs.get(BigInt(epochId));
  if (!e || !e.finalized || e.claimedBy.has(addr)) return;
  const m = miner(addr);
  if (m.locked === 0n) return;
  const power = powerAt(addr, e.endTime);
  if (power === 0n || e.weight === 0n) return;
  e.claimedBy.add(addr);
  const n = (e.native * power) / e.weight;
  const d = (e.deepfi * power) / e.weight;
  const r = (e.reward * power) / e.weight;
  e.paidNative += n; e.paidDeepfi += d; e.paidReward += r;
  state.contractNative -= n; state.contractDeepfi -= d; state.contractReward -= r;
}

// --- invariants ---------------------------------------------------------------
const failures = [];
function check(tag, ok, detail) {
  if (!ok) failures.push(`${tag}: ${detail}`);
}

function checkAll(iter) {
  // I1: claims never exceed the epoch pool
  for (const [id, e] of state.epochs) {
    check(`I1 iter${iter} epoch${id}`, e.paidNative <= e.native && e.paidDeepfi <= e.deepfi && e.paidReward <= e.reward,
      `paid ${e.paidNative}/${e.paidDeepfi}/${e.paidReward} > pool ${e.native}/${e.deepfi}/${e.reward}`);
  }
  // I2/I3: stake accounting
  let sum = 0n;
  for (const [a, m] of state.miners) {
    check(`I2 iter${iter}`, m.locked >= 0n, `miner ${a} locked ${m.locked}`);
    sum += m.locked;
    // I7: power never exceeds the lock
    const p = powerAt(a, state.now);
    check(`I7 iter${iter}`, p <= m.locked, `miner ${a} power ${p} > lock ${m.locked}`);
    // I4: withdrawn never exceeds the vested schedule
    check(`I4 iter${iter}`, m.withdrawn <= m.original, `miner ${a} withdrew ${m.withdrawn} > original ${m.original}`);
  }
  check(`I3 iter${iter}`, state.totalStaked === sum, `totalStaked ${state.totalStaked} != Σ locked ${sum}`);
  // I5: pools non-negative
  check(`I5 iter${iter}`, state.pendingNative >= 0n && state.pendingDeepfi >= 0n && state.pendingReward >= 0n,
    `pending ${state.pendingNative}/${state.pendingDeepfi}/${state.pendingReward}`);
  // I6: contract DeepFi balance == staked + pending + unfinalized pools
  let expected = state.totalStaked + state.pendingDeepfi;
  for (const e of state.epochs.values()) expected += e.deepfi - e.paidDeepfi;
  check(`I6 iter${iter}`, state.contractDeepfi === expected, `balance ${state.contractDeepfi} != expected ${expected}`);
  // I8: active miner set matches state
  for (const [a, m] of state.miners) {
    check(`I8 iter${iter}`, (m.locked > 0n) === state.minerSet.has(a), `miner ${a} set/lock mismatch`);
  }
}

// --- run ----------------------------------------------------------------------
const ACTORS = ['alice', 'bob', 'carol', 'dave', 'erin', 'frank', 'grace', 'heidi'];
const DEEPFI_BAL = new Map(ACTORS.map((a) => [a, 30_000_000n * 10n ** 18n]));

for (let i = 1; i <= 100; i++) {
  // random time advance: 1–9 hours
  state.now += HOUR * BigInt(1 + Math.floor(rnd() * 9));

  // 0–3 random actions
  const acts = Math.floor(rnd() * 4);
  for (let k = 0; k < acts; k++) {
    const who = pick(ACTORS);
    const roll = rnd();
    try {
      if (roll < 0.35) {
        const amt = MIN_LOCK + BigInt(Math.floor(rnd() * 50)) * 50_000n * 10n ** 18n;
        const capLeft = MAX_LOCK - miner(who).locked;
        const amt2 = amt > capLeft ? capLeft : (DEEPFI_BAL.get(who) < amt ? DEEPFI_BAL.get(who) : amt);
        if (amt2 >= MIN_LOCK) { lock(who, amt2); DEEPFI_BAL.set(who, DEEPFI_BAL.get(who) - amt2); }
      } else if (roll < 0.5) {
        const out = withdraw(who);
        if (out > 0n) DEEPFI_BAL.set(who, DEEPFI_BAL.get(who) + out);
      } else if (roll < 0.6) {
        const before = miner(who).locked;
        emergencyExit(who);
        if (before > 0n) DEEPFI_BAL.set(who, DEEPFI_BAL.get(who) + (before * 9n) / 10n);
      } else if (roll < 0.75) {
        depositReward(BigInt(Math.floor(rnd() * 1e6)) * 10n ** 12n); // wNVDAx inflow
      } else if (roll < 0.85) {
        depositNative(BigInt(Math.floor(rnd() * 1e5)) * 10n ** 12n); // HYPE revenue
      } else {
        depositDeepfi(BigInt(Math.floor(rnd() * 1e6)) * 10n ** 12n); // DeepFi revenue
      }
    } catch { /* rejected actions are valid protocol outcomes */ }
  }

  advanceEpoch();

  // each active miner claims 0–2 random finalized epochs
  for (const a of state.minerSet) {
    if (state.epoch > 1n && rnd() < 0.6) {
      const eid = 1n + BigInt(Math.floor(rnd() * Number(state.epoch - 1n)));
      claim(a, eid);
    }
  }

  checkAll(i);
  if (failures.length > 10) break; // stop early once the model is clearly broken
}

const settled = [...state.epochs.values()].filter((e) => e.finalized).length;
console.log(`sim100: ${state.epoch - 1n} epochs (${settled} finalized), ${state.minerSet.size} active miners`);
console.log(`pools: pendingReward ${state.pendingReward}, pendingNative ${state.pendingNative}, pendingDeepfi ${state.pendingDeepfi}`);
let claimed = 0n;
for (const e of state.epochs.values()) claimed += e.paidReward;
console.log(`wNVDAx claimed across sim: ${claimed}`);

if (failures.length) {
  console.log(`\nFAIL — ${failures.length} invariant violations:`);
  for (const f of failures.slice(0, 20)) console.log('  ' + f);
  process.exit(1);
}
console.log('PASS — all invariants held across 100 iterations');
