#!/usr/bin/env node
// Deploy the service-fee registry and arm it onto the two live mining pools.
// The worker share and the fee share are constants. This script refuses a
// custom split. The earlier closed registry stays closed.
//
//   node scripts/deploy-registry.mjs        → deploy and arm
//   node scripts/deploy-registry.mjs --dry  → estimate only
import 'dotenv/config';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS_PATH = path.join(ROOT, 'config/chains.json');
const DEPLOYED_PATH = path.join(ROOT, 'deployed-contracts.json');
const ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/AgentRegistry.sol/AgentRegistry.json'), 'utf8'));
const CHAINS = JSON.parse(fs.readFileSync(CHAINS_PATH, 'utf8'));
const DEPLOYED = JSON.parse(fs.readFileSync(DEPLOYED_PATH, 'utf8'));

const DRY = process.argv.includes('--dry');
const chain = CHAINS.chains[CHAINS.active];
const REWARD = chain.contracts.REWARD_TOKEN;
const LIVE = chain.contracts.MINING_CONTRACT;
const NEXT = chain.contracts.MINING_CONTRACT_Q;

if (process.argv.some((arg) => /bps|split|operator\d|miner\d/i.test(arg))) {
  console.error('This deploy does not take a split. The shares are constants.');
  process.exit(1);
}
if (!process.env.PRIVATE_KEY) { console.error('PRIVATE_KEY missing'); process.exit(1); }
if (chain.chainId !== 99901) { console.error('active chain is not Elysium mainnet'); process.exit(1); }
if (!REWARD || !LIVE || !NEXT) { console.error('chains.json missing reward or mining pools'); process.exit(1); }

const rpcUrl = process.env.ALCHEMY_API_KEY
  ? `https://elysium-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : process.env[chain.envRpcVar] || chain.rpc[0];
const req = new ethers.FetchRequest(rpcUrl);
req.setHeader('User-Agent', 'Mozilla/5.0');
const provider = new ethers.JsonRpcProvider(req, chain.chainId, { staticNetwork: true });
const wallet = new ethers.NonceManager(new ethers.Wallet(process.env.PRIVATE_KEY, provider));
const from = await wallet.getAddress();

const existing = chain.contracts.AGENT_REGISTRY;
if (existing) {
  const probe = new ethers.Contract(existing, ['function OPERATOR_BPS() view returns (uint256)', 'function armed() view returns (bool)'], provider);
  try {
    const [bps, armed] = await Promise.all([probe.OPERATOR_BPS(), probe.armed()]);
    if (armed && bps === 9500n) {
      console.error(`registry already open at ${existing}`);
      process.exit(1);
    }
  } catch { /* the closed registry has no constant getter */ }
}

const factory = new ethers.ContractFactory(ART.abi, ART.bytecode.object, wallet);
console.log(`AgentRegistry deploy — ${chain.name} (${chain.chainId})`);
console.log(`deployer ${from}`);
console.log('worker share 9500, fee share 500, pools follow mining power');

const deployTx = await factory.getDeployTransaction();
const gas = await provider.estimateGas({ ...deployTx, from });
console.log(`deploy gas ${gas}`);
if (DRY) process.exit(0);

const registry = await factory.deploy();
const receipt = await registry.deploymentTransaction().wait();
const addr = await registry.getAddress();
const code = await provider.getCode(addr);
if (code.toLowerCase() !== ART.deployedBytecode.object.toLowerCase()) {
  console.error('bytecode mismatch');
  process.exit(1);
}
if ((await registry.OPERATOR_BPS()) !== 9500n || (await registry.MINER_BPS()) !== 500n) {
  console.error('share constants mismatch');
  process.exit(1);
}
if (await registry.armed()) { console.error('registry armed itself'); process.exit(1); }

const armTx = await registry.arm(REWARD, LIVE, NEXT);
const armRcpt = await armTx.wait();
if (!(await registry.armed())) { console.error('arm did not open'); process.exit(1); }
const [payment, live, next] = await Promise.all([
  registry.payment(), registry.liveMining(), registry.nextMining(),
]);
if (payment.toLowerCase() !== REWARD.toLowerCase()) { console.error('payment mismatch'); process.exit(1); }
if (live.toLowerCase() !== LIVE.toLowerCase()) { console.error('live pool mismatch'); process.exit(1); }
if (next.toLowerCase() !== NEXT.toLowerCase()) { console.error('next pool mismatch'); process.exit(1); }

const row = DEPLOYED[String(chain.chainId)];
if (existing && existing.toLowerCase() !== addr.toLowerCase()) row.registryClosedAddress = existing;
row.registryAddress = addr;
row.registryDeployBlock = receipt.blockNumber;
row.registryDeployTx = receipt.hash;
row.registryArmTx = armRcpt.hash;
row.registryArmed = true;
row.registryOperatorBps = 9500;
row.registryMinerBps = 500;
row.registryDeployedAt = new Date().toISOString();
fs.writeFileSync(DEPLOYED_PATH, JSON.stringify(DEPLOYED, null, 2) + '\n');

if (existing && existing.toLowerCase() !== addr.toLowerCase()) chain.contracts.AGENT_REGISTRY_CLOSED = existing;
chain.contracts.AGENT_REGISTRY = addr;
chain.notes = 'Elysium mainnet. MINING_CONTRACT is the live lock. MINING_CONTRACT_Q is the next lock. AGENT_REGISTRY pays the answering computer 95% and splits 5% across the two mining pools by power.';
fs.writeFileSync(CHAINS_PATH, JSON.stringify(CHAINS, null, 2) + '\n');

console.log(JSON.stringify({
  address: addr,
  deployTx: receipt.hash,
  armTx: armRcpt.hash,
  deployBlock: receipt.blockNumber,
  armed: true,
  operatorBps: 9500,
  minerBps: 500,
  live: LIVE,
  next: NEXT,
  closed: existing ?? null,
  bytecodeMatch: true,
}, null, 2));
