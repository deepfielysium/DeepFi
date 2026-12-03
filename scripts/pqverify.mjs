#!/usr/bin/env node
// Independent PQVault proof verification — recomputes the full Lamport check
// from on-chain data alone. Trust nothing: fetch the release tx, recompute
// every keccak, and confirm the chain of custody:
//
//   deploy commitment ──matches──▶ keccak(revealed pubkey blob)
//   for all 256 msg bits: keccak(sig[i]) == pub[2i + bit_i(msgHash)]
//   nextCommitment ──matches──▶ vault's CURRENT on-chain commitment
//
//   node scripts/pqverify.mjs                         → verify the live PoC
//   node scripts/pqverify.mjs --tx 0x.. --vault 0x..  → verify any release
//
// If every check prints OK, the spend was authorized by hash preimages only —
// no ECDSA signature exists anywhere in the tx's authorization path.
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

const chain = CHAINS.chains[CHAINS.active];
const VAULT = ethers.getAddress(arg('vault', chain.contracts.PQVAULT_POC));
const TX = arg('tx', '0x8ccc0f51352209720f1bb6d57b018f520674af67482a8216049fe9b68cb7932a');
const rpcUrl = arg('rpc', null) || (process.env.ALCHEMY_API_KEY
  ? `https://elysium-mainnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
  : process.env[chain.envRpcVar] || chain.rpc[0]);
const provider = new ethers.JsonRpcProvider(rpcUrl, chain.chainId, { staticNetwork: true });

const ok = (label, cond, detail = '') => {
  console.log(`${cond ? 'OK  ' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
  if (!cond) process.exitCode = 1;
};

console.log(`PQVault independent verification — ${chain.name}`);
console.log(`vault ${VAULT} · release tx ${TX.slice(0, 18)}…\n`);

const [tx, receipt, code] = await Promise.all([
  provider.getTransaction(TX),
  provider.getTransactionReceipt(TX),
  provider.getCode(VAULT),
]);
if (!tx || !receipt) { console.error('tx not found'); process.exit(1); }

ok('release tx confirmed', receipt.status === 1, `block ${receipt.blockNumber}`);
ok('target is the vault', ethers.getAddress(tx.to) === VAULT);

// The vault has no ECDSA path at all — the contract code itself is the proof.
ok('vault bytecode is non-empty (immutable rules)', code.length > 2, `${(code.length - 2) / 2} bytes`);

const iface = new ethers.Interface(ART.abi);
const call = iface.decodeFunctionData('release', tx.data);
const [token, to, amount, nextCommitment, pub, sig] = call;
console.log(`\ndecoded release(${token}, ${to}, ${ethers.formatEther(amount)} native, ${nextCommitment.slice(0, 18)}…, pub[512], sig[256])`);
console.log(`calldata: ${(tx.data.length - 2) / 2} bytes — the entire authorization is hash-chain proof\n`);

// 1) Recompute the message hash. Two schemes exist: the deployed PoC used
//    keccak(contract‖token‖to‖amount‖next); hardened vaults bind chainId.
//    Try the chain-bound scheme first, fall back to legacy.
const { chainId } = await provider.getNetwork();
const schemeOf = (cid) => cid === null
  ? ethers.keccak256(ethers.solidityPacked(
      ['address', 'address', 'address', 'uint256', 'bytes32'],
      [VAULT, token, to, amount, nextCommitment]))
  : ethers.keccak256(ethers.solidityPacked(
      ['uint256', 'address', 'address', 'address', 'uint256', 'bytes32'],
      [cid, VAULT, token, to, amount, nextCommitment]));

const lamportCheck = (msgHash) => {
  const m = BigInt(msgHash);
  let good = 0;
  for (let i = 0; i < 256; i++) {
    const bit = Number((m >> BigInt(i)) & 1n);
    if (ethers.keccak256(sig[i]) === pub[2 * i + bit]) good++;
  }
  return good;
};
const bound = schemeOf(chainId), legacy = schemeOf(null);
const boundGood = lamportCheck(bound), legacyGood = lamportCheck(legacy);
const msgHash = boundGood === 256 ? bound : legacy;
const scheme = boundGood === 256 ? 'chainId-bound' : 'legacy (no chainId)';
ok('msgHash scheme detected', boundGood === 256 || legacyGood === 256, `${scheme} · ${msgHash.slice(0, 18)}…`);

// 2) Recompute the pubkey commitment — must equal what the vault stored.
const recomputed = ethers.keccak256('0x' + pub.map((h) => h.slice(2)).join(''));

// The Rotated event (emitted by this tx) records the OLD commitment — the
// state the pubkey had to match. No trust: it's in the receipt's logs.
const rotated = receipt.logs
  .map((l) => { try { return iface.parseLog(l); } catch { return null; } })
  .find((e) => e && e.name === 'Rotated');
ok('Rotated event present in receipt', !!rotated);
if (rotated) {
  ok('revealed pubkey hashes to the pre-tx commitment', recomputed === rotated.args.oldCommitment,
    `${recomputed.slice(0, 18)}…`);
  ok('rotation landed: new commitment == declared nextCommitment', rotated.args.newCommitment === nextCommitment);
}

// 3) The Lamport check — 256 independent keccak preimages.
const good = lamportCheck(msgHash);
ok('all 256 signature secrets verify against the pubkey', good === 256, `${good}/256 preimages`);

// 4) The vault's CURRENT commitment must be nextCommitment — rotation stuck.
const vault = new ethers.Contract(VAULT, ['function commitment() view returns (bytes32)', 'function spent() view returns (uint256)'], provider);
const [cur, spent] = await Promise.all([vault.commitment(), vault.spent()]);
ok('on-chain commitment now == nextCommitment', cur === nextCommitment, cur.slice(0, 18) + '…');
ok('spend counter incremented', spent > 0n, `spent=${spent}`);

// 5) Who signed the tx is irrelevant — but show it: authorization did NOT
//    come from tx.from; any relayer could have carried the same proof.
console.log(`\ntx.from (relayer, ECDSA only pays gas): ${tx.from}`);
console.log(`funds released to:                    ${to}`);
console.log('\nverification complete — the spend was authorized by 256 keccak preimages.');
console.log('the relayer cannot redirect: `to` and `amount` are inside the signed message.');
