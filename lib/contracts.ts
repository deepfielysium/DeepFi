// Contract wiring derived from config/chains.json (addresses) +
// deployed-contracts.json (ABIs, written by scripts/deploy.js).
// Fail-closed: no deployment for the active chain => DEPLOYED === null and
// every screen must render its honest empty state, never sample numbers.

import deployed from '../deployed-contracts.json' with { type: 'json' };
import registry from '../config/chains.json' with { type: 'json' };
import { ethers } from 'ethers';
import { privy } from './privy';

type ChainKey = keyof typeof registry.chains;
const active = registry.chains[registry.active as ChainKey];

export const ACTIVE_CHAIN = { key: registry.active, ...active };
export const DEPLOYED = (deployed as Record<string, { miningAddress?: string; tokenAddress?: string; deployBlock?: number; miningAbi?: ethers.InterfaceAbi; tokenAbi?: ethers.InterfaceAbi }>)[String(active.chainId)] ?? null;
// First block worth scanning for mining logs (Elysium ~0.1s blocks: a fixed
// tail window like -5000 is only ~8 minutes of history).
export const DEPLOY_BLOCK = DEPLOYED?.deployBlock ?? 0;

const contracts = (active.contracts ?? {}) as Record<string, string | undefined>;
export const MINING_ADDRESS = DEPLOYED?.miningAddress ?? contracts.MINING_CONTRACT ?? null;
export const TOKEN_ADDRESS = DEPLOYED?.tokenAddress ?? contracts.DEEPFI_TOKEN ?? null;
export const REWARD_TOKEN_ADDRESS = contracts.REWARD_TOKEN ?? null;

// Alchemy is Elysium's primary RPC provider — an API key in env upgrades reads
// to the dedicated endpoint; the registry's public RPC stays as fallback.
// In the browser the key is never exposed: reads go through the /api/rpc
// proxy, which attaches ALCHEMY_API_KEY server-side.
const ALCHEMY_HOST: Record<number, string> = {
  99901: 'elysium-mainnet.g.alchemy.com',
  99801: 'elysium-testnet.g.alchemy.com',
};
const isBrowser = typeof window !== 'undefined';
const alchemyKey = !isBrowser ? process.env.ALCHEMY_API_KEY : null;
const alchemyUrl = alchemyKey && ALCHEMY_HOST[active.chainId]
  ? `https://${ALCHEMY_HOST[active.chainId]}/v2/${alchemyKey}`
  : null;

// ethers rejects relative URLs ("unsupported protocol /api/rpc"), which
// silently killed every browser read — the proxy needs the absolute origin.
const rpcUrls = isBrowser
  ? [`${window.location.origin}/api/rpc`, ...active.rpc]
  : [alchemyUrl, ...active.rpc].filter((u): u is string => Boolean(u));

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

// Write contracts bound to the browser wallet's signer. Verifies the wallet is
// on the active chain first — otherwise approve/lock would broadcast on
// whatever network the user happened to switch to after connecting.
export async function signerContracts() {
  const eth = privy.provider ?? (globalThis as { ethereum?: { request: (a: { method: string; params?: unknown[] }) => Promise<unknown> } }).ethereum;
  if (!eth || !MINING_ADDRESS || !DEPLOYED?.miningAbi || !DEPLOYED?.tokenAbi) return null;
  const chainId = '0x' + active.chainId.toString(16);
  const current = (await eth.request({ method: 'eth_chainId' })) as string;
  if (current !== chainId) {
    try {
      await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
    } catch (e) {
      if ((e as { code?: number }).code === 4902) {
        await eth.request({
          method: 'wallet_addEthereumChain',
          params: [{ chainId, chainName: active.name, nativeCurrency: active.nativeCurrency, rpcUrls: active.rpc, blockExplorerUrls: [active.explorer] }],
        });
      } else {
        throw new Error(`Switch your wallet to ${active.name} (chainId ${active.chainId}) first`);
      }
    }
  }
  const bp = new ethers.BrowserProvider(eth);
  const signer = await bp.getSigner();
  return {
    signer,
    mining: new ethers.Contract(MINING_ADDRESS, DEPLOYED.miningAbi, signer),
    token: new ethers.Contract(TOKEN_ADDRESS!, DEPLOYED.tokenAbi, signer),
  };
}
