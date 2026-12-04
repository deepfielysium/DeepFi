// Mainnet read of AgentRegistry. No sample catalog. An absent address is an
// empty market, and this module never deploys the contract. A failed read
// stays failed. It is not reported as "no address". The operator split is
// frozen at construction, so it is read from the chain or left blank.

import { ethers } from 'ethers';
import registry from '../config/chains.json' with { type: 'json' };
import { provider } from './contracts';
import { blankRegistry, failedRegistry, labelOf, type RegistryModel, type RegistryRig, type RegistryView } from './registryView';

const active = registry.chains[registry.active as keyof typeof registry.chains];
const contracts = (active.contracts ?? {}) as Record<string, string | undefined>;

const ABI = [
  'function modelCount() view returns (uint256)',
  'function rigCount() view returns (uint256)',
  'function callCount() view returns (uint256)',
  'function OPERATOR_BPS() view returns (uint256)',
  'function MINER_BPS() view returns (uint256)',
  'function liveMining() view returns (address)',
  'function nextMining() view returns (address)',
  'function armed() view returns (bool)',
  'function HEARTBEAT() view returns (uint256)',
  'function models(uint256) view returns (address lister, bytes32 name, uint256 price, bool listed)',
  'function rigs(uint256) view returns (address operator, bytes32 label, uint64 beat)',
  'function isServing(uint256) view returns (bool)',
] as const;

export type { RegistryModel, RegistryRig, RegistryView };
export { labelOf };

export const REGISTRY_ADDRESS = contracts.AGENT_REGISTRY ?? null;

export function emptyRegistry(address: string | null = REGISTRY_ADDRESS): RegistryView {
  return blankRegistry(active.chainId, address);
}

export async function fetchRegistry(): Promise<RegistryView> {
  if (!REGISTRY_ADDRESS) return emptyRegistry(null);
  try {
    const code = await provider.getCode(REGISTRY_ADDRESS);
    if (!code || code === '0x') return emptyRegistry(REGISTRY_ADDRESS);
    const c = new ethers.Contract(REGISTRY_ADDRESS, ABI, provider);
    const armed = Boolean(await c.armed());
    if (!armed) {
      return {
        deployed: true,
        armed: false,
        address: REGISTRY_ADDRESS,
        chainId: active.chainId,
        models: [],
        rigs: [],
        calls: 0,
        operatorBps: null,
        minerBps: null,
        read: 'ok',
      };
    }
    const [modelsN, rigsN, calls, operatorBps, minerBps] = await Promise.all([
      c.modelCount(), c.rigCount(), c.callCount(), c.OPERATOR_BPS(), c.MINER_BPS(),
    ]);
    const modelTotal = Number(modelsN);
    const rigTotal = Number(rigsN);
    const models: RegistryModel[] = [];
    for (let id = 1; id <= modelTotal && id <= 50; id++) {
      const row = await c.models(id);
      models.push({
        id,
        lister: row.lister,
        name: labelOf(row.name),
        price: ethers.formatEther(row.price),
        listed: Boolean(row.listed),
      });
    }
    const rigs: RegistryRig[] = [];
    for (let id = 1; id <= rigTotal && id <= 50; id++) {
      const row = await c.rigs(id);
      const serving = Boolean(await c.isServing(id));
      rigs.push({
        id,
        operator: row.operator,
        label: labelOf(row.label),
        serving,
      });
    }
    return {
      deployed: true,
      address: REGISTRY_ADDRESS,
      chainId: active.chainId,
      models,
      rigs,
      calls: Number(calls),
      operatorBps: Number(operatorBps),
      minerBps: Number(minerBps),
      armed: true,
      read: 'ok',
    };
  } catch {
    return failedRegistry(active.chainId, REGISTRY_ADDRESS);
  }
}
