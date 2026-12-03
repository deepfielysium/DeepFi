#!/usr/bin/env node
// PQVault ops: Lamport one-time-signature keygen + deploy + release on Elysium.
// The signature is generated OFF-CHAIN in this script and verified ON-CHAIN by
// the contract — the spend is authorized by hash preimages, not ECDSA.
//
//   node scripts/pqvault.mjs keygen                      → fresh seed + commitment
//   node scripts/pqvault.mjs deploy --seed 0x..          → deploy vault for that key
//   node scripts/pqvault.mjs fund --vault 0x.. --amount 0.005
//   node scripts/pqvault.mjs release --vault 0x.. --seed 0x.. --next-seed 0x.. --to 0x.. --amount 0.005
//   node scripts/pqvault.mjs demo                        → full proof run, ~0.002 HYPE gas
//
// Lamport semantics must mirror PQVault.sol exactly:
//   secret[i][b] = keccak(seed‖i‖b); pub[2i+b] = keccak(secret); commitment = keccak(pub)
//   msg = keccak(chainId‖contract‖token‖to‖amount‖nextCommitment); sig[i] = secret[i][bit_i(msg)]
import 'dotenv/config';
import { ethers } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAINS = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/chains.json'), 'utf8'));
const ART = JSON.parse(fs.readFileSync(path.join(ROOT, 'out/PQVault.sol/PQVault.json'), 'utf8'));

const arg = (n, d) => {
  const eq = process.argv.find((a) => a.startsWith(`--${n}=`));
  if (eq) return eq.split('=').slice(1).join('=');
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d;
};
const cmd = process.argv[2];
const log = (...a) => console.log(...a);

const chain = CHAINS.chains[CHAINS.active];
const rpcUrl = arg('rpc', null) || (process.env.ALCHEMY_API_KEY
  ? `https://elysium-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : process.env[chain.envRpcVar] || chain.rpc[0]);
const provider = new ethers.JsonRpcProvider(rpcUrl, chain.chainId, { staticNetwork: true });
const wallet = process.env.PRIVATE_KEY ? new ethers.Wallet(process.env.PRIVATE_KEY, provider) : null;
const sender = wallet ? new ethers.NonceManager(wallet) : null;
const explorer = chain.explorer;

// ---- Lamport math (mirrors test/PQVault.t.sol) ----
const secret = (seed, i, b) => ethers.keccak256(ethers.solidityPacked(['bytes32', 'uint256', 'uint256'], [seed, i, b]));
function pubBlob(seed) {
  const pub = new Array(512);
  for (let i = 0; i < 256; i++) {
    pub[2 * i] = ethers.keccak256(secret(seed, i, 0));
    pub[2 * i + 1] = ethers.keccak256(secret(seed, i, 1));
  }
  return pub;
}
const commitmentOf = (seed) => ethers.keccak256('0x' + pubBlob(seed).map((h) => h.slice(2)).join(''));
function sigFor(seed, msgHash) {
  const m = BigInt(msgHash);
  const sig = new Array(256);
  for (let i = 0; i < 256; i++) sig[i] = secret(seed, i, Number((m >> BigInt(i)) & 1n));
  return sig;
}

const VAULT_IFACE = new ethers.Interface(ART.abi);
const link = (h) => `${explorer}/tx/${h}`;

async function sendTx(label, promise) {
  const tx = await promise;
  const r = await tx.wait();
  log(`${label} → ${link(tx.hash)} (gas ${r.gasUsed})`);
  return r;
}

if (cmd === 'keygen') {
  const seed = ethers.hexlify(ethers.randomBytes(32));
  log(`seed:       ${seed}   (keep private — it IS the spend key)`);
  log(`commitment: ${commitmentOf(seed)}`);
} else if (cmd === 'deploy') {
  const commitment = arg('seed') ? commitmentOf(arg('seed')) : arg('commitment');
  if (!commitment) { console.error('need --seed or --commitment'); process.exit(1); }
  const factory = new ethers.ContractFactory(ART.abi, ART.bytecode.object, sender);
  const vault = await factory.deploy(commitment);
  await vault.waitForDeployment();
  const addr = await vault.getAddress();
  log(`PQVault deployed: ${addr}`);
  log(`  ${explorer}/address/${addr}`);
  log(`  commitment ${commitment}`);
} else if (cmd === 'fund') {
  const vault = ethers.getAddress(arg('vault'));
  const amount = ethers.parseEther(arg('amount'));
  await sendTx(`fund ${arg('amount')} HYPE`, sender.sendTransaction({ to: vault, value: amount }));
} else if (cmd === 'release') {
  const vaultAddr = ethers.getAddress(arg('vault'));
  const seed = arg('seed');
  const nextSeed = arg('next-seed', null);
  const to = ethers.getAddress(arg('to', wallet.address));
  const amount = ethers.parseEther(arg('amount'));
  const token = arg('token', ethers.ZeroAddress);
  if (!seed) { console.error('need --seed'); process.exit(1); }
  const nextCommitment = nextSeed ? commitmentOf(nextSeed) : ethers.ZeroHash;
  const { chainId } = await provider.getNetwork();
  const msgHash = ethers.keccak256(ethers.solidityPacked(
    ['uint256', 'address', 'address', 'address', 'uint256', 'bytes32'],
    [chainId, vaultAddr, token, to, amount, nextCommitment]
  ));
  const pub = pubBlob(seed);
  const sig = sigFor(seed, msgHash);
  const vault = new ethers.Contract(vaultAddr, VAULT_IFACE, sender);
  // simulate first — a bad signature must revert here, not burn gas on-chain
  await vault.release.staticCall(token, to, amount, nextCommitment, pub, sig);
  log('staticCall OK — signature verifies on-chain');
  await sendTx(`release ${arg('amount')} → ${to.slice(0, 10)}…`, vault.release(token, to, amount, nextCommitment, pub, sig));
} else if (cmd === 'demo') {
  // End-to-end public proof: deploy → fund → release back to self. Net cost = gas only.
  const seed = ethers.hexlify(ethers.randomBytes(32));
  const nextSeed = ethers.hexlify(ethers.randomBytes(32));
  log(`demo seed commitment: ${commitmentOf(seed)}`);
  const factory = new ethers.ContractFactory(ART.abi, ART.bytecode.object, sender);
  const vault = await factory.deploy(commitmentOf(seed));
  await vault.waitForDeployment();
  const addr = await vault.getAddress();
  log(`vault: ${addr} — ${explorer}/address/${addr}`);
  const fundAmt = ethers.parseEther('0.003');
  await sendTx('fund 0.003 HYPE', sender.sendTransaction({ to: addr, value: fundAmt }));
  const nextCommitment = commitmentOf(nextSeed);
  const { chainId } = await provider.getNetwork();
  const msgHash = ethers.keccak256(ethers.solidityPacked(
    ['uint256', 'address', 'address', 'address', 'uint256', 'bytes32'],
    [chainId, addr, ethers.ZeroAddress, wallet.address, fundAmt, nextCommitment]
  ));
  const pub = pubBlob(seed);
  const sig = sigFor(seed, msgHash);
  const vc = new ethers.Contract(addr, VAULT_IFACE, sender);
  await vc.release.staticCall(ethers.ZeroAddress, wallet.address, fundAmt, nextCommitment, pub, sig);
  log('staticCall OK — Lamport signature verifies on-chain');
  await sendTx('release (Lamport-signed, back to self)', vc.release(ethers.ZeroAddress, wallet.address, fundAmt, nextCommitment, pub, sig));
  log('done — the spend was authorized by hash preimages, not the wallet key');
} else {
  console.log('usage: pqvault.mjs keygen|deploy|fund|release|demo');
}
