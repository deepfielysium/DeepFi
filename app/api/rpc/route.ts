// JSON-RPC proxy for browser-side reads. The Alchemy key stays server-only —
// clients POST here, we forward to Alchemy (or the public RPC as fallback).
// Read-only methods only; signing/broadcast goes through the user's wallet.
// Locked to DeepFi's own contracts so it can't be used as a free general
// Elysium endpoint that drains the Alchemy quota.

import { NextRequest, NextResponse } from 'next/server';
import chains from '@/config/chains.json' with { type: 'json' };
import deployed from '@/deployed-contracts.json' with { type: 'json' };

const active = chains.chains[chains.active as keyof typeof chains.chains];
const dep = (deployed as Record<string, { miningAddress?: string; tokenAddress?: string }>)[String(active.chainId)];
const ALCHEMY_HOST: Record<number, string> = {
  99901: 'elysium-mainnet.g.alchemy.com',
  99801: 'elysium-testnet.g.alchemy.com',
};

const CONTRACTS = new Set(
  [dep?.miningAddress, dep?.tokenAddress, ...Object.values((active.contracts ?? {}) as Record<string, string>)]
    .filter((a): a is string => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a))
    .map((a) => a.toLowerCase()),
);

// Methods that take no target, or target any address cheaply.
const FREE = new Set(['eth_blockNumber', 'eth_chainId', 'net_version', 'eth_gasPrice', 'eth_maxPriorityFeePerGas', 'eth_feeHistory', 'eth_getBalance', 'eth_getTransactionCount', 'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_getBlockByNumber', 'eth_getBlockByHash']);

const MAX_BATCH = 25;
const MAX_BODY = 32 * 1024;

type Call = { method?: string; params?: unknown[] };

function allowed(c: Call): boolean {
  const m = c?.method ?? '';
  if (FREE.has(m)) {
    // full-transaction block bodies are heavy — only headers
    if (m.startsWith('eth_getBlockBy')) return c.params?.[1] !== true;
    return true;
  }
  if (m === 'eth_call' || m === 'eth_getCode') {
    const to = m === 'eth_call' ? (c.params?.[0] as { to?: string })?.to : (c.params?.[0] as string);
    return typeof to === 'string' && CONTRACTS.has(to.toLowerCase());
  }
  if (m === 'eth_getLogs') {
    const addr = (c.params?.[0] as { address?: string | string[] })?.address;
    const list = Array.isArray(addr) ? addr : [addr];
    return list.length > 0 && list.every((a) => typeof a === 'string' && CONTRACTS.has(a.toLowerCase()));
  }
  return false;
}

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: 'body too large' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: 'invalid json' }, { status: 400 });
  }
  const calls = (Array.isArray(body) ? body : [body]) as Call[];
  if (calls.length === 0 || calls.length > MAX_BATCH) return NextResponse.json({ error: 'bad batch size' }, { status: 400 });
  if (!calls.every(allowed)) return NextResponse.json({ error: 'method not allowed' }, { status: 403 });

  const key = process.env.ALCHEMY_API_KEY;
  const url = key && ALCHEMY_HOST[active.chainId]
    ? `https://${ALCHEMY_HOST[active.chainId]}/v2/${key}`
    : active.rpc[0];

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: raw,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    return new NextResponse(await res.text(), {
      status: res.status,
      headers: { 'content-type': 'application/json' },
    });
  } catch {
    // never echo upstream errors — they can contain the keyed URL
    return NextResponse.json({ error: 'upstream unavailable' }, { status: 502 });
  }
}
