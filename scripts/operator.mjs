#!/usr/bin/env node
// Operator process for a VPS. This is not the 32GB card.
//
// While this process can reach OPERATOR_BACKEND, it refreshes the rig
// heartbeat. pay() can take wNVDAx only inside that window. When the
// process stops, or the backend stops answering, the heartbeat is cleared
// and a new payment is not taken.
//
// An answer is submitted only when the backend returns a non-empty body.
// This process does not invent one. The chain stores the hash of that body.
// Answering does not pay. The caller can refund a bad answer for REVIEW.
// After that hour, anyone can settle the same split.
//
// OPERATOR_KEY signs the beat and the answer. It is read from the environment
// and never printed. The registry has no address until it is deployed, so
// OPERATOR_REGISTRY is required and is not read from chains.json.
import 'dotenv/config';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chains.json'), 'utf8'));

const ABI = [
  'function HEARTBEAT() view returns (uint256)',
  'function callCount() view returns (uint256)',
  'function calls(uint256) view returns (address caller, uint256 modelId, uint256 rigId, uint256 escrow, bytes32 answer, bool served, bool refunded, uint64 answeredAt)',
  'function isServing(uint256 rigId) view returns (bool)',
  'function rigs(uint256 rigId) view returns (address operator, bytes32 label, uint64 beat)',
  'function beat(uint256 rigId)',
  'function setServing(uint256 rigId, bool on)',
  'function serve(uint256 callId, bytes32 answer)',
];

function chainOf() {
  const name = process.argv.find((a) => a.startsWith('--chain='))?.split('=')[1] ?? CHAINS.active;
  const chain = CHAINS.chains[name];
  if (!chain) throw new Error(`unknown chain "${name}"`);
  return { name, ...chain, rpcUrl: process.env[chain.envRpcVar] || chain.rpc[0] };
}

const chain = chainOf();
const registryAddress = process.env.OPERATOR_REGISTRY ?? '';
const rigId = process.env.OPERATOR_RIG ?? '';
const backend = process.env.OPERATOR_BACKEND ?? '';
const intervalMs = Number(process.env.OPERATOR_INTERVAL_MS ?? 20_000);

if (!process.env.OPERATOR_KEY) {
  console.error('OPERATOR_KEY missing. Refusing to start.');
  process.exit(1);
}
if (!ethers.isAddress(registryAddress)) {
  console.error('OPERATOR_REGISTRY missing. The registry is not deployed, so there is no address in the chain file.');
  process.exit(1);
}
if (!/^[0-9]+$/.test(rigId) || rigId === '0') {
  console.error('OPERATOR_RIG missing.');
  process.exit(1);
}
if (!backend) {
  console.error('OPERATOR_BACKEND missing. Refusing to beat, because a beat with no answer would take payment and hold it.');
  process.exit(1);
}

const provider = new ethers.JsonRpcProvider(chain.rpcUrl, chain.chainId, { staticNetwork: true });
const wallet = new ethers.Wallet(process.env.OPERATOR_KEY, provider);
const registry = new ethers.Contract(ethers.getAddress(registryAddress), ABI, wallet);
let stopped = false;
let beating = false;

async function backendUp() {
  const response = await fetch(`${backend.replace(/\/$/, '')}/health`, { signal: AbortSignal.timeout(5_000) });
  return response.ok;
}

async function answerBody(callId, modelId) {
  const response = await fetch(`${backend.replace(/\/$/, '')}/answer`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ callId: callId.toString(), modelId: modelId.toString() }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) return '';
  const payload = await response.json();
  return typeof payload.content === 'string' ? payload.content : '';
}

async function stop(reason) {
  if (stopped) return;
  stopped = true;
  console.error(reason);
  if (beating) {
    beating = false;
    try {
      const tx = await registry.setServing(rigId, false);
      await tx.wait();
      console.error(`rig ${rigId} heartbeat cleared`);
    } catch (error) {
      console.error(`could not clear the heartbeat: ${error.shortMessage ?? error.message ?? 'failed'}`);
    }
  }
  process.exit(0);
}

async function tick() {
  let up = false;
  try {
    up = await backendUp();
  } catch {
    up = false;
  }
  if (!up) {
    if (beating) {
      const tx = await registry.setServing(rigId, false);
      await tx.wait();
      beating = false;
      console.error(`backend down. rig ${rigId} heartbeat cleared. new payments are not taken.`);
    }
    return;
  }
  const [, , lastBeat] = await registry.rigs(rigId);
  const heartbeat = await registry.HEARTBEAT();
  const block = await provider.getBlock('latest');
  const freshFor = Number(lastBeat) + Number(heartbeat) - block.timestamp;
  // Refresh while more than one loop still remains, so a living process
  // does not pass through a moment where payment is refused.
  if (freshFor < Math.ceil(intervalMs / 1000) + 30) {
    const tx = await registry.beat(rigId);
    await tx.wait();
    beating = true;
    console.error(`rig ${rigId} heartbeat refreshed`);
  }
  const count = await registry.callCount();
  for (let i = 1n; i <= count; i++) {
    const call = await registry.calls(i);
    if (call.rigId !== BigInt(rigId) || call.served || call.refunded || call.escrow === 0n || call.answeredAt !== 0n) continue;
    const content = await answerBody(i, call.modelId);
    if (content.length === 0) {
      console.error(`call ${i} has no answer yet. it stays refundable.`);
      continue;
    }
    if (!(await registry.isServing(rigId))) {
      const refresh = await registry.beat(rigId);
      await refresh.wait();
      beating = true;
    }
    const tx = await registry.serve(i, ethers.keccak256(ethers.toUtf8Bytes(content)));
    await tx.wait();
    console.error(`call ${i} answered. the payment stays in escrow.`);
  }
}

process.on('SIGINT', () => { stop('stopping'); });
process.on('SIGTERM', () => { stop('stopping'); });

const code = await provider.getCode(registryAddress);
if (code === '0x') {
  console.error('OPERATOR_REGISTRY has no code. Refusing to beat.');
  process.exit(1);
}
console.error(`operator ${wallet.address} on ${chain.name}. registry ${ethers.getAddress(registryAddress)}.`);
while (!stopped) {
  try {
    await tick();
  } catch (error) {
    console.error(error.shortMessage ?? error.message ?? 'tick failed');
  }
  await new Promise((resolve) => setTimeout(resolve, intervalMs));
}
