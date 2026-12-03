#!/usr/bin/env node
// Deploy a Gnosis Safe on Elysium — the chain has Safe v1.3.0 singleton +
// factory at the canonical addresses (verified on-chain), but no Safe web UI
// serves chainId 99901, so this script is the ops path.
//
//   node scripts/safe.mjs deploy --owners 0xA,0xB,0xC --threshold 2
//   node scripts/safe.mjs predict --owners 0xA,0xB,0xC --threshold 2   (address before deploy)
//   node scripts/safe.mjs info --safe 0xSAFE
//
// Requires PRIVATE_KEY only for deploy (the deployer does NOT have to be an
// owner). Suggest: keeper/ops key + owner key + one cold key = 2-of-3.
import 'dotenv/config';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chains.json'), 'utf8'));

// Canonical Safe v1.3.0 — verified deployed on Elysium.
const SINGLETON = '0xd9Db270c1B5E3Bd161E8c8503c55cEABeE709552';
const FACTORY = '0xa6B71E26C5e0845f74c812102Ca7114b6a896AB2';
const FALLBACK_HANDLER = '0xf48f2B2d2a534e402487b3ee7C18c33Aec0Fe5e4';

const SAFE_IFACE = new ethers.Interface([
  'function setup(address[] _owners, uint256 _threshold, address to, bytes data, address fallbackHandler, address paymentToken, uint256 payment, address paymentReceiver)',
  'function getOwners() view returns (address[])',
  'function getThreshold() view returns (uint256)',
  'function VERSION() view returns (string)',
]);
const FACTORY_IFACE = new ethers.Interface([
  'function createProxyWithNonce(address _singleton, bytes initializer, uint256 saltNonce) returns (address proxy)',
  'function proxyCreationCode() view returns (bytes)',
  'event ProxyCreation(address proxy, address singleton)',
]);

const arg = (name, dflt) => {
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.split('=').slice(1).join('=');
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt;
};

const owners = arg('owners', '').split(',').map((s) => s.trim()).filter(Boolean).map(ethers.getAddress);
const threshold = Number(arg('threshold', '0'));
const saltNonce = BigInt(arg('salt', '0'));
const cmd = process.argv[2];

if (!cmd || owners.length === 0 && cmd !== 'info') {
  console.log('usage: safe.mjs deploy|predict --owners 0x..,0x.. --threshold N [--salt 0]');
  console.log('       safe.mjs info --safe 0x..');
  process.exit(cmd ? 1 : 0);
}
if (cmd !== 'info' && (threshold < 1 || threshold > owners.length)) {
  console.error(`threshold ${threshold} must be 1..${owners.length}`);
  process.exit(1);
}

const chain = CHAINS.chains[CHAINS.active];
const rpcUrl = process.env.ALCHEMY_API_KEY
  ? `https://elysium-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : process.env[chain.envRpcVar] || chain.rpc[0];
const provider = new ethers.JsonRpcProvider(rpcUrl, chain.chainId, { staticNetwork: true });

const initializer = SAFE_IFACE.encodeFunctionData('setup', [
  owners, threshold,
  ethers.ZeroAddress, '0x',          // no delegate-call setup action
  FALLBACK_HANDLER,
  ethers.ZeroAddress, 0n, ethers.ZeroAddress, // no payment
]);

async function predictAddress() {
  const factory = new ethers.Contract(FACTORY, FACTORY_IFACE, provider);
  const creationCode = await factory.proxyCreationCode();
  const initCodeHash = ethers.keccak256(ethers.solidityPacked(['bytes', 'uint256'], [creationCode, SINGLETON.toBigInt?.() ?? BigInt(SINGLETON)]));
  const salt = ethers.keccak256(ethers.solidityPacked(['bytes32', 'uint256'], [ethers.keccak256(initializer), saltNonce]));
  return ethers.getCreate2Address(FACTORY, salt, initCodeHash);
}

async function checkDeployed(addr, label) {
  const code = await provider.getCode(addr);
  if (code === '0x') throw new Error(`${label} ${addr} has no code on ${chain.name}`);
}

if (cmd === 'predict') {
  console.log(`Safe ${threshold}-of-${owners.length} on ${chain.name}:`, await predictAddress());
} else if (cmd === 'info') {
  const addr = ethers.getAddress(arg('safe', ''));
  const safe = new ethers.Contract(addr, SAFE_IFACE, provider);
  const [v, o, t] = await Promise.all([safe.VERSION(), safe.getOwners(), safe.getThreshold()])
    .catch(() => { throw new Error(`${addr} is not an initialized Safe on ${chain.name}`); });
  console.log(`${addr} — Safe v${v}, threshold ${t}-of-${o.length}`);
  o.forEach((x, i) => console.log(`  owner${i}: ${x}`));
} else if (cmd === 'deploy') {
  await Promise.all([checkDeployed(SINGLETON, 'singleton'), checkDeployed(FACTORY, 'factory'), checkDeployed(FALLBACK_HANDLER, 'fallbackHandler')]);
  const predicted = await predictAddress();
  console.log(`deploying ${owners.length}-of-${threshold} Safe → predicted ${predicted}`);
  if (!process.env.PRIVATE_KEY) { console.error('PRIVATE_KEY missing'); process.exit(1); }
  const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const factory = new ethers.Contract(FACTORY, FACTORY_IFACE, wallet);
  console.log(`owners: ${owners.join(', ')}`);
  const tx = await factory.createProxyWithNonce(SINGLETON, initializer, saltNonce);
  const receipt = await tx.wait();
  const ev = receipt.logs.map((l) => { try { return FACTORY_IFACE.parseLog(l); } catch { return null; } }).find(Boolean);
  const deployed = ev?.args?.proxy ?? predicted;
  if (deployed.toLowerCase() !== predicted.toLowerCase()) throw new Error(`address mismatch: ${deployed} != ${predicted}`);
  console.log(`Safe deployed: ${deployed} (tx ${tx.hash})`);
  console.log(`next: KEEPER_SWEEP_TO=${deployed} in .env — held share leaves the hot key every cycle`);
}
