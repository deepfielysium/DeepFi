// Bridge between PrivyGate (inside PrivyProvider) and MinerProvider (outside it).
// When NEXT_PUBLIC_PRIVY_APP_ID is empty, PrivyGate never mounts and every field stays null → dummy mode.

type Handler = (address: string | null) => void;

export const privy = {
  address: null as string | null,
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
