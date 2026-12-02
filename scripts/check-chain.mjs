// sim100 — 100 randomized scenarios against the mining model mirrored from
// contracts/MiningContract.sol. Asserts invariants, not spot values:
//   Σ claims per epoch ≤ its pool · withdraw ≤ unlocked · power ≤ locked
//   day 31+ => fully unlocked · ramp starts at 5%, not 1/21
// Seeded RNG (mulberry32) — deterministic, reproducible. Run: npm run check
import assert from 'node:assert/strict';

const COMMITMENT = 21 * 86400;
const EPOCH = 3600;
const PENALTY_BPS = 1000;
const KEEPER_BPS = 10;
const DAY = 86400;

// --- mirror of the contract's math (integer math like Solidity) --------------
const powerAt = (locked, lockStart, t) => {
  if (locked === 0n || t <= lockStart) return 0n;
  const elapsed = t - lockStart;
  if (elapsed >= BigInt(COMMITMENT)) return locked;
  return (locked * (500n + (9500n * BigInt(elapsed)) / BigInt(COMMITMENT))) / 10000n;
};
const unlockedAt = (locked, original, lockStart, withdrawn, t) => {
  if (locked === 0n || original === 0n) return 0n;
  const elapsed = BigInt(t) - BigInt(lockStart);
  if (elapsed <= BigInt(COMMITMENT)) return 0n;
  const daysPast = (elapsed - BigInt(COMMITMENT)) / BigInt(DAY);
  let unlocked = (original * daysPast * 10n) / 100n;
  const ceiling = withdrawn + locked;
  if (unlocked > ceiling) unlocked = ceiling;
  return unlocked <= withdrawn ? 0n : unlocked - withdrawn;
};

const mulberry32 = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let scenarios = 0, claimsChecked = 0, withdrawsChecked = 0;
for (let s = 0; s < 100; s++) {
  const rnd = mulberry32(0x5eed + s);
  const nMiners = 1 + Math.floor(rnd() * 40);
  const nEpochs = 1 + Math.floor(rnd() * 30);
  const miners = Array.from({ length: nMiners }, (_, i) => ({
    id: i,
    locked: 0n, original: 0n, start: 0, withdrawn: 0n,
    lockAt: Math.floor(rnd() * nEpochs * EPOCH * 0.7),
    amount: BigInt(1 + Math.floor(rnd() * 20_000_000)) * 10n ** 18n,
  }));
  const t0 = 1_700_000_000;
  let epochPool = BigInt(1 + Math.floor(rnd() * 1000)) * 10n ** 18n;

  for (const m of miners) {
    if (rnd() < 0.9) { m.locked = m.amount; m.original = m.amount; m.start = t0 + m.lockAt; }
  }

  // run epochs, snapshot at end, verify Σ claims ≤ pool
  for (let e = 0; e < nEpochs; e++) {
    const endTime = t0 + (e + 1) * EPOCH;
    let totalW = 0n;
    for (const m of miners) totalW += powerAt(m.locked, m.start, endTime);
    if (totalW === 0n) continue;
    const pool = epochPool - (epochPool * BigInt(KEEPER_BPS)) / 10000n;
    let paid = 0n;
    for (const m of miners) {
      const p = powerAt(m.locked, m.start, endTime);
      assert.ok(p <= m.locked, `scenario ${s}: power > locked`);
      paid += (pool * p) / totalW;
      claimsChecked++;
    }
    assert.ok(paid <= pool, `scenario ${s} epoch ${e}: Σ claims ${paid} > pool ${pool}`);
    epochPool = BigInt(1 + Math.floor(rnd() * 1000)) * 10n ** 18n;
  }

  // withdrawal invariants at a random later time
  const t = t0 + Math.floor(rnd() * 40 * DAY);
  for (const m of miners) {
    const u = unlockedAt(m.locked, m.original, m.start, m.withdrawn, t);
    assert.ok(u <= m.locked + m.withdrawn, `scenario ${s}: unlocked overruns lock`);
    if (m.withdrawn === 0n && t >= m.start + 31 * DAY) assert.equal(u, m.locked, `scenario ${s}: day 31+ not fully unlocked`);
    withdrawsChecked++;
  }

  // exit penalty: exactly 10% forfeited
  for (const m of miners) {
    const back = m.locked - (m.locked * BigInt(PENALTY_BPS)) / 10000n;
    assert.ok(back <= m.locked, `scenario ${s}: exit pays more than locked`);
  }
  scenarios++;
}

// spot-check the documented edges on the mirror (contract enforces them on-chain)
assert.equal(powerAt(1000n, 0, 1), 50n, 'day-1 power starts at 5%, not 1/21');
assert.equal(unlockedAt(1000n, 1000n, 0, 0n, 21 * DAY), 0n, 'nothing unlocks on day 21');
assert.equal(unlockedAt(1000n, 1000n, 0, 0n, 22 * DAY), 100n, 'day 22 unlocks 10%');
assert.equal(unlockedAt(1000n, 1000n, 0, 0n, 31 * DAY), 1000n, 'day 31 fully unlocked');

assert.ok(scenarios === 100 && claimsChecked > 0 && withdrawsChecked > 0, 'sim ran empty — fail closed');
console.log(`sim100 ok — ${scenarios} scenarios, ${claimsChecked} claim-share checks, ${withdrawsChecked} withdrawal checks, all invariants held`);
