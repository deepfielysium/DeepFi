#!/usr/bin/env node
// DeepFi treasury keeper.
//
// Loop (every KEEPER_INTERVAL_MS, default 30s):
//   1. If MONTRA_HOOK + MONTRA_POOL_ID are set, claim accrued creator fees
//      (tab + pendingCreator) to the treasury wallet — this is the "claim" the
//      user would otherwise have to do by hand.
//   2. If a FeeSplitter is configured, distribute() + collect() the treasury's
//      share (both calls are permissionless on Montra).
//   3. Forward wallet balances into the mining pools: the reward token
//      (wNVDAx) via depositReward, HYPE above the gas reserve via depositRevenue.
//
// Requires PRIVATE_KEY (treasury/deployer wallet). Safe to re-run: every step
// is idempotent and skips empty balances.
import 'dotenv/config';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chains.json'), 'utf8'));
const DEPLOYED = JSON.parse(fs.readFileSync(path.join(ROOT, 'deployed-contracts.json'), 'utf8'));

const ALCHEMY_HOST = { 99901: 'elysium-mainnet.g.alchemy.com', 99801: 'elysium-testnet.g.alchemy.com' };
const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address,address) view returns (uint256)',
  'function approve(address,uint256) returns (bool)',
  'function symbol() view returns (string)',
];
const HOOK_ABI = [
  'function pendingCreator(bytes32) view returns (uint256)',
  'function tab(bytes32) view returns (uint256)',
  'function claim(bytes32 poolId, address to) returns (uint256)',
];
const SPLITTER_ABI = [
  'function distribute() returns (uint256)',
  'function collect(address to, uint256 amount) returns (uint256)',
  'function owed(address) view returns (uint256)',
];

function resolveChain() {
  const name = process.argv.find((a) => a.startsWith('--chain='))?.split('=')[1] ?? CHAINS.active;
  const chain = CHAINS.chains[name];
  if (!chain) throw new Error(`unknown chain "${name}"`);
  const alchemy = process.env.ALCHEMY_API_KEY && ALCHEMY_HOST[chain.chainId]
    ? `https://${ALCHEMY_HOST[chain.chainId]}/v2/${process.env.ALCHEMY_API_KEY}`
    : null;
  return { name, ...chain, rpcUrl: alchemy || process.env[chain.envRpcVar] || chain.rpc[0] };
}

const chain = resolveChain();
const dep = DEPLOYED[String(chain.chainId)] ?? null;
const INTERVAL = Number(process.env.KEEPER_INTERVAL_MS ?? 30_000);
const HYPE_RESERVE = ethers.parseEther(process.env.KEEPER_HYPE_RESERVE ?? '0.05');
const MIN_FORWARD = ethers.parseEther(process.env.KEEPER_MIN_FORWARD ?? '0.001');
const TREASURY = process.env.TREASURY_ADDRESS || null;

const provider = new ethers.JsonRpcProvider(chain.rpcUrl, chain.chainId, { staticNetwork: true });
const wallet = process.env.PRIVATE_KEY ? new ethers.Wallet(process.env.PRIVATE_KEY, provider) : null;
if (!wallet) { console.error('PRIVATE_KEY missing — keeper cannot sign claims'); process.exit(1); }
if (TREASURY && TREASURY.toLowerCase() !== wallet.address.toLowerCase()) {
  console.warn(`warn: TREASURY_ADDRESS ${TREASURY} != signer ${wallet.address} — claim/collect target the signer`);
}

const mining = dep?.miningAddress && dep?.miningAbi
  ? new ethers.Contract(dep.miningAddress, dep.miningAbi, wallet)
  : null;
const hook = process.env.MONTRA_HOOK && process.env.MONTRA_POOL_ID
  ? new ethers.Contract(process.env.MONTRA_HOOK, HOOK_ABI, wallet)
  : null;
const splitter = process.env.MONTRA_SPLITTER
  ? new ethers.Contract(process.env.MONTRA_SPLITTER, SPLITTER_ABI, wallet)
  : null;
const POOL_ID = process.env.MONTRA_POOL_ID;

const log = (...a) => console.log(new Date().toISOString(), ...a);

// The Foreman's real job: settle the hourly epoch when it's due and take the
// 0.1% keeper fee. advanceEpoch is permissionless — anyone can settle, but the
// keeper guarantees it happens on time.
async function settleEpoch() {
  if (!mining) return;
  const [epoch, start] = await Promise.all([mining.currentEpoch(), mining.currentEpochStartTime()]);
  const due = Number(start) + 3600;
  if (Date.now() / 1000 < due) return;
  const tx = await mining.advanceEpoch();
  log(`advanceEpoch #${epoch} → ${tx.hash}`);
  await tx.wait();
  log(`epoch #${epoch} settled — keeper fee earned`);
}

async function claimCreatorFees() {
  if (!hook) return;
  const [tab, pending] = await Promise.all([hook.tab(POOL_ID), hook.pendingCreator(POOL_ID)]);
  if (tab + pending <= 0n) return;
  const tx = await hook.claim(POOL_ID, wallet.address);
  log(`claim ${ethers.formatEther(tab + pending)} quote → ${tx.hash}`);
  await tx.wait();
  log('claim confirmed');
}

async function collectSplitterShare() {
  if (!splitter) return;
  const pending = await splitter.owed(wallet.address);
  const tx1 = await splitter.distribute().catch(() => null); // pulls the pool's claim; reverts harmlessly if nothing new
  if (tx1) { log(`distribute → ${tx1.hash}`); await tx1.wait(); }
  const owedNow = await splitter.owed(wallet.address);
  if (owedNow <= 0n && pending <= 0n) return;
  const tx2 = await splitter.collect(wallet.address, 0n); // 0 = all
  log(`collect ${ethers.formatEther(owedNow)} → ${tx2.hash}`);
  await tx2.wait();
}

async function ensureApprove(token, spender, needed) {
  const allowance = await token.allowance(wallet.address, spender);
  if (allowance >= needed) return;
  const tx = await token.approve(spender, ethers.MaxUint256);
  log(`approve ${await token.symbol().catch(() => 'token')} → ${tx.hash}`);
  await tx.wait();
}

async function forwardRewardToken() {
  if (!mining) return;
  const rewardAddr = await mining.rewardToken();
  if (rewardAddr === ethers.ZeroAddress) return; // setRewardToken not called yet
  const reward = new ethers.Contract(rewardAddr, ERC20_ABI, wallet);
  const bal = await reward.balanceOf(wallet.address);
  if (bal < MIN_FORWARD) return;
  await ensureApprove(reward, dep.miningAddress, bal);
  const tx = await mining.depositReward(bal);
  log(`depositReward ${ethers.formatEther(bal)} → ${tx.hash}`);
  await tx.wait();
}

async function forwardHype() {
  if (!mining) return;
  const bal = await provider.getBalance(wallet.address);
  const excess = bal - HYPE_RESERVE;
  if (excess <= 0n) return;
  const tx = await mining.depositRevenue(0n, { value: excess });
  log(`depositRevenue ${ethers.formatEther(excess)} HYPE → ${tx.hash}`);
  await tx.wait();
}

async function cycle() {
  try {
    await settleEpoch();
    await claimCreatorFees();
    await collectSplitterShare();
    await forwardRewardToken();
    await forwardHype();
  } catch (e) {
    log(`cycle error: ${e.shortMessage ?? e.message}`);
  }
}

log(`DeepFi keeper on ${chain.name} (${chain.chainId}) — wallet ${wallet.address}`);
log(hook ? `claiming Montra pool ${POOL_ID}` : 'MONTRA_HOOK/POOL_ID unset — forwarding only');
log(mining ? `forwarding to mining ${dep.miningAddress}` : 'mining contract not deployed — claim/collect only');
cycle();
setInterval(cycle, INTERVAL);
