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
// Opt-ins: by default the keeper only forwards what it claimed itself, so it
// never sweeps unrelated wallet funds or the HYPE it needs for gas.
const FORWARD_HYPE = process.env.KEEPER_FORWARD_HYPE === '1';
const FORWARD_WALLET = process.env.KEEPER_FORWARD_WALLET === '1';
let owedForward = 0n; // reward token claimed this run, not yet deposited
let lastHold = -1n;

const provider = new ethers.JsonRpcProvider(chain.rpcUrl, chain.chainId, { staticNetwork: true });
// --dry: no transactions. Every write is eth_call-simulated from the keeper
// address instead, so a mainnet run proves each step would succeed.
const DRY = process.argv.includes('--dry');
const wallet = process.env.PRIVATE_KEY
  ? new ethers.Wallet(process.env.PRIVATE_KEY, provider)
  : DRY && TREASURY ? new ethers.VoidSigner(TREASURY, provider) : null;
if (!wallet) { console.error('PRIVATE_KEY missing — keeper cannot sign claims'); process.exit(1); }
if (TREASURY && TREASURY.toLowerCase() !== wallet.address.toLowerCase()) {
  console.warn(`warn: TREASURY_ADDRESS ${TREASURY} != signer ${wallet.address} — claim/collect target the signer`);
}

const mining = dep?.miningAddress && dep?.miningAbi
  ? new ethers.Contract(dep.miningAddress, dep.miningAbi, wallet)
  : null;
// Registry is canonical; envs can override (e.g. a new pool before a redeploy).
const HOOK_ADDR = process.env.MONTRA_HOOK ?? chain.contracts?.MONTRA_HOOK;
const POOL_ID = process.env.MONTRA_POOL_ID ?? chain.contracts?.MONTRA_POOL_ID;
const hook = HOOK_ADDR && POOL_ID
  ? new ethers.Contract(HOOK_ADDR, HOOK_ABI, wallet)
  : null;
const splitter = process.env.MONTRA_SPLITTER
  ? new ethers.Contract(process.env.MONTRA_SPLITTER, SPLITTER_ABI, wallet)
  : null;

const log = (...a) => console.log(new Date().toISOString(), ...a);

async function send(label, method, args = [], overrides = {}) {
  if (DRY) {
    await method.staticCall(...args, overrides);
    log(`[dry] ${label} — simulated OK, not sent`);
    return;
  }
  const tx = await method(...args, overrides);
  log(`${label} → ${tx.hash}`);
  await tx.wait();
}

// The Foreman's real job: settle the hourly epoch when it's due and take the
// 0.1% keeper fee. advanceEpoch is permissionless — anyone can settle, but the
// keeper guarantees it happens on time.
async function settleEpoch() {
  if (!mining) return;
  const [epoch, start] = await Promise.all([mining.currentEpoch(), mining.currentEpochStartTime()]);
  const due = Number(start) + 3600;
  if (Date.now() / 1000 < due) return;
  await send(`advanceEpoch #${epoch}`, mining.advanceEpoch);
}

async function rewardTokenContract() {
  if (!mining) return null;
  const addr = await mining.rewardToken();
  return addr === ethers.ZeroAddress ? null : new ethers.Contract(addr, ERC20_ABI, wallet);
}

// Credits only the balance delta a claim actually produced to owedForward.
async function trackDelta(fn) {
  const reward = await rewardTokenContract();
  const before = reward ? await reward.balanceOf(wallet.address) : 0n;
  await fn();
  if (!reward) return;
  const delta = (await reward.balanceOf(wallet.address)) - before;
  if (delta > 0n) owedForward += delta;
}

async function claimCreatorFees() {
  if (!hook) return;
  const [tab, pending] = await Promise.all([hook.tab(POOL_ID), hook.pendingCreator(POOL_ID)]);
  if (tab + pending < MIN_FORWARD) return;
  await trackDelta(async () => {
    await send(`claim ${ethers.formatEther(tab + pending)} creator fees`, hook.claim, [POOL_ID, wallet.address]);
  });
}

async function collectSplitterShare() {
  if (!splitter) return;
  const pending = await splitter.owed(wallet.address);
  await send('distribute', splitter.distribute).catch(() => null); // reverts harmlessly if nothing new
  const owedNow = await splitter.owed(wallet.address);
  if (owedNow <= 0n && pending <= 0n) return;
  await trackDelta(async () => {
    await send(`collect ${ethers.formatEther(owedNow)}`, splitter.collect, [wallet.address, 0n]); // 0 = all
  });
}

async function ensureApprove(token, spender, needed) {
  const allowance = await token.allowance(wallet.address, spender);
  if (allowance >= needed) return;
  await send(`approve ${await token.symbol().catch(() => 'token')}`, token.approve, [spender, ethers.MaxUint256]);
}

async function forwardRewardToken() {
  const reward = await rewardTokenContract();
  if (!reward) return; // setRewardToken not called yet
  // With zero miners the pool carries forward, and the first wallet to lock
  // right before endTime would take all of it. Hold funds until miners exist.
  const bal = await reward.balanceOf(wallet.address);
  if ((await mining.minersCount()) === 0n) {
    if (bal >= MIN_FORWARD && bal !== lastHold) log(`hold ${ethers.formatEther(bal)} wNVDAx — 0 active miners, deposit waits for the first lock`);
    lastHold = bal;
    return;
  }
  const amount = FORWARD_WALLET ? bal : (owedForward < bal ? owedForward : bal);
  if (amount < MIN_FORWARD) return;
  await ensureApprove(reward, dep.miningAddress, amount);
  if (DRY && (await reward.allowance(wallet.address, dep.miningAddress)) < amount) {
    log(`[dry] depositReward ${ethers.formatEther(amount)} — skipped simulation (needs approve first)`);
    return;
  }
  await send(`depositReward ${ethers.formatEther(amount)}`, mining.depositReward, [amount]);
  owedForward = owedForward > amount ? owedForward - amount : 0n;
}

async function forwardHype() {
  if (!mining) return;
  const bal = await provider.getBalance(wallet.address);
  if (bal < HYPE_RESERVE) log(`warn: gas wallet ${ethers.formatEther(bal)} HYPE < reserve ${ethers.formatEther(HYPE_RESERVE)} — top up`);
  if (!FORWARD_HYPE || (await mining.minersCount()) === 0n) return;
  const excess = bal - HYPE_RESERVE;
  if (excess < MIN_FORWARD) return;
  await send(`depositRevenue ${ethers.formatEther(excess)} HYPE`, mining.depositRevenue, [0n], { value: excess });
}

// Each step isolated: a revert in one (e.g. settle racing another caller)
// must not skip fee claims or forwarding for the whole cycle.
let running = false;
async function cycle() {
  if (running) return; // a slow tx.wait() must not overlap the next tick
  running = true;
  for (const [name, step] of [['settle', settleEpoch], ['claim', claimCreatorFees], ['collect', collectSplitterShare], ['forward', forwardRewardToken], ['hype', forwardHype]]) {
    try { await step(); } catch (e) { log(`${name} error: ${e.shortMessage ?? e.message}`); }
  }
  running = false;
}

log(`DeepFi keeper on ${chain.name} (${chain.chainId}) — wallet ${wallet.address}`);
log(hook ? `claiming Montra pool ${POOL_ID}` : 'MONTRA_HOOK/POOL_ID unset — forwarding only');
log(mining ? `forwarding to mining ${dep.miningAddress}` : 'mining contract not deployed — claim/collect only');
log(`forward: ${FORWARD_WALLET ? 'whole wallet balance' : 'claimed fees only'} · HYPE ${FORWARD_HYPE ? 'on' : 'off (gas reserve kept)'}`);
if (DRY) {
  log('[dry] one cycle, no transactions');
  await cycle();
} else {
  cycle();
  setInterval(cycle, INTERVAL);
}
