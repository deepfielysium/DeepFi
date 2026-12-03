'use client';

import { useEffect } from 'react';
import { PrivyProvider, usePrivy, useWallets } from '@privy-io/react-auth';
import { ELYSIUM } from '@/lib/chain';
import { privy } from '@/lib/privy';

// Keeps lib/privy in sync with Privy auth state; switches the wallet to Elysium on connect.
function Wiring() {
  const { login, logout, authenticated } = usePrivy();
  const { wallets } = useWallets();
  const address = wallets[0]?.address ?? null;

  useEffect(() => {
    privy.login = login;
    privy.logout = logout;
    return () => {
      privy.login = null;
      privy.logout = null;
    };
  }, [login, logout]);

  useEffect(() => {
    privy.emit(authenticated ? address : null);
    privy.provider = null;
    const w = wallets[0];
    if (authenticated && address && w) {
      if (w.chainId !== `eip155:${ELYSIUM.id}`) w.switchChain(ELYSIUM.id).catch(() => {});
      w.getEthereumProvider().then((p) => {
        privy.provider = p as { request: (a: { method: string; params?: unknown }) => Promise<unknown> };
      }).catch(() => {});
    }
  }, [authenticated, address, wallets]);

  return null;
}

export default function PrivyGate({ children }: { children: React.ReactNode }) {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  if (!appId) return <>{children}</>;
  return (
    <PrivyProvider
      appId={appId}
      config={{ defaultChain: ELYSIUM, supportedChains: [ELYSIUM], loginMethods: ['wallet'] }}
    >
      <Wiring />
      {children}
    </PrivyProvider>
  );
}
