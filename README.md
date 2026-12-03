<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/deepfi-mark.svg">
    <img src="public/brand/deepfi-mark-dark.svg" width="88" alt="DeepFi">
  </picture>
</p>

<h1 align="center">DeepFi</h1>

<p align="center"><b>The internet has money. It still needs compute.</b></p>

DeepFi is a mining protocol on Elysium. Earn wNVDAx every hour with $DeepFi. A quantum vault is already on chain. Power ramps from 5% to 100% over 21 days, epochs settle hourly, and every settlement is a public receipt on-chain.

## Pages

- `/` landing: hero, the Foreman shift log, epoch receipts, tax split
- `/app` mining dashboard: lock, power ramp, unlock and exit, claims, Foreman notes
- `/app/treasury` pools, creator earn, epoch receipts, roadmap as receipts
- `/docs` manifesto, mining rules, pools, ecosystem, contract reference, quantum horizon (PQ custody PoC)

## Stack

- Next.js 16 + React 19 + TypeScript, ethers v6
- `contracts/` Foundry: `DeepFiToken.sol`, `MiningContract.sol` (deployed v1), `MiningContractV2.sol` (per-tranche + sniper-guard redesign), `PQVault.sol` (post-quantum custody PoC), 41 forge tests
- `scripts/keeper.mjs` settles epochs and forwards Montra creator fees up to 30% × locked/supply (the 30% is the ceiling when the whole supply is locked; `KEEPER_SWEEP_TO` moves the remainder to cold storage)
- `scripts/safe.mjs` deploys/predicts/reads a Gnosis Safe on Elysium (canonical v1.3.0; no Safe UI serves chainId 99901)
- `scripts/pqvault.mjs` Lamport keygen + deploy + fund + release for `PQVault` (the `/docs#quantum` proof)
- `scripts/check-chain.mjs` verifies live contract surface/state against `deployed-contracts.json`
- `config/chains.json` is the canonical chain registry (Elysium mainnet 99901)
- `npm run brand` regenerates every logo/banner size in `public/brand/`; `node scripts/qbanner.mjs` renders the Q-day banner

## Run

```bash
npm install
npm run dev       # http://localhost:3000
npm run check     # mining math self-check
npm run keeper    # treasury keeper loop
npm run brand     # rebuild brand assets
forge test        # contract tests
```

## Status

Pre-launch. Until the contracts deploy and the token launches on Montra, the site shows a clearly labeled simulation; after launch every number is a live chain read.
