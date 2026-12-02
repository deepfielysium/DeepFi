// Self-check for the mining math in lib/chain.ts. Run: node scripts/check-chain.mjs
import assert from 'node:assert/strict';
import * as c from '../lib/chain.ts';

const t0 = Date.UTC(2026, 10, 26, 14, 30);
const fresh = { wallet: 1000, locked: 0, lockStart: 0, withdrawn: 0, claimed: 0, pending: [], lastEpoch: c.settledEpoch(t0) };

let p = c.lock(fresh, 1000, t0);
assert.equal(c.lockDay(p, t0), 1);
assert.equal(c.powerShare(p, t0), 1 / 21);
assert.equal(c.powerShare(p, t0 + 30 * c.DAY), 1);

// Three hours later, three epochs are pending; claiming empties them.
p = c.accrue(p, t0 + 3 * c.HOUR);
assert.equal(p.pending.length, 3);
p = c.claim(p);
assert.equal(p.pending.length, 0);
assert.ok(p.claimed > 0);

// Nothing unlocks before day 22, 10% per day after, all of it by day 31.
assert.equal(c.withdrawable(p, t0 + 21.5 * c.DAY), 0);
assert.equal(c.withdrawable(p, t0 + 22.5 * c.DAY), 100);
const out = c.withdraw(p, t0 + 40 * c.DAY);
assert.equal(out.wallet, 1000);
assert.equal(out.locked, 0);

// Emergency exit returns 90%.
assert.equal(c.emergencyExit(p).wallet, 900);

// A top-up restarts the ramp.
assert.equal(c.lockDay(c.lock(p, 0, t0 + 10 * c.DAY), t0 + 10 * c.DAY), 1);

console.log('chain math ok');
