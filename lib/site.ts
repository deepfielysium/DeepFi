// Landing/treasury data — all fetched live from the mining contract.
// No sample figures: when the active chain has no deployment yet, every
// fetcher returns honest empties and pages render "pending deployment".

import { ethers } from 'ethers';
import { mining, provider, TOKEN_ADDRESS, REWARD_TOKEN_ADDRESS, DEPLOY_BLOCK } from './contracts';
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
  // One log query instead of one epochs() call per settled epoch (hourly →
  // 720 serial reads a month on every page render).
  let paid = 0, settled = 0;
  try {
    const evs = await mining.queryFilter(mining.filters.EpochAdvanced(), DEPLOY_BLOCK);
    settled = evs.length; // EpochAdvanced only fires for FINALIZED epochs — empty epochs advance without it
    for (const ev of evs) paid += num((ev as ethers.EventLog).args.rewardPool);
  } catch { /* log range capped — paid stays 0 rather than a slow scan */ }
  return [
    { label: 'DeepFi locked', value: n.totalStaked >= 1e6 ? `${fmt(n.totalStaked / 1e6, 1)}M` : fmt(n.totalStaked) },
    { label: 'Active miners', value: fmt(n.miners) },
    { label: 'Epochs settled', value: fmt(settled) },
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
    const evs = await mining.queryFilter(mining.filters.EpochAdvanced(id), DEPLOY_BLOCK);
    const last = evs[evs.length - 1];
    if (last) {
      tx = (last as ethers.EventLog).transactionHash;
      keeper = (last as ethers.EventLog).args.keeper;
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
  const ids = [];
  for (let e = n.epoch - 1; e >= Math.max(1, n.epoch - count); e--) ids.push(e);
  const views = await Promise.all(ids.map((e) => fetchEpoch(e)));
  return views.filter((v): v is EpochView => v != null);
}

export async function fetchShiftLog(count = 6): Promise<ShiftRow[]> {
  if (!mining) return [];
  let events: ethers.Log[] = [];
  try {
    events = await mining.queryFilter('*', DEPLOY_BLOCK);
  } catch {
    try { events = await mining.queryFilter('*', -50_000); } catch { return []; }
  }
  const latest = events.slice(-count).reverse();
  const blocks = await Promise.all(latest.map((ev) => provider.getBlock(ev.blockNumber).catch(() => null)));
  const rows: ShiftRow[] = [];
  for (const [i, ev] of latest.entries()) {
    const block = blocks[i];
    const time = block ? new Date(Number(block.timestamp) * 1000).toUTCString().slice(17, 25) : '??:??:??';
    rows.push([time, ...describe(ev)]);
  }
  return rows;
}

// Lazy per-event formatting with named args. ethers' Result THROWS on an
// out-of-range index, so a shared table indexing a[4] for every event type
// crashed the whole log on the first 1–3 arg event (Locked, Withdrawn, ...).
function describe(ev: ethers.Log): [string, string] {
  const e = ev as ethers.EventLog;
  const name = e.fragment?.name ?? 'Log';
  const a = e.args;
  const who = () => `${String(a.miner).slice(0, 8)}…`;
  switch (name) {
    case 'Locked': return [`${who()} locked`, `${fmt(num(a.amount))} DeepFi`];
    case 'Withdrawn': return [`${who()} withdrew`, `${fmt(num(a.amount))} DeepFi`];
    case 'Claimed': return [`${who()} claimed epoch ${a.epoch}`, `${fmt(num(a.rewardAmount), 4)} wNVDAx`];
    case 'EpochAdvanced': return [`Epoch ${a.newEpoch} settled`, `${fmt(num(a.rewardPool), 4)} wNVDAx pool`];
    case 'EmergencyExit': return [`${who()} exited`, `${fmt(num(a.returnedAmount))} back`];
    case 'RevenueDeposited': return ['Revenue deposited', `${fmt(num(a.nativeAmount), 4)} HYPE`];
    case 'RewardDeposited': return ['Reward pool funded', `${fmt(num(a.amount), 4)} wNVDAx`];
    case 'RewardTokenSet': return ['Reward token set', `${String(a.token).slice(0, 8)}… wNVDAx`];
    case 'OwnershipRenounced': return ['Ownership renounced', 'admin keys gone'];
    default: return [name, ''];
  }
}

// 3% trade-tax split — collected at launch (Montra Markets creator earn),
// published distribution targets, not on-chain contract state.
export const TAX = [
  { label: 'Treasury', pct: 30 },
  { label: 'Mining pool', pct: 30 },
  { label: 'Operator reserve', pct: 30 },
  { label: 'Buyback & burn', pct: 10 },
];
