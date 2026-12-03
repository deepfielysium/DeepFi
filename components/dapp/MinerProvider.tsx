'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import * as chain from '@/lib/chain';
import type { Network, Position } from '@/lib/chain';
import { privy } from '@/lib/privy';

type Receipt = { text: string; tx: string };
type Miner = {
  address: string | null;
  now: number; // 0 until mounted, so server and client render the same HTML
  pos: Position | null;
  net: Network | null;
  busy: string | null;
  receipt: Receipt | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  send: (label: string, done: string, fn: () => Promise<{ hash: string } | null>) => Promise<void>;
};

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
  useEffect(() => {
    let live = true;
    const pull = async () => {
      const n = await chain.fetchNetwork().catch(() => null);
      if (!live) return;
      setNet(n);
      if (address) {
        // A failed read keeps the last position — dropping to null would bounce
        // the connected wallet back to the "Connect wallet" gate on RPC hiccups.
        const p = await chain.fetchPosition(address, n).catch(() => null);
        if (live) setPos((prev) => p ?? prev);
      } else setPos(null);
    };
    pull();
    const id = setInterval(pull, 10_000);
    return () => { live = false; clearInterval(id); };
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
      if (address) setPos(await chain.fetchPosition(address, n).catch(() => pos));
    } catch (e) {
      const msg = (e as { shortMessage?: string }).shortMessage ?? (e as Error).message ?? 'rejected';
      setReceipt({ text: `${label} failed: ${msg}`, tx: '' });
    } finally {
      setBusy(null);
    }
  }

  return <Ctx.Provider value={{ address, now, pos, net, busy, receipt, connect, disconnect, send }}>{children}</Ctx.Provider>;
}
