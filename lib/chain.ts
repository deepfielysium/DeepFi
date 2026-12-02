// shortcut: simulated chain state and transactions for the mainnet-style prototype; replace with viem reads/writes once the DeepFi contracts are deployed.

import registry from '../config/chains.json' with { type: 'json' };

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

export const RULES = {
  rampDays: 21, // power = locked × min(1, day / 21)
  unlockDays: 10, // after day 21, 10% unlocks per day
  cap: 20_000_000, // max $DeepFi locked per wallet
  exitPenalty: 0.1,
  epochPool: 0.264, // NVDA paid per hourly epoch, network-wide
  networkPower: 141_800_000, // total mining power of everyone else
};

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
// Epoch 1,602 settled at this hour; later epoch ids are counted from it.
const BASE_EPOCH = 1602;
const BASE_TIME = Date.UTC(2026, 10, 26, 14);

export type Pending = { epoch: number; nvda: number };
export type Position = {
  wallet: number; // $DeepFi in the wallet
  locked: number; // $DeepFi in the mining contract
  lockStart: number; // ms, 0 when nothing is locked
  withdrawn: number; // unlocked $DeepFi already taken back
  claimed: number; // NVDA claimed to date
  pending: Pending[];
  lastEpoch: number; // last epoch accounted into `pending`
};

export const settledEpoch = (now: number) => BASE_EPOCH + Math.floor((now - BASE_TIME) / HOUR);
export const nextEpochAt = (now: number) => BASE_TIME + (Math.floor((now - BASE_TIME) / HOUR) + 1) * HOUR;

// Day 1 is the first 24 hours after locking.
export const lockDay = (p: Position, now: number) => (p.lockStart ? Math.floor((now - p.lockStart) / DAY) + 1 : 0);
export const powerShare = (p: Position, now: number) => Math.min(1, lockDay(p, now) / RULES.rampDays);
export const activeLock = (p: Position) => p.locked - p.withdrawn;
export const miningPower = (p: Position, now: number) => activeLock(p) * powerShare(p, now);

export function epochReward(p: Position, now: number) {
  const mine = miningPower(p, now);
  return mine ? (mine / (RULES.networkPower + mine)) * RULES.epochPool : 0;
}

// Share of the lock that can be withdrawn without penalty.
export function unlockedShare(p: Position, now: number) {
  if (!p.lockStart) return 0;
  const days = (now - p.lockStart) / DAY - RULES.rampDays;
  return Math.min(1, Math.max(0, Math.floor(days) / RULES.unlockDays));
}
export const withdrawable = (p: Position, now: number) => Math.max(0, p.locked * unlockedShare(p, now) - p.withdrawn);

// Adds every epoch settled since the last update to the pending list.
export function accrue(p: Position, now: number): Position {
  const settled = settledEpoch(now);
  if (settled <= p.lastEpoch) return p;
  const reward = epochReward(p, now);
  const fresh: Pending[] = [];
  for (let e = p.lastEpoch + 1; e <= settled && reward; e++) fresh.push({ epoch: e, nvda: reward });
  return { ...p, pending: [...p.pending, ...fresh], lastEpoch: settled };
}

export function lock(p: Position, amount: number, now: number): Position {
  // A top-up restarts the ramp for the whole position.
  return { ...p, wallet: p.wallet - amount, locked: p.locked + amount, lockStart: now };
}

export const claim = (p: Position): Position => ({
  ...p,
  claimed: p.claimed + p.pending.reduce((s, x) => s + x.nvda, 0),
  pending: [],
});

export function withdraw(p: Position, now: number): Position {
  const amount = withdrawable(p, now);
  const left = { ...p, wallet: p.wallet + amount, withdrawn: p.withdrawn + amount };
  return activeLock(left) > 0 ? left : { ...left, locked: 0, withdrawn: 0, lockStart: 0 };
}

export function emergencyExit(p: Position): Position {
  return { ...p, wallet: p.wallet + activeLock(p) * (1 - RULES.exitPenalty), locked: 0, withdrawn: 0, lockStart: 0 };
}

// A miner on day 14 of a 2.4M lock with nine unclaimed epochs.
export function samplePosition(now: number): Position {
  const p: Position = {
    wallet: 3_150_000,
    locked: 2_400_000,
    lockStart: now - 13.4 * DAY,
    withdrawn: 0,
    claimed: 1.842,
    pending: [],
    lastEpoch: settledEpoch(now) - 9,
  };
  return accrue(p, now);
}

export const SAMPLE_ADDRESS = '0x7a3c5e0b2d9f4a61c8e3b07d5f2a9e1c4b6d891c';

type Eip1193 = { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> };

// Uses the browser wallet when there is one, otherwise the sample miner.
export async function connectWallet(): Promise<string> {
  const eth = (globalThis as { ethereum?: Eip1193 }).ethereum;
  if (!eth) return SAMPLE_ADDRESS;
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
  return account;
}

export const fakeTx = () => '0x' + Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
export const short = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;
export const fmt = (n: number, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
