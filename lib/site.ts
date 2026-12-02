// Landing/treasury data — all fetched live from the mining contract.
// No sample figures: when the active chain has no deployment yet, every
// fetcher returns honest empties and pages render "pending deployment".

import { ethers } from 'ethers';
import { mining, provider, TOKEN_ADDRESS, REWARD_TOKEN_ADDRESS } from './contracts';
import { fetchNetwork, fmt } from './chain';

export const CONTRACT_ADDRESS = TOKEN_ADDRESS ?? '';
export const REWARD_ADDRESS = REWARD_TOKEN_ADDRESS ?? '';
// The token contract is deployed but not publicly launched — hide the CA
// button until NEXT_PUBLIC_TOKEN_LIVE=1 is set (flip on Railway at launch).
export const TOKEN_LIVE = process.env.NEXT_PUBLIC_TOKEN_LIVE === '1';
export const MONTRA_TOKEN_URL = TOKEN_ADDRESS ? `https://montramarkets.xyz/token/${TOKEN_ADDRESS}` : 'https://montramarkets.xyz';

const num = (x: bigint) => Number(ethers.formatEther(x));

export type Stat = { label: string; value: string };
export type EpochView = { id: number; reward: number; native: number; deepfi: number; power: number; endTime: number; tx: string; keeper: string };
export type ShiftRow = [string, string, string];

export async function fetchStats(): Promise<Stat[]> {
  const n = await fetchNetwork();
  if (!n || !mining) return [];
  let paid = 0;
  for (let e = 1; e < n.epoch; e++) paid += num((await mining.epochs(e)).rewardPool);
  return [
    { label: 'DeepFi locked', value: `${fmt(n.totalStaked / 1e6, 1)}M` },
    { label: 'Active miners', value: fmt(n.miners) },
    { label: 'Epochs settled', value: fmt(n.epoch - 1) },
    { label: 'wNVDAx paid to miners', value: fmt(paid, 3) },
    { label: 'wNVDAx pool live', value: fmt(n.pendingReward, 3) },
  ];
}

export async function fetchLatestEpoch(): Promise<EpochView | null> {
  const n = await fetchNetwork();
  if (!n || n.epoch < 2) return null;
  return fetchEpoch(n.epoch - 1);
}

export async function fetchEpoch(id: number): Promise<EpochView | null> {
  if (!mining) return null;
  const ep = await mining.epochs(id);
  if (!ep.finalized) return null;
  let tx = '', keeper = '';
  try {
    const evs = await mining.queryFilter(mining.filters.EpochAdvanced(id));
    const last = evs[evs.length - 1];
    if (last) {
      tx = (last as ethers.EventLog).transactionHash;
      keeper = (last as ethers.EventLog).args[5];
    }
  } catch { /* RPC log range caps — receipt still shows chain data */ }
  return {
    id,
    reward: num(ep.rewardPool),
    native: num(ep.nativeRewardPool),
    deepfi: num(ep.deepfiRewardPool),
    power: num(ep.totalWeight),
    endTime: Number(ep.endTime) * 1000,
    tx,
    keeper,
  };
}

export async function fetchReceipts(count = 8): Promise<EpochView[]> {
  const n = await fetchNetwork();
  if (!n || n.epoch < 2) return [];
  const out: EpochView[] = [];
  for (let e = n.epoch - 1; e >= Math.max(1, n.epoch - count); e--) {
    const v = await fetchEpoch(e);
    if (v) out.push(v);
  }
  return out;
}

export async function fetchShiftLog(count = 6): Promise<ShiftRow[]> {
  if (!mining) return [];
  let events: ethers.Log[] = [];
  try {
    events = await mining.queryFilter('*', -5000);
  } catch {
    try { events = await mining.queryFilter('*', -1000); } catch { return []; }
  }
  const latest = events.slice(-count).reverse();
  const rows: ShiftRow[] = [];
  for (const ev of latest) {
    const block = await provider.getBlock(ev.blockNumber);
    const time = block ? new Date(Number(block.timestamp) * 1000).toUTCString().slice(17, 25) : '??:??:??';
    const name = (ev as ethers.EventLog).fragment?.name ?? 'Log';
    const a = 'args' in ev ? (ev as ethers.EventLog).args : null;
    const rows_: Record<string, [string, string]> = {
      Locked: [`${a?.[0]?.slice(0, 8)}… locked`, `${fmt(num(a?.[1] ?? 0n))} DeepFi`],
      Withdrawn: [`${a?.[0]?.slice(0, 8)}… withdrew`, `${fmt(num(a?.[1] ?? 0n))} DeepFi`],
      Claimed: [`${a?.[0]?.slice(0, 8)}… claimed epoch ${a?.[1]}`, `${fmt(num(a?.[4] ?? 0n), 4)} wNVDAx`],
      EpochAdvanced: [`Epoch ${a?.[0]} settled`, `${fmt(num(a?.[3] ?? 0n), 4)} wNVDAx pool`],
      EmergencyExit: [`${a?.[0]?.slice(0, 8)}… exited`, `${fmt(num(a?.[1] ?? 0n))} back`],
      RevenueDeposited: [`Revenue deposited`, `${fmt(num(a?.[1] ?? 0n), 4)} HYPE`],
      RewardDeposited: [`Reward pool funded`, `${fmt(num(a?.[1] ?? 0n), 4)} wNVDAx`],
    };
    const [what, meta] = rows_[name] ?? [name, ''];
    rows.push([time, what, meta]);
  }
  return rows;
}

// 3% trade-tax split — collected at launch (Montra Markets creator earn),
// published distribution targets, not on-chain contract state.
export const TAX = [
  { label: 'Treasury', pct: 30 },
  { label: 'Mining pool', pct: 30 },
  { label: 'Operator reserve', pct: 30 },
  { label: 'Buyback & burn', pct: 10 },
];
