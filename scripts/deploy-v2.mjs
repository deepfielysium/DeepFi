#!/usr/bin/env node
// Deploy MiningContractV2, wire the reward token, and repoint the registries.
// v1 stays deployed for already-settled claims — nothing is written there.
//
//   node scripts/deploy-v2.mjs            → deploy + wire + update registries
//   node scripts/deploy-v2.mjs --dry      → simulate the deploy + setRewardToken only
//
// After a successful run the site (deployed-contracts.json) and checks
// (chains.json) both point at the new address — commit + push to redeploy.
import 'dotenv/config';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS_PATH = path.join(ROOT, 'config/chains.json');
const DEPLOYED_PATH = path.join(ROOT, 'deployed-contracts.json');
const CHAINS = JSON.parse(fs.readFileSync(CHAINS_PATH, 'utf8'));
const DEPLOYED = JSON.parse(fs.readFileSync(DEPLOYED_PATH, 'utf8'));
const ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/MiningContractV2.sol/MiningContractV2.json'), 'utf8'));

const DRY = process.argv.includes('--dry');
const chain = CHAINS.chains[CHAINS.active];
const rpcUrl = process.env.ALCHEMY_API_KEY
  ? `https://elysium-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : process.env[chain.envRpcVar] || chain.rpc[0];
const provider = new ethers.JsonRpcProvider(rpcUrl, chain.chainId, { staticNetwork: true });
const wallet = new ethers.NonceManager(new ethers.Wallet(process.env.PRIVATE_KEY, provider));
const explorer = chain.explorer;

const TOKEN = chain.contracts.DEEPFI_TOKEN;
const REWARD = chain.contracts.REWARD_TOKEN;
const OLD_MINING = chain.contracts.MINING_CONTRACT;
if (!TOKEN || !REWARD) { console.error('chains.json missing DEEPFI_TOKEN / REWARD_TOKEN'); process.exit(1); }

console.log(`DeepFi v2 deploy — ${chain.name} (${chain.chainId})`);
console.log(`deployer ${await wallet.getAddress()} · balance ${ethers.formatEther(await provider.getBalance(await wallet.getAddress()))} HYPE`);
console.log(`token ${TOKEN} · reward ${REWARD} · old mining ${OLD_MINING}`);

const factory = new ethers.ContractFactory(ART.abi, ART.bytecode.object, wallet);

if (DRY) {
  const deployTx = await factory.getDeployTransaction(TOKEN);
  await provider.estimateGas({ ...deployTx, from: await wallet.getAddress() });
  console.log('[dry] deploy estimate ok');
  process.exit(0);
}

const v2 = await factory.deploy(TOKEN);
const deployRcpt = await v2.waitForDeployment();
const addr = await v2.getAddress();
console.log(`\nv2 deployed: ${addr}\n  ${explorer}/address/${addr}`);

const tx = await v2.setRewardToken(REWARD);
await tx.wait();
const check = new ethers.Contract(addr, [
  'function rewardToken() view returns (address)',
  'function totalStaked() view returns (uint256)',
  'function currentEpoch() view returns (uint256)',
  'function minersCount() view returns (uint256)',
], provider);
const [rt, staked, epoch, miners] = await Promise.all([
  check.rewardToken(), check.totalStaked(), check.currentEpoch(), check.minersCount(),
]);
if (rt.toLowerCase() !== REWARD.toLowerCase()) { console.error('setRewardToken FAILED'); process.exit(1); }
console.log(`rewardToken wired: ${rt}\nepoch ${epoch} · staked ${staked} · miners ${miners}`);

// Registry 1 — the site
DEPLOYED[String(chain.chainId)] = {
  ...DEPLOYED[String(chain.chainId)],
  miningAddress: addr,
  miningAbi: ART.abi,
  deployBlock: deployRcpt.deploymentTransaction() ? undefined : undefined,
  previousMiningAddress: OLD_MINING,
  deployedAt: new Date().toISOString(),
};
const rcpt = await provider.getTransactionReceipt((await v2.deploymentTransaction()).hash);
DEPLOYED[String(chain.chainId)].deployBlock = rcpt.blockNumber;
fs.writeFileSync(DEPLOYED_PATH, JSON.stringify(DEPLOYED, null, 2) + '\n');

// Registry 2 — chains.json pointer + surface
CHAINS.chains[CHAINS.active].contracts.MINING_CONTRACT = addr;
CHAINS.chains[CHAINS.active].expectedSurface.MINING_CONTRACT = [
  'lock(uint256)', 'withdraw()', 'unlockedAmount(address)', 'claim(uint256)',
  'claimBatch(uint256[])', 'emergencyExit()', 'advanceEpoch()', 'setRewardToken(address)',
  'depositReward(uint256)', 'depositRevenue(uint256)', 'trancheCount(address)',
  'trancheOf(address,uint256)', 'getMiningPower(address)', 'getMiningPowerAt(address,uint256)',
  'epochWeight(uint256,address)', 'miners(address)', 'minersCount()',
  'totalStaked()', 'pendingRewardPool()', 'pendingDeepfiPool()', 'pendingNativePool()',
  'currentEpoch()', 'currentEpochStartTime()', 'epochs(uint256)',
];
fs.writeFileSync(CHAINS_PATH, JSON.stringify(CHAINS, null, 2) + '\n');

console.log('\nregistries updated — commit + push to ship the cutover');
console.log('NOTE: v1 stays live for already-settled claims at', OLD_MINING);
