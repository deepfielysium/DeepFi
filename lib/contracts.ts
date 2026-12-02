// Contract wiring derived from config/chains.json (addresses) +
// deployed-contracts.json (ABIs, written by scripts/deploy.js).
// Fail-closed: no deployment for the active chain => DEPLOYED === null and
// every screen must render its honest empty state, never sample numbers.

import deployed from '../deployed-contracts.json' with { type: 'json' };
import registry from '../config/chains.json' with { type: 'json' };
import { ethers } from 'ethers';

type ChainKey = keyof typeof registry.chains;
const active = registry.chains[registry.active as ChainKey];

export const ACTIVE_CHAIN = { key: registry.active, ...active };
export const DEPLOYED = (deployed as Record<string, { miningAddress?: string; tokenAddress?: string; miningAbi?: ethers.InterfaceAbi; tokenAbi?: ethers.InterfaceAbi }>)[String(active.chainId)] ?? null;

const contracts = (active.contracts ?? {}) as Record<string, string | undefined>;
export const MINING_ADDRESS = DEPLOYED?.miningAddress ?? contracts.MINING_CONTRACT ?? null;
export const TOKEN_ADDRESS = DEPLOYED?.tokenAddress ?? contracts.DEEPFI_TOKEN ?? null;
export const REWARD_TOKEN_ADDRESS = contracts.REWARD_TOKEN ?? null;

// Prefer dedicated endpoints (Alchemy) over the shared public RPC — env vars
// are optional; the registry RPCs are always the last resort.
const rpcUrls = [
  process.env.ELYSIUM_RPC_ALCHEMY,
  process.env.NEXT_PUBLIC_ELYSIUM_RPC,
  ...active.rpc,
].filter((u): u is string => Boolean(u));

export const provider = rpcUrls.length === 1
  ? new ethers.JsonRpcProvider(rpcUrls[0], active.chainId, { staticNetwork: true })
  : new ethers.FallbackProvider(
      rpcUrls.map((url, i) => ({
        provider: new ethers.JsonRpcProvider(url, active.chainId, { staticNetwork: true }),
        priority: i,
      })),
      active.chainId,
    );

export const mining = MINING_ADDRESS && DEPLOYED?.miningAbi
  ? new ethers.Contract(MINING_ADDRESS, DEPLOYED.miningAbi, provider)
  : null;
export const token = TOKEN_ADDRESS && DEPLOYED?.tokenAbi
  ? new ethers.Contract(TOKEN_ADDRESS, DEPLOYED.tokenAbi, provider)
  : null;

// Write contracts bound to the browser wallet's signer.
export async function signerContracts() {
  const eth = (globalThis as { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum;
  if (!eth || !MINING_ADDRESS || !DEPLOYED?.miningAbi || !DEPLOYED?.tokenAbi) return null;
  const bp = new ethers.BrowserProvider(eth);
  const signer = await bp.getSigner();
  return {
    signer,
    mining: new ethers.Contract(MINING_ADDRESS, DEPLOYED.miningAbi, signer),
    token: new ethers.Contract(TOKEN_ADDRESS!, DEPLOYED.tokenAbi, signer),
  };
}
