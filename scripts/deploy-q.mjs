#!/usr/bin/env node
// Deploy MiningContractQ beside the live mining contract.
// Does not replace MINING_CONTRACT or miningAddress. Existing locks stay where they are.
//
//   node scripts/deploy-q.mjs            → deploy + setRewardToken + record the address
//   node scripts/deploy-q.mjs --prove    → also lock the minimum as an on-chain receipt
//   node scripts/deploy-q.mjs --dry      → estimate the deploy only
//
// The one-time key for --prove is written to .pq-signed/ and is never printed.
import 'dotenv/config';
import crypto from 'node:crypto';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS_PATH = path.join(ROOT, 'config/chains.json');
const DEPLOYED_PATH = path.join(ROOT, 'deployed-contracts.json');
const ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/MiningContractQ.sol/MiningContractQ.json'), 'utf8'));
const CHAINS = JSON.parse(fs.readFileSync(CHAINS_PATH, 'utf8'));
const DEPLOYED = JSON.parse(fs.readFileSync(DEPLOYED_PATH, 'utf8'));

const DRY = process.argv.includes('--dry');
const PROVE = process.argv.includes('--prove');
const chain = CHAINS.chains[CHAINS.active];
const TOKEN = chain.contracts.DEEPFI_TOKEN;
const REWARD = chain.contracts.REWARD_TOKEN;
const LIVE = chain.contracts.MINING_CONTRACT;
const MIN_LOCK = 1000n * 10n ** 18n;
const SEED_PATH = path.join(ROOT, '.pq-signed/mining-q-proof.json');

if (!process.env.PRIVATE_KEY) { console.error('PRIVATE_KEY missing'); process.exit(1); }
if (!TOKEN || !REWARD || !LIVE) { console.error('chains.json missing token, reward, or live mining'); process.exit(1); }
if (chain.contracts.MINING_CONTRACT_Q && !process.argv.includes('--force')) {
  console.error(`MINING_CONTRACT_Q already set: ${chain.contracts.MINING_CONTRACT_Q}`);
  process.exit(1);
}

const rpcUrl = process.env.ALCHEMY_API_KEY
  ? `https://elysium-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : process.env[chain.envRpcVar] || chain.rpc[0];
const req = new ethers.FetchRequest(rpcUrl);
req.setHeader('User-Agent', 'Mozilla/5.0');
const provider = new ethers.JsonRpcProvider(req, chain.chainId, { staticNetwork: true });
const wallet = new ethers.NonceManager(new ethers.Wallet(process.env.PRIVATE_KEY, provider));
const explorer = chain.explorer;
const from = await wallet.getAddress();

function commitmentOf(seed) {
  const words = [];
  for (let i = 0; i < 256; i++) {
    for (const bit of [0, 1]) {
      const secret = ethers.keccak256(ethers.solidityPacked(['bytes32', 'uint256', 'uint256'], [seed, i, bit]));
      words.push(ethers.keccak256(secret).slice(2));
    }
  }
  return ethers.keccak256('0x' + words.join(''));
}

function bytecodeMatches(onchain, token) {
  const deployed = ART.deployedBytecode;
  const local = Buffer.from(deployed.object.slice(2), 'hex');
  const live = Buffer.from(onchain.slice(2), 'hex');
  const refs = deployed.immutableReferences || {};
  const word = Buffer.from(ethers.zeroPadValue(token, 32).slice(2), 'hex');
  for (const slots of Object.values(refs)) {
    for (const slot of slots) {
      word.subarray(32 - slot.length).copy(local, slot.start);
    }
  }
  return local.length === live.length && local.equals(live);
}

console.log(`MiningContractQ deploy — ${chain.name} (${chain.chainId})`);
console.log(`deployer ${from}`);
console.log(`live mining stays ${LIVE}`);

const factory = new ethers.ContractFactory(ART.abi, ART.bytecode.object, wallet);
if (DRY) {
  const deployTx = await factory.getDeployTransaction(TOKEN);
  const gas = await provider.estimateGas({ ...deployTx, from });
  console.log(`[dry] deploy gas ${gas}`);
  process.exit(0);
}

const q = await factory.deploy(TOKEN);
const deployRcpt = await q.deploymentTransaction().wait();
const addr = await q.getAddress();
console.log(`deployed ${addr}`);
console.log(`${explorer}/tx/${deployRcpt.hash}`);

const wire = await q.setRewardToken(REWARD);
const wireRcpt = await wire.wait();
console.log(`reward token tx ${explorer}/tx/${wireRcpt.hash}`);

const view = new ethers.Contract(addr, ART.abi, provider);
const [deepfiToken, rewardToken, code] = await Promise.all([
  view.deepfiToken(),
  view.rewardToken(),
  provider.getCode(addr),
]);
const match = bytecodeMatches(code, TOKEN);
if (deepfiToken.toLowerCase() !== TOKEN.toLowerCase()) { console.error('token mismatch'); process.exit(1); }
if (rewardToken.toLowerCase() !== REWARD.toLowerCase()) { console.error('reward mismatch'); process.exit(1); }
if (!match) { console.error('bytecode mismatch'); process.exit(1); }
console.log('bytecode match true');

const row = DEPLOYED[String(chain.chainId)];
row.miningQAddress = addr;
row.miningQAbi = ART.abi;
row.miningQDeployBlock = deployRcpt.blockNumber;
row.miningQDeployTx = deployRcpt.hash;
row.miningQRewardTx = wireRcpt.hash;
row.miningQDeployedAt = new Date().toISOString();
fs.writeFileSync(DEPLOYED_PATH, JSON.stringify(DEPLOYED, null, 2) + '\n');

const active = CHAINS.chains[CHAINS.active];
active.contracts.MINING_CONTRACT_Q = addr;
active.notes = 'Elysium mainnet. MINING_CONTRACT is the live lock. MINING_CONTRACT_Q is the next lock.';
fs.writeFileSync(CHAINS_PATH, JSON.stringify(CHAINS, null, 2) + '\n');

const proof = {
  address: addr,
  deployTx: deployRcpt.hash,
  rewardTx: wireRcpt.hash,
  deployBlock: deployRcpt.blockNumber,
  deepfiToken,
  rewardToken,
  bytecodeMatch: match,
  liveMiningUnchanged: LIVE,
};

if (PROVE) {
  const token = new ethers.Contract(TOKEN, [
    'function balanceOf(address) view returns (uint256)',
    'function approve(address,uint256) returns (bool)',
    'function allowance(address,address) view returns (uint256)',
  ], wallet);
  const liquid = await token.balanceOf(from);
  if (liquid < MIN_LOCK) {
    proof.lock = 'skipped';
    proof.liquid = liquid.toString();
  } else {
    if (fs.existsSync(SEED_PATH)) { console.error('proof key file already exists'); process.exit(1); }
    const seed = ethers.hexlify(crypto.randomBytes(32));
    const commitment = commitmentOf(seed);
    fs.mkdirSync(path.dirname(SEED_PATH), { recursive: true });
    fs.writeFileSync(SEED_PATH, JSON.stringify({
      contract: addr,
      miner: from,
      amount: MIN_LOCK.toString(),
      commitment,
      seed,
    }, null, 2) + '\n', { mode: 0o600 });
    fs.chmodSync(SEED_PATH, 0o600);
    const approveTx = await token.approve(addr, MIN_LOCK);
    const approveRcpt = await approveTx.wait();
    const lockTx = await q.lock(MIN_LOCK, commitment);
    const lockRcpt = await lockTx.wait();
    const [miner, count, stored] = await Promise.all([
      view.miners(from),
      view.minersCount(),
      view.commitment(from),
    ]);
    if (stored.toLowerCase() !== commitment.toLowerCase()) { console.error('commitment mismatch'); process.exit(1); }
    proof.approveTx = approveRcpt.hash;
    proof.lockTx = lockRcpt.hash;
    proof.lockBlock = lockRcpt.blockNumber;
    proof.commitment = commitment;
    proof.staked = miner.lockedAmount.toString();
    proof.minersCount = count.toString();
    proof.seedFile = '.pq-signed/mining-q-proof.json';
    row.miningQProofTx = lockRcpt.hash;
    row.miningQProofCommitment = commitment;
    fs.writeFileSync(DEPLOYED_PATH, JSON.stringify(DEPLOYED, null, 2) + '\n');
  }
}

console.log(JSON.stringify(proof, null, 2));
