// JSON-RPC proxy for browser-side reads. The Alchemy key stays server-only —
// clients POST here, we forward to Alchemy (or the public RPC as fallback).
// Read-only methods only; signing/broadcast goes through the user's wallet.

import { NextRequest, NextResponse } from 'next/server';
import chains from '@/config/chains.json' with { type: 'json' };

const active = chains.chains[chains.active as keyof typeof chains.chains];
const ALCHEMY_HOST: Record<number, string> = {
  99901: 'elysium-mainnet.g.alchemy.com',
  99801: 'elysium-testnet.g.alchemy.com',
};

const ALLOWED = new Set([
  'eth_call', 'eth_getBalance', 'eth_getCode', 'eth_blockNumber', 'eth_chainId',
  'eth_getBlockByNumber', 'eth_getBlockByHash', 'eth_getLogs',
  'eth_getTransactionReceipt', 'eth_getTransactionByHash',
  'eth_estimateGas', 'eth_gasPrice', 'eth_feeHistory', 'eth_maxPriorityFeePerGas',
  'eth_getTransactionCount', 'net_version',
]);

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const calls = Array.isArray(body) ? body : [body];
  if (calls.length === 0 || calls.some((c) => !ALLOWED.has((c as { method?: string })?.method ?? ''))) {
    return NextResponse.json({ error: 'method not allowed' }, { status: 403 });
  }

  const key = process.env.ALCHEMY_API_KEY;
  const url = key && ALCHEMY_HOST[active.chainId]
    ? `https://${ALCHEMY_HOST[active.chainId]}/v2/${key}`
    : active.rpc[0];

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return new NextResponse(await res.text(), {
    status: res.status,
    headers: { 'content-type': 'application/json' },
  });
}
