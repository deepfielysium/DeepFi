// Mainnet end to end for the agent marketplace reader.
// Talks to Elysium, then checks the local app says the same thing.
// No sample catalog. A failed chain read is not treated as an empty market.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chains = JSON.parse(readFileSync(path.join(ROOT, 'config/chains.json'), 'utf8'));
const active = chains.chains[chains.active];
const rpcUrl = active.rpc[0];
const base = process.env.REGISTRY_E2E_BASE ?? 'http://127.0.0.1:3000';
const DUMMY = 'No model ran.';

function rpc(method, params) {
  return fetch(rpcUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': 'Mozilla/5.0',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  }).then(async (response) => {
    const body = await response.json();
    if (!response.ok || body.error) throw new Error(body.error?.message || `rpc ${response.status}`);
    return body.result;
  });
}

async function rpcRetry(method, params) {
  let last;
  for (let i = 0; i < 5; i++) {
    try {
      return await rpc(method, params);
    } catch (error) {
      last = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1)));
    }
  }
  throw last;
}

const chainId = Number(await rpcRetry('eth_chainId', []));
assert.equal(chainId, 99901, 'rpc is not Elysium mainnet');
assert.equal(active.chainId, 99901);

const mining = active.contracts.MINING_CONTRACT;
const miningCode = await rpcRetry('eth_getCode', [mining, 'latest']);
assert.ok(miningCode && miningCode !== '0x', 'live mining contract has no code on this rpc');

const configured = active.contracts.AGENT_REGISTRY ?? null;
let armedOnChain = false;
let operatorBps = null;
let minerBps = null;
async function word(data) {
  const raw = await rpcRetry('eth_call', [{ to: configured, data }, 'latest']);
  return BigInt(raw);
}
if (configured) {
  const code = await rpcRetry('eth_getCode', [configured, 'latest']);
  assert.ok(code && code !== '0x', 'configured registry has no code');
  armedOnChain = (await word('0x2f411093')) === 1n;
  if (armedOnChain) {
    operatorBps = Number(await word('0xf53507f2'));
    minerBps = Number(await word('0xf31bf669'));
    assert.equal(operatorBps + minerBps, 10000);
    assert.equal(operatorBps, 9500);
    assert.equal(minerBps, 500);
    const live = '0x' + (await word('0x036e6de5')).toString(16).padStart(40, '0');
    const next = '0x' + (await word('0x98a1bf5a')).toString(16).padStart(40, '0');
    assert.equal(live.toLowerCase(), active.contracts.MINING_CONTRACT.toLowerCase());
    assert.equal(next.toLowerCase(), active.contracts.MINING_CONTRACT_Q.toLowerCase());
  }
}

const apiResponse = await fetch(`${base}/api/registry`, { cache: 'no-store' });
const api = await apiResponse.json();
assert.equal(apiResponse.status, 200);
assert.equal(api.read, 'ok');
assert.equal(api.chainId, 99901);
assert.equal(api.address, configured);
assert.equal(api.deployed, Boolean(configured));
assert.equal(api.armed, armedOnChain);
assert.deepEqual(api.models, []);
assert.deepEqual(api.rigs, []);
assert.equal(api.operatorBps, operatorBps);
assert.equal(api.minerBps, minerBps);
assert.equal(JSON.stringify(api).includes(DUMMY), false);
if (!armedOnChain) assert.equal(api.calls, configured ? 0 : null);

const market = await fetch(`${base}/app/marketplace`, { cache: 'no-store' });
const marketHtml = await market.text();
assert.equal(market.status, 200);
assert.match(marketHtml, /data-registry="ok"/);
assert.match(marketHtml, new RegExp(`data-deployed="${configured ? '1' : '0'}"`));
assert.match(marketHtml, new RegExp(`data-armed="${armedOnChain ? '1' : '0'}"`));
if (armedOnChain) {
  assert.match(marketHtml, new RegExp(`data-operator="${operatorBps}"`));
  assert.match(marketHtml, new RegExp(`data-miner="${minerBps}"`));
}
assert.match(marketHtml, armedOnChain ? /No payment here/ : configured ? /Not open/ : /No address yet/);
assert.match(marketHtml, /<button[^>]*disabled/);
assert.equal(marketHtml.includes('epoch-list'), false);
assert.equal(marketHtml.includes(DUMMY), false);

const home = await fetch(base, { cache: 'no-store' });
const homeHtml = await home.text();
assert.equal(home.status, 200);
assert.match(homeHtml, /id="market-live"/);
assert.match(homeHtml, /data-registry="ok"/);
assert.match(homeHtml, new RegExp(`data-deployed="${configured ? '1' : '0'}"`));
assert.match(homeHtml, new RegExp(`data-armed="${armedOnChain ? '1' : '0'}"`));
assert.equal(homeHtml.includes(DUMMY), false);

console.log('registry mainnet e2e passed');
