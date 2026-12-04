import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ethers } from 'ethers';
import { blankRegistry, failedRegistry, labelOf } from '../lib/registryView.ts';

const chains = JSON.parse(readFileSync(new URL('../config/chains.json', import.meta.url), 'utf8'));
const active = chains.chains[chains.active];

const named = ethers.encodeBytes32String('reader');
assert.equal(labelOf(named), 'reader');
assert.equal(labelOf(ethers.ZeroHash), '');
assert.equal(labelOf('0x1234'), '0x1234…');

const blank = blankRegistry(active.chainId, null);
assert.equal(blank.read, 'ok');
assert.equal(blank.deployed, false);
assert.equal(blank.armed, false);
assert.equal(blank.address, null);
assert.equal(blank.chainId, 99901);
assert.deepEqual(blank.models, []);
assert.deepEqual(blank.rigs, []);
assert.equal(blank.calls, null);
assert.equal(blank.operatorBps, null);
assert.equal(failedRegistry(99901, '0x0000000000000000000000000000000000000001').read, 'failed');
assert.equal(JSON.stringify(blank).includes('sample'), false);
console.log('registry state test passed');
