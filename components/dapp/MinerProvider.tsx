'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import * as chain from '@/lib/chain';
import type { Position } from '@/lib/chain';
import { privy } from '@/lib/privy';

type Receipt = { text: string; tx: string };
type Miner = {
  address: string | null;
  now: number; // 0 until mounted, so server and client render the same HTML
  pos: Position | null;
  busy: string | null;
  receipt: Receipt | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  send: (label: string, done: string, next: (p: Position, now: number) => Position) => Promise<void>;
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
  const [busy, setBusy] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      setPos((p) => (p ? chain.accrue(p, t) : p));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!receipt) return;
    const id = setTimeout(() => setReceipt(null), 8000);
    return () => clearTimeout(id);
  }, [receipt]);

  // Privy pushes address changes here when its gate is mounted (app ID set).
  useEffect(() => privy.on(setAddress), []);

  // A real wallet just connected — load its position. Disconnect clears it.
  useEffect(() => {
    setPos(address ? chain.samplePosition(Date.now()) : null);
  }, [address]);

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

  // Stand-in for "wallet signs, chain confirms".
  async function send(label: string, done: string, next: (p: Position, now: number) => Position) {
    setBusy(label);
    setReceipt(null);
    await new Promise((r) => setTimeout(r, 1400));
    setPos((p) => (p ? next(p, Date.now()) : p));
    setReceipt({ text: done, tx: chain.fakeTx() });
    setBusy(null);
  }

  return <Ctx.Provider value={{ address, now, pos, busy, receipt, connect, disconnect, send }}>{children}</Ctx.Provider>;
}
