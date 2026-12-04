// One shared read for the shift page. Browser RPC calls get rate-limited;
// this route uses the server endpoint and remembers the last good snapshot
// for a few seconds so a room full of open tabs does not stampede it.

import { NextResponse } from 'next/server';
import { fetchBurned, fetchNetwork } from '@/lib/chain';
import type { LiveFeed } from '@/lib/live';
import { fetchInflows, treasuryAddress } from '@/lib/montra';

export const dynamic = 'force-dynamic';

const TTL = 12_000;
let memo: { at: number; body: LiveFeed } | null = null;

export async function GET() {
  const now = Date.now();
  if (memo && now - memo.at < TTL) {
    return NextResponse.json(memo.body, { headers: { 'cache-control': 'no-store' } });
  }
  const [net, inflows, burn] = await Promise.all([
    fetchNetwork().catch(() => null),
    fetchInflows(treasuryAddress(), 6).catch(() => null),
    fetchBurned().catch(() => null),
  ]);
  const body: LiveFeed = {
    at: now,
    epoch: net?.epoch ?? null,
    epochStart: net?.epochStart ?? null,
    nextSettle: net?.nextSettle ?? null,
    staked: net?.totalStaked ?? null,
    miners: net?.miners ?? null,
    power: net?.totalPower ?? null,
    pool: net?.pendingReward ?? null,
    native: net?.pendingNative ?? null,
    deepfi: net?.pendingDeepfi ?? null,
    settled: net?.settled ?? null,
    burned: burn?.burned ?? null,
    supply: burn?.supply ?? null,
    burns: burn ? burn.receipts.map((r) => ({ amount: r.amount, hash: r.hash, at: r.at })) : null,
    inflows: inflows
      ? inflows.map((t) => ({ asset: t.asset, value: t.value, at: t.at, hash: t.hash }))
      : null,
  };
  // A total miss must not stick for the full interval.
  if (net || inflows || burn) memo = { at: now, body };
  return NextResponse.json(body, { headers: { 'cache-control': 'no-store' } });
}
