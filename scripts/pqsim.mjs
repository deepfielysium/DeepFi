#!/usr/bin/env node
// Replay the hardened PQVault check on random keys.
// A trial builds one Lamport key, signs one payment on chain 99901,
// then checks three outcomes: the payment passes, one flipped secret
// fails, and the same signature fails for another chain id.
//
//   node scripts/pqsim.mjs            → 1,000,000 trials
//   node scripts/pqsim.mjs 1000       → a shorter replay
//
// Recorded run: 1000000 trials, 1934.1 seconds, no failures.
// That run is a local replay. It is not a million chain receipts.
import { ethers } from 'ethers';
import { keccak_256 } from '@noble/hashes/sha3';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';

const CHAIN = 99901n;
const OTHER = 99902n;
const VAULT = ethers.getBytes('0x8C52473da95d675369F92a04B01ED5Fb011f101F');
const I256 = Array.from({ length: 256 }, (_, i) => {
  const b = new Uint8Array(32);
  b[31] = i;
  return b;
});
const BIT = [new Uint8Array(32), (() => { const b = new Uint8Array(32); b[31] = 1; return b; })()];

const secretOf = (seed, i, bit) => {
  const buf = new Uint8Array(96);
  buf.set(seed, 0);
  buf.set(I256[i], 32);
  buf.set(BIT[bit], 64);
  return keccak_256(buf);
};

function key(seed) {
  const pub = new Uint8Array(16384);
  const sec = new Array(512);
  for (let i = 0; i < 256; i++) {
    const s0 = secretOf(seed, i, 0);
    const s1 = secretOf(seed, i, 1);
    sec[2 * i] = s0;
    sec[2 * i + 1] = s1;
    pub.set(keccak_256(s0), i * 64);
    pub.set(keccak_256(s1), i * 64 + 32);
  }
  return { pub, sec, commitment: keccak_256(pub) };
}

function message(chainId, to, amount, next) {
  const buf = new Uint8Array(156);
  const chain = buf.subarray(0, 32);
  let c = chainId;
  for (let i = 31; i >= 0; i--) { chain[i] = Number(c & 0xffn); c >>= 8n; }
  buf.set(VAULT, 32);
  buf.set(to, 72);
  const amt = buf.subarray(92, 124);
  let a = amount;
  for (let i = 31; i >= 0; i--) { amt[i] = Number(a & 0xffn); a >>= 8n; }
  buf.set(next, 124);
  return keccak_256(buf);
}

function sign(sec, msg) {
  let m = BigInt('0x' + Buffer.from(msg).toString('hex'));
  const sig = new Array(256);
  for (let i = 0; i < 256; i++) {
    sig[i] = sec[2 * i + Number(m & 1n)];
    m >>= 1n;
  }
  return sig;
}

function verify(pub, sig, msg) {
  let m = BigInt('0x' + Buffer.from(msg).toString('hex'));
  let good = 0;
  for (let i = 0; i < 256; i++) {
    const bit = Number(m & 1n);
    const got = keccak_256(sig[i]);
    const off = i * 64 + bit * 32;
    let same = 1;
    for (let j = 0; j < 32; j++) same &= got[j] === pub[off + j];
    good += same;
    m >>= 1n;
  }
  return good;
}

function trial() {
  const cur = key(ethers.randomBytes(32));
  let next = ethers.randomBytes(32);
  const same = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);
  while (same(next, cur.commitment) || next.every((byte) => byte === 0)) next = ethers.randomBytes(32);
  const to = ethers.randomBytes(20);
  const amount = BigInt('0x' + Buffer.from(ethers.randomBytes(8)).toString('hex'));
  const msg = message(CHAIN, to, amount, next);
  const sig = sign(cur.sec, msg);
  if (verify(cur.pub, sig, msg) !== 256) throw new Error('valid signature failed');
  const bad = sig.slice();
  const flipped = new Uint8Array(bad[0]);
  flipped[31] ^= 1;
  bad[0] = flipped;
  if (verify(cur.pub, bad, msg) === 256) throw new Error('flipped secret passed');
  if (verify(cur.pub, sig, message(OTHER, to, amount, next)) === 256) throw new Error('other chain id passed');
}

function crossCheck() {
  const seed = ethers.randomBytes(32);
  const seedHex = ethers.hexlify(seed);
  const cur = key(seed);
  const next = ethers.randomBytes(32);
  const to = ethers.randomBytes(20);
  const amount = 123456789n;
  const msg = message(CHAIN, to, amount, next);
  const viaEthers = ethers.keccak256(ethers.solidityPacked(
    ['uint256', 'address', 'address', 'address', 'uint256', 'bytes32'],
    [CHAIN, ethers.hexlify(VAULT), ethers.ZeroAddress, ethers.getAddress(ethers.hexlify(to)), amount, ethers.hexlify(next)],
  ));
  if (ethers.hexlify(msg) !== viaEthers) throw new Error('message encoding does not match the contract');
  const sec = ethers.keccak256(ethers.solidityPacked(['bytes32', 'uint256', 'uint256'], [seedHex, 0, 0]));
  if (ethers.hexlify(secretOf(seed, 0, 0)) !== sec) throw new Error('secret encoding does not match the contract');
  if (verify(cur.pub, sign(cur.sec, msg), msg) !== 256) throw new Error('cross-check signature failed');
}

if (!isMainThread) {
  const n = workerData;
  for (let i = 0; i < n; i++) trial();
  parentPort.postMessage(n);
} else {
  const trials = Number(process.argv[2] || 1_000_000);
  crossCheck();
  const cores = Math.min(availableParallelism(), 8);
  const base = Math.floor(trials / cores);
  const extra = trials % cores;
  const t0 = Date.now();
  const counts = await Promise.all(Array.from({ length: cores }, (_, i) => new Promise((resolve, reject) => {
    const n = base + (i < extra ? 1 : 0);
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: n });
    worker.once('message', resolve);
    worker.once('error', reject);
  })));
  const done = counts.reduce((sum, n) => sum + n, 0);
  const seconds = Number(((Date.now() - t0) / 1000).toFixed(1));
  console.log(`${done} trials in ${seconds}s. Valid signatures passed. Flipped secrets and other chain ids failed.`);
}
