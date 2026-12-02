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
- `/docs` manifesto, mining rules, pools, ecosystem, contract reference

## Stack

- Next.js 16 + React 19 + TypeScript, ethers v6
- `contracts/` Foundry: `DeepFiToken.sol`, `MiningContract.sol`, 14 forge tests
- `scripts/keeper.mjs` settles epochs and forwards Montra creator fees to the pools
- `config/chains.json` is the canonical chain registry (Elysium mainnet 99901)
- `npm run brand` regenerates every logo/banner size in `public/brand/`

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
