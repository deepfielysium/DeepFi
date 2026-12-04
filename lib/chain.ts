// Real chain layer for DeepFi on Elysium. Every number on screen is a contract
// read — if nothing is deployed for the active chain, screens render their
// honest empty state. config/chains.json is the chain registry.

import { ethers } from 'ethers';
import registry from '../config/chains.json' with { type: 'json' };
import { mining, token, provider, signerContracts, MINING_ADDRESS, TOKEN_ADDRESS, DEPLOY_BLOCK } from './contracts';

const active = registry.chains[registry.active as keyof typeof registry.chains];
export const CHAIN = { id: active.chainId, name: active.name };

// viem/wallet-compatible chain object derived from the registry (Privy config, wallet_addEthereumChain).
export const ELYSIUM = {
  id: active.chainId,
  name: active.name,
  nativeCurrency: active.nativeCurrency,
  rpcUrls: { default: { http: active.rpc } },
  blockExplorers: { default: { name: active.name, url: active.explorer } },
} as const;

// Protocol constants mirrored from contracts/MiningContract.sol — display use
// only; the contract is the source of truth and enforces them on-chain.
export const RULES = {
  rampDays: 21,
  unlockDays: 10,
  cap: 20_000_000,
  minLock: 1_000,
  exitPenalty: 0.1,
  epochHours: 1,
  keeperFee: 0.001,
};

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export type Pending = { epoch: number; reward: number; native: number; deepfi: number };
export type Position = {
  wallet: number;      // DeepFi balance
  locked: number;      // lockedAmount
  lockStart: number;   // ms, 0 when nothing is locked
  withdrawn: number;   // unlockedWithdrawn
  unlocked: number;    // withdrawable right now
  power: number;       // current mining power
  pending: Pending[];  // finalized, unclaimed epochs with a share
  claimedReward: number;
  claimedNative: number;
  claimedDeepfi: number;
};
export type Network = {
  epoch: number;           // current (unfinalized) epoch
  epochStart: number;      // ms
  nextSettle: number;      // ms when advanceEpoch unlocks
  totalPower: number;
  totalStaked: number;
  miners: number;
  pendingReward: number;   // wNVDAx accumulating this epoch
  pendingNative: number;   // HYPE accumulating this epoch
  pendingDeepfi: number;
  settled: number | null;  // FINALIZED epoch count — skipped epochs don't emit EpochAdvanced
};

const num = (x: bigint | number) => Number(ethers.formatEther(x));

// Buybacks are transfers to the dead address. Its balance is the burned supply.
// The token's first logs are before the mining deploy block, so a scan that
// starts at DEPLOY_BLOCK would hide the earlier burn.
export const DEAD = '0x000000000000000000000000000000000000dEaD';
const TOKEN_LOG_BLOCK = 15_550_000;

export type BurnReceipt = { hash: string; amount: number; at: number | null; block: number };
export type BurnSupply = { burned: number; supply: number; receipts: BurnReceipt[] };

export async function fetchBurned(): Promise<BurnSupply | null> {
  if (!token || !provider) return null;
  const tk = token;
  const [bal, supply] = await Promise.all([tk.balanceOf(DEAD), tk.totalSupply()]);
  let receipts: BurnReceipt[] = [];
  try {
    const logs = await tk.queryFilter(tk.filters.Transfer(null, DEAD), TOKEN_LOG_BLOCK);
    const rows = logs.map((ev) => {
      const log = ev as ethers.EventLog;
      return { hash: log.transactionHash, amount: num(log.args.value as bigint), block: log.blockNumber, at: null as number | null };
    }).sort((a, b) => b.block - a.block).slice(0, 8);
    const stamps = await Promise.all(rows.map((r) => provider.getBlock(r.block).catch(() => null)));
    receipts = rows.map((r, i) => ({ ...r, at: stamps[i] ? Number(stamps[i]!.timestamp) * 1000 : null }));
  } catch { /* the balance above is the total even when log history is capped */ }
  return { burned: num(bal), supply: num(supply), receipts };
}

export async function fetchNetwork(): Promise<Network | null> {
  if (!mining) return null;
  const [epoch, epochStart, staked, miners, pR, pN, pD, power] = await Promise.all([
    mining.currentEpoch(), mining.currentEpochStartTime(), mining.totalStaked(), mining.minersCount(),
    mining.pendingRewardPool(), mining.pendingNativePool(), mining.pendingDeepfiPool(), mining.computeTotalMiningPower(),
  ]);
  let settled: number | null = null;
  try {
    settled = (await mining.queryFilter(mining.filters.EpochAdvanced(), DEPLOY_BLOCK)).length;
  } catch { /* log range may outgrow the RPC cap — null is honest, epoch-1 would lie */ }
  const start = Number(epochStart) * 1000;
  return {
    epoch: Number(epoch),
    epochStart: start,
    nextSettle: start + RULES.epochHours * HOUR,
    totalPower: num(power),
    totalStaked: num(staked),
    miners: Number(miners),
    pendingReward: num(pR),
    pendingNative: num(pN),
    pendingDeepfi: num(pD),
    settled,
  };
}

export async function fetchPosition(address: string, net?: Network | null): Promise<Position | null> {
  if (!mining || !token) return null;
  const mc = mining, tk = token; // local consts — closures can't narrow imported bindings
  const n = net ?? (await fetchNetwork());
  const [m, unlocked, power, bal] = await Promise.all([
    mc.miners(address), mc.unlockedAmount(address), mc.getMiningPower(address), tk.balanceOf(address),
  ]);

  // Claimed events serve double duty: lifetime totals AND the authoritative
  // set of settled epochs — saves a per-epoch epochClaimed call below.
  const claimedSet = new Set<number>();
  let claimedReward = 0, claimedNative = 0, claimedDeepfi = 0, claimedKnown = false;
  try {
    const events = await mc.queryFilter(mc.filters.Claimed(address), DEPLOY_BLOCK);
    for (const ev of events) {
      const a = (ev as ethers.EventLog).args;
      claimedSet.add(Number(a[1]));
      claimedNative += num(a[2]); claimedDeepfi += num(a[3]); claimedReward += num(a[4]);
    }
    claimedKnown = true;
  } catch { /* logs may be range-capped on some RPCs — fall back to epochClaimed */ }

  const pending: Pending[] = [];
  if (n && m.lockedAmount > 0n && n.epoch > 1) {
    // Chunked parallel — epochs are hourly, so a serial loop degrades linearly
    // with chain age and stalls the 10s poll.
    const ids = Array.from({ length: n.epoch - 1 }, (_, i) => i + 1).filter((e) => !claimedSet.has(e));
    for (let i = 0; i < ids.length; i += 10) {
      const chunk = ids.slice(i, i + 10);
      const eps = await Promise.all(chunk.map(async (e) => {
        const [ep, claimed] = await Promise.all([
          mc.epochs(e),
          claimedKnown ? Promise.resolve(false) : mc.epochClaimed(e, address),
        ]);
        return { e, ep, claimed };
      }));
      const shares = await Promise.all(
        eps.filter(({ ep, claimed }) => !claimed && ep.finalized && ep.totalWeight > 0n)
          .map(async ({ e, ep }) => ({ e, ep, share: await mc.getMiningPowerAt(address, ep.endTime) })),
      );
      for (const { e, ep, share } of shares) {
        if (share === 0n) continue;
        pending.push({
          epoch: e,
          reward: num((ep.rewardPool * share) / ep.totalWeight),
          native: num((ep.nativeRewardPool * share) / ep.totalWeight),
          deepfi: num((ep.deepfiRewardPool * share) / ep.totalWeight),
        });
      }
    }
  }

  return {
    wallet: num(bal),
    locked: num(m.lockedAmount),
    lockStart: Number(m.lockStartTime) * 1000,
    withdrawn: num(m.unlockedWithdrawn),
    unlocked: num(unlocked),
    power: num(power),
    pending,
    claimedReward,
    claimedNative,
    claimedDeepfi,
  };
}

// Estimated reward for the CURRENT epoch: share of the pools accumulating now.
// `power` defaults to the miner's live power — already counted in totalPower,
// so the denominator swaps it out, never adds it twice.
export function epochEstimate(pos: Position, net: Network, power = pos.power) {
  const w = net.totalPower - pos.power + power;
  return w > 0 ? (power / w) * net.pendingReward : 0;
}

// Display math on real on-chain fields (dates/share are derivations, not state).
export const activeLock = (p: Position) => p.locked;
export const lockDay = (p: Position, now: number) => (p.lockStart ? Math.floor((now - p.lockStart) / DAY) + 1 : 0);
export const powerShare = (p: Position) => (p.locked ? Math.min(1, p.power / p.locked) : 0);
export const unlockedShare = (p: Position, now: number) => {
  if (!p.lockStart) return 0;
  const days = (now - p.lockStart) / DAY - RULES.rampDays;
  return Math.min(1, Math.max(0, Math.floor(days) / RULES.unlockDays));
};

// --- writes -----------------------------------------------------------------

export async function lock(amount: number) {
  const c = await signerContracts();
  if (!c) throw new Error('wallet unavailable');
  const wei = ethers.parseEther(String(amount));
  const allowance: bigint = await c.token.allowance(await c.signer.getAddress(), MINING_ADDRESS);
  if (allowance < wei) {
    const ap = await c.token.approve(MINING_ADDRESS, wei);
    await ap.wait();
  }
  const tx = await c.mining.lock(wei);
  return tx.wait();
}

export async function claimEpochs(epochIds: number[]) {
  const c = await signerContracts();
  if (!c) throw new Error('wallet unavailable');
  const tx = await c.mining.claimBatch(epochIds);
  return tx.wait();
}

export async function withdraw() {
  const c = await signerContracts();
  if (!c) throw new Error('wallet unavailable');
  const tx = await c.mining.withdraw();
  return tx.wait();
}

export async function emergencyExit() {
  const c = await signerContracts();
  if (!c) throw new Error('wallet unavailable');
  const tx = await c.mining.emergencyExit();
  return tx.wait();
}

// --- wallet ------------------------------------------------------------------

export { MINING_ADDRESS, TOKEN_ADDRESS };

type Eip1193 = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };

export async function connectWallet(): Promise<string> {
  const eth = (globalThis as { ethereum?: Eip1193 }).ethereum;
  if (!eth) throw new Error('No wallet found');
  const [account] = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
  const chainId = '0x' + CHAIN.id.toString(16);
  try {
    await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (e) {
    if ((e as { code?: number }).code === 4902) {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [{ chainId, chainName: CHAIN.name, nativeCurrency: ELYSIUM.nativeCurrency, rpcUrls: ELYSIUM.rpcUrls.default.http, blockExplorerUrls: [ELYSIUM.blockExplorers.default.url] }],
      });
    }
  }
  // A rejected or ignored switch must not pass as a successful connect —
  // reads would hit the wrong chain and show a ghost position.
  const on = (await eth.request({ method: 'eth_chainId' })) as string;
  if (on !== chainId) throw new Error(`Switch your wallet to ${CHAIN.name} to mine`);
  return account;
}

export const short = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;
export const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
// A pool under 0.0001 disappears at 4 decimals. Show the cap-sized amount.
export const poolFmt = (n: number) => fmt(n, n > 0 && n < 0.0001 ? 8 : 4);
export const deployed = { mining: MINING_ADDRESS, token: TOKEN_ADDRESS };
export { provider };
