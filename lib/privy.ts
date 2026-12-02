// Bridge between PrivyGate (inside PrivyProvider) and MinerProvider (outside it).
// When NEXT_PUBLIC_PRIVY_APP_ID is empty, PrivyGate never mounts and every field stays null → dummy mode.

type Handler = (address: string | null) => void;

export const privy = {
  address: null as string | null,
  // EIP-1193 provider of the wallet the user actually connected through Privy.
  // signerContracts must prefer this over window.ethereum — a WalletConnect or
  // smart-wallet session has no injected provider, and an unrelated injected
  // wallet would sign from the WRONG account.
  provider: null as null | { request: (a: { method: string; params?: unknown }) => Promise<unknown> },
  login: null as null | (() => void),
  logout: null as null | (() => Promise<void>),
  handlers: new Set<Handler>(),
  emit(address: string | null) {
    this.address = address;
    this.handlers.forEach((h) => h(address));
  },
  on(h: Handler) {
    this.handlers.add(h);
    return () => {
      this.handlers.delete(h);
    };
  },
};
