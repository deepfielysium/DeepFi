const fs = require('fs');
const path = require('path');
const solc = require('solc');
const { ethers } = require('ethers');
require('dotenv').config();

const CHAINS = require('../config/chains.json');

function resolveChain() {
  const arg = process.argv.find((a) => a.startsWith('--chain='))?.split('=')[1]
    || (process.argv.includes('--chain') ? process.argv[process.argv.indexOf('--chain') + 1] : null)
    || CHAINS.active;
  const chain = CHAINS.chains[arg];
  if (!chain) throw new Error(`unknown chain "${arg}" — known: ${Object.keys(CHAINS.chains).join(', ')}`);
  const ALCHEMY_HOST = { 99901: 'elysium-mainnet.g.alchemy.com', 99801: 'elysium-testnet.g.alchemy.com' };
  const alchemyUrl = process.env.ALCHEMY_API_KEY && ALCHEMY_HOST[chain.chainId]
    ? `https://${ALCHEMY_HOST[chain.chainId]}/v2/${process.env.ALCHEMY_API_KEY}`
    : null;
  const rpcUrl = alchemyUrl || process.env[chain.envRpcVar] || chain.rpc[0];
  return { key: arg, ...chain, rpcUrl };
}

async function compileContracts() {
  console.log('Compiling Solidity contracts with solc...');
  const tokenSource = fs.readFileSync(path.join(__dirname, '../contracts/DeepFiToken.sol'), 'utf8');
  const miningSource = fs.readFileSync(path.join(__dirname, '../contracts/MiningContract.sol'), 'utf8');

  const input = {
    language: 'Solidity',
    sources: {
      'DeepFiToken.sol': { content: tokenSource },
      'MiningContract.sol': { content: miningSource }
    },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode']
        }
      }
    }
  };

  const output = JSON.parse(solc.compile(JSON.stringify(input)));

  if (output.errors) {
    let hasError = false;
    output.errors.forEach(err => {
      console.log(err.formattedMessage);
      if (err.severity === 'error') hasError = true;
    });
    if (hasError) throw new Error('Compilation failed');
  }

  const tokenContract = output.contracts['DeepFiToken.sol']['DeepFiToken'];
  const miningContract = output.contracts['MiningContract.sol']['MiningContract'];

  return {
    token: {
      abi: tokenContract.abi,
      bytecode: tokenContract.evm.bytecode.object
    },
    mining: {
      abi: miningContract.abi,
      bytecode: miningContract.evm.bytecode.object
    }
  };
}

async function main() {
  const chain = resolveChain();
  const { token, mining } = await compileContracts();

  const rpcUrl = chain.rpcUrl;
  const privateKey = process.env.PRIVATE_KEY;

  if (!privateKey) {
    throw new Error(`Missing PRIVATE_KEY in .env (deploying to ${chain.key}, rpc=${rpcUrl})`);
  }

  const provider = new ethers.JsonRpcProvider(rpcUrl);
  const wallet = new ethers.Wallet(privateKey, provider);

  const network = await provider.getNetwork();
  if (Number(network.chainId) !== chain.chainId) {
    throw new Error(`RPC reports chainId ${network.chainId} but registry expects ${chain.chainId} — refusing to deploy to the wrong chain`);
  }
  console.log(`Deploying to ${chain.name} (chainId ${chain.chainId})`);
  console.log(`Deployer Address: ${wallet.address}`);
  const balance = await provider.getBalance(wallet.address);
  console.log(`Deployer Balance: ${ethers.formatEther(balance)} ${chain.nativeCurrency.symbol}`);

  // 1. Token: --token=0x… points at an existing token (e.g. created via the
  //    Montra launchpad); without it, deploy DeepFiToken.sol ourselves.
  const tokenArg = process.argv.find((a) => a.startsWith('--token='))?.split('=')[1];
  let tokenAddress;
  if (tokenArg) {
    if (!ethers.isAddress(tokenArg)) throw new Error(`--token=${tokenArg} is not a valid address`);
    const code = await provider.getCode(tokenArg);
    if (code === '0x') throw new Error(`no contract at ${tokenArg} on ${chain.name} — refusing (check the address / chain)`);
    tokenAddress = tokenArg;
    console.log(`\nUsing existing token (Montra/launchpad): ${tokenAddress}`);
  } else {
    console.log('\nDeploying DeepFi Token...');
    const tokenFactory = new ethers.ContractFactory(token.abi, token.bytecode, wallet);
    const tokenContract = await tokenFactory.deploy();
    await tokenContract.waitForDeployment();
    tokenAddress = await tokenContract.getAddress();
    console.log(`>>> DeepFi Token Deployed at: ${tokenAddress}`);
  }

  // 2. Deploy Mining Contract
  console.log('\nDeploying DeepFi MiningContract...');
  const miningFactory = new ethers.ContractFactory(mining.abi, mining.bytecode, wallet);
  const miningInstance = await miningFactory.deploy(tokenAddress);
  await miningInstance.waitForDeployment();
  const miningAddress = await miningInstance.getAddress();
  const deployBlock = (await miningInstance.deploymentTransaction()?.wait())?.blockNumber ?? null;
  console.log(`>>> MiningContract Deployed at: ${miningAddress}`);

  // 3. Save artifacts for frontend — keyed by chainId, other chains preserved
  const outPath = path.join(__dirname, '../deployed-contracts.json');
  const existing = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, 'utf8')) : {};
  existing[chain.chainId] = {
    network: chain.name,
    chainKey: chain.key,
    chainId: chain.chainId,
    rpcUrl: chain.rpc[0], // public endpoint — never persist the keyed Alchemy URL
    tokenAddress,
    miningAddress,
    deployBlock, // log scans start here — Elysium blocks are ~0.1s, scanning from 0 or a fixed tail window misses history
    tokenAbi: token.abi,
    miningAbi: mining.abi,
    deployer: wallet.address,
    deployedAt: new Date().toISOString()
  };

  fs.writeFileSync(outPath, JSON.stringify(existing, null, 2) + '\n');
  console.log(`\nSaved deployment config to deployed-contracts.json under chainId ${chain.chainId}`);

  // 4. Register contract addresses in the canonical registry (never re-hardcode)
  const reg = CHAINS;
  reg.chains[chain.key].contracts = {
    ...reg.chains[chain.key].contracts,
    DEEPFI_TOKEN: tokenAddress,
    MINING_CONTRACT: miningAddress
  };
  if (process.env.REWARD_TOKEN) {
    reg.chains[chain.key].contracts.REWARD_TOKEN = process.env.REWARD_TOKEN;
  }
  fs.writeFileSync(path.join(__dirname, '../config/chains.json'), JSON.stringify(reg, null, 2) + '\n');
  console.log('Updated config/chains.json contracts{}');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
