// Simulated pre-launch preview. Rendered only while the mining contract is not
// deployed — real chain reads replace it automatically at launch. Values are
// derived from the wall clock so epochs, pools and receipts tick like the
// live protocol will.
import { HOUR, fmt } from './chain';
import type { Network } from './chain';
import type { EpochView, ShiftRow, Stat } from './site';
import type { CreatorFees, Inflow } from './montra';

const launch = () => Math.floor(Date.now() / HOUR) * HOUR - 3 * 24 * HOUR;
const wave = (i: number, base: number, amp: number) =>
  Math.max(0, base + amp * Math.sin(i * 2.39) + amp * 0.4 * Math.sin(i * 7.13));

const TREASURY = '0x326f05709Dc40EC688f0158204B31EEDCFE2D32A';
const ACTORS = [
  '0x3f8a2c9b41d7e5f0a6c3b8d2e1f4a5b6c7d8e9f041',
  '0x92bd30e7a1f48c2d9b5e6f0a3c7d8e9f0a1b2c3d4',
  '0xd1c49f3358a0b2e4f6c8d0a2b4c6e8f0a2b4c6e8f',
  '0x66e0b2a19c3d5e7f8a9b0c2d4e6f8a0b2c4d6e8f0',
  '0x1fa777ce4d6b8a0c2e4f6a8b0c2d4e6f8a0b2c4d6',
];

export function simNetwork(now = Date.now()): Network {
  const t0 = launch();
  const epoch = Math.max(1, Math.floor((now - t0) / HOUR) + 1);
  const epochStart = t0 + (epoch - 1) * HOUR;
  const frac = Math.min(1, Math.max(0, (now - epochStart) / HOUR));
  return {
    epoch,
    epochStart,
    nextSettle: epochStart + HOUR,
    totalPower: Math.round(34_600_000 + 6_000_000 * Math.sin(epoch / 11)),
    totalStaked: 42_300_000 + epoch * 55_000,
    miners: 118 + Math.floor(epoch / 9),
    pendingReward: +(frac * wave(epoch, 0.42, 0.16)).toFixed(4),
    pendingNative: +(frac * wave(epoch + 3, 0.018, 0.01)).toFixed(4),
    pendingDeepfi: Math.round(frac * wave(epoch + 7, 2400, 900)),
    settled: epoch - 1,
  };
}

export function simEpoch(id: number): EpochView {
  return {
    id,
    reward: +wave(id, 0.44, 0.17).toFixed(4),
    native: +wave(id + 3, 0.019, 0.011).toFixed(4),
    deepfi: Math.round(wave(id + 7, 2500, 1000)),
    power: Math.round(33_000_000 + 7_000_000 * Math.sin(id / 8)),
    endTime: launch() + id * HOUR,
    tx: '',
    keeper: TREASURY,
  };
}

export function simLatestEpoch(now = Date.now()): EpochView | null {
  const e = simNetwork(now).epoch - 1;
  return e >= 1 ? simEpoch(e) : null;
}

export function simReceipts(count = 8, now = Date.now()): EpochView[] {
  const cur = simNetwork(now).epoch;
  return Array.from({ length: count }, (_, i) => cur - 1 - i)
    .filter((id) => id >= 1)
    .map(simEpoch);
}

export function simStats(now = Date.now()): Stat[] {
  const n = simNetwork(now);
  let paid = 0;
  for (let e = 1; e < n.epoch; e++) paid += wave(e, 0.44, 0.17);
  return [
    { label: 'DeepFi locked', value: `${fmt(n.totalStaked / 1e6, 1)}M` },
    { label: 'Active miners', value: fmt(n.miners) },
    { label: 'Epochs settled', value: fmt(n.epoch - 1) },
    { label: 'wNVDAx paid to miners', value: fmt(paid, 1) },
    { label: 'wNVDAx pool live', value: fmt(n.pendingReward, 3) },
  ];
}

export function simShiftLog(now = Date.now()): ShiftRow[] {
  const n = simNetwork(now);
  const rows: ShiftRow[] = [];
  const kinds = ['lock', 'epoch', 'claim', 'lock', 'fund', 'claim'];
  for (let i = 0; i < 6; i++) {
    const t = new Date(now - (i * 9 + 4) * 60_000).toUTCString().slice(17, 25);
    const who = `${ACTORS[(n.epoch + i) % ACTORS.length].slice(0, 8)}…`;
    const kind = kinds[i % kinds.length];
    const [what, meta] =
      kind === 'lock' ? [`${who} locked`, `${fmt(120_000 + ((i * 97) % 8) * 40_000)} DeepFi`]
      : kind === 'epoch' ? [`Epoch ${n.epoch - 1 - i} settled`, `${fmt(wave(n.epoch - i, 0.44, 0.17), 4)} wNVDAx pool`]
      : kind === 'claim' ? [`${who} claimed ${1 + (i % 3)} epochs`, `${fmt(wave(i + 5, 0.09, 0.05), 4)} wNVDAx`]
      : ['Reward pool funded', `${fmt(wave(i + 2, 0.3, 0.12), 4)} wNVDAx`];
    rows.push([t, what, meta]);
  }
  return rows;
}

export function simFees(now = Date.now()): CreatorFees {
  const n = simNetwork(now);
  const frac = Math.min(1, Math.max(0, (now - n.epochStart) / HOUR));
  return {
    owed: String(BigInt(Math.round((0.02 + 0.09 * frac) * 1e6)) * 10n ** 12n),
    claimed: String(BigInt(Math.round(n.epoch * 0.11 * 1e6)) * 10n ** 12n),
    wallet: TREASURY,
    claims: [],
    quoteSymbol: 'wNVDAx',
    quoteDecimals: 18,
  };
}

export function simInflows(now = Date.now()): Inflow[] {
  return ['wNVDAx', 'wNVDAx', 'HYPE', 'wNVDAx', 'HYPE'].map((asset, i) => ({
    hash: '',
    from: ACTORS[(i * 2 + 1) % ACTORS.length],
    asset,
    value: +(asset === 'HYPE' ? wave(i + 4, 0.05, 0.03) : wave(i + 1, 0.3, 0.14)).toFixed(4),
    blockNum: 0,
    at: now - (i * 47 + 12) * 60_000,
  }));
}
