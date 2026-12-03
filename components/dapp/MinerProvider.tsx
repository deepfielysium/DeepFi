'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import * as chain from '@/lib/chain';
import type { Network, Position } from '@/lib/chain';
import type { LiveFeed } from '@/lib/live';
import { privy } from '@/lib/privy';

type Receipt = { text: string; tx: string };
type Miner = {
  address: string | null;
  now: number; // 0 until mounted, so server and client render the same HTML
  pos: Position | null;
  net: Network | null;
  live: LiveFeed | null;
  busy: string | null;
  receipt: Receipt | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  send: (label: string, done: string, fn: () => Promise<{ hash: string } | null>) => Promise<void>;
};

function feedNetwork(feed: LiveFeed): Network | null {
  if (feed.epoch == null || feed.epochStart == null || feed.nextSettle == null) return null;
  return {
    epoch: feed.epoch,
    epochStart: feed.epochStart,
    nextSettle: feed.nextSettle,
    totalPower: feed.power ?? 0,
    totalStaked: feed.staked ?? 0,
    miners: feed.miners ?? 0,
    pendingReward: feed.pool ?? 0,
    pendingNative: feed.native ?? 0,
    pendingDeepfi: feed.deepfi ?? 0,
    settled: feed.settled,
  };
}

async function pullLive(): Promise<LiveFeed | null> {
  const res = await fetch('/api/live', { cache: 'no-store' });
  if (!res.ok) return null;
  const body = (await res.json()) as LiveFeed;
  return body && typeof body.at === 'number' ? body : null;
}

const Ctx = createContext<Miner | null>(null);

export function useMiner() {
  const m = useContext(Ctx);
  if (!m) throw new Error('useMiner needs MinerProvider');
  return m;
}

export default function MinerProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [pos, setPos] = useState<Position | null>(null);
  const [net, setNet] = useState<Network | null>(null);
  const [live, setLive] = useState<LiveFeed | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    const t0 = Date.now();
    setNow(t0);
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Privy pushes address changes here when its gate is mounted (app ID set).
  useEffect(() => privy.on(setAddress), []);

  // Poll the chain: network state always, position when a wallet is connected.
  // A failed read keeps the last good snapshot. The server feed fills in when
  // the browser RPC is rate-limited, and carries treasury inflows the contract
  // does not store until the Foreman deposits them.
  useEffect(() => {
    let alive = true;
    let pulling = false;
    const pull = async () => {
      if (pulling) return;
      pulling = true;
      try {
        const [n, feed] = await Promise.all([
          chain.fetchNetwork().catch(() => null),
          pullLive().catch(() => null),
        ]);
        if (!alive) return;
        if (feed) setLive(feed);
        const next = n ?? (feed ? feedNetwork(feed) : null);
        if (next) setNet(next);
        if (address) {
          // A failed read keeps the last position — dropping to null would bounce
          // the connected wallet back to the "Connect wallet" gate on RPC hiccups.
          const p = await chain.fetchPosition(address, next).catch(() => null);
          if (alive) setPos((prev) => p ?? prev);
        } else setPos(null);
      } finally {
        pulling = false;
      }
    };
    pull();
    const id = setInterval(pull, 10_000);
    return () => { alive = false; clearInterval(id); };
  }, [address]);

  useEffect(() => {
    if (!receipt) return;
    const id = setTimeout(() => setReceipt(null), 8000);
    return () => clearTimeout(id);
  }, [receipt]);

  async function connect() {
    if (privy.login) {
      privy.login(); // Privy modal — the address arrives through the subscription above
      return;
    }
    setBusy('Connecting wallet');
    try {
      const a = await chain.connectWallet();
      setAddress(a);
    } catch {
      setReceipt({ text: 'Wallet connection was rejected', tx: '' });
    } finally {
      setBusy(null);
    }
  }

  function disconnect() {
    if (privy.logout) void privy.logout();
    setAddress(null);
    setPos(null);
    setReceipt(null);
  }

  // Runs a real wallet transaction; receipt carries the on-chain hash.
  async function send(label: string, done: string, fn: () => Promise<{ hash: string } | null>) {
    setBusy(label);
    setReceipt(null);
    try {
      const r = await fn();
      setReceipt({ text: done, tx: r?.hash ?? '' });
      const n = await chain.fetchNetwork().catch(() => net);
      if (n) setNet(n);
      if (address) {
        const p = await chain.fetchPosition(address, n).catch(() => null);
        if (p) setPos(p);
      }
    } catch (e) {
      const msg = (e as { shortMessage?: string }).shortMessage ?? (e as Error).message ?? 'rejected';
      setReceipt({ text: `${label} failed: ${msg}`, tx: '' });
    } finally {
      setBusy(null);
    }
  }

  return <Ctx.Provider value={{ address, now, pos, net, live, busy, receipt, connect, disconnect, send }}>{children}</Ctx.Provider>;
}
