<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="public/brand/deepfi-mark.svg">
    <img src="public/brand/deepfi-mark-dark.svg" width="88" alt="DeepFi">
  </picture>
</p>

<h1 align="center">DeepFi</h1>

<p align="center"><b>The internet has money. It still needs compute.</b></p>

<p align="center">
  <a href="https://www.deep-fi.xyz/app/treasury">
    <img src="public/brand/rig-1500x500.png" alt="The first DeepFi rig is an inference workstation. Callers pay in wNVDAx. Revenue returns to miners. The invoice is published the day the machine is purchased.">
  </a>
</p>

DeepFi is a mining protocol on Elysium. Earn wNVDAx every hour with $DeepFi. A quantum vault is already on chain. Power ramps from 5% to 100% over 21 days, epochs settle hourly, and every settlement is a public receipt on-chain.

## Links

- Site: [https://www.deep-fi.xyz](https://www.deep-fi.xyz)
- App: [https://www.deep-fi.xyz/app](https://www.deep-fi.xyz/app)
- X: [https://x.com/DeepFi_Elysium](https://x.com/DeepFi_Elysium)
- Elysium: chain 99901, explorer [https://elysium.kinetiq.xyz](https://elysium.kinetiq.xyz)
- Token `0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f` on [Elysium](https://elysium.kinetiq.xyz/address/0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f) and [Montra](https://montramarkets.xyz/token/0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f)
- Quantum horizon: [https://www.deep-fi.xyz/docs#quantum](https://www.deep-fi.xyz/docs#quantum)

The DeepFi name and mark stay with the project. The code license is MIT.

`lib/iso/iso-kit.mjs`, `lib/iso/lathe.mjs`, and `lib/iso/tube.mjs` are the Anatomy isometric kit by Ryan, also MIT, kept under [lib/iso/LICENSE-anatomy](lib/iso/LICENSE-anatomy). Upstream: [anbeime/skill](https://github.com/anbeime/skill/tree/main/skills/anatomy). `lib/iso/figures.mjs` is DeepFi's own drawings made with that kit.

## Pages

- `/` landing: hero, the Foreman shift log, epoch receipts, tax split
- `/app` mining dashboard: lock, power ramp, unlock and exit, claims, Foreman notes
- `/app/treasury` pools, creator earn, epoch receipts, roadmap as receipts
- `/docs` manifesto, mining rules, pools, ecosystem, contract reference, quantum horizon

## Stack

- Next.js 16 + React 19 + TypeScript, ethers v6
- `contracts/` Foundry: `DeepFiToken.sol`, `MiningContract.sol` (deployed v1), `MiningContractV2.sol` (per-tranche + sniper-guard redesign), `PQVault.sol` (Lamport one-time vault), 41 forge tests
- `scripts/keeper.mjs` settles epochs and forwards Montra creator fees up to 30% × locked/supply (the 30% is the ceiling when the whole supply is locked; `KEEPER_SWEEP_TO` moves the remainder to cold storage)
- `scripts/safe.mjs` deploys/predicts/reads a Gnosis Safe on Elysium (canonical v1.3.0; no Safe UI serves chainId 99901)
- `scripts/pqvault.mjs` Lamport keygen + deploy + fund + release for `PQVault` (the `/docs#quantum` proof)
- `scripts/check-chain.mjs` verifies live contract surface/state against `deployed-contracts.json`
- `config/chains.json` is the canonical chain registry (Elysium mainnet 99901)
- `npm run brand` regenerates every logo/banner size in `public/brand/`; `node scripts/qbanner.mjs` renders the quantum-horizon banner; `node scripts/rigbanner.mjs` renders the first-rig banner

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

Live on Elysium. Mining v2 is [`0x1eA26788Edf90A34377C961665FC2086D60827fC`](https://elysium.kinetiq.xyz/address/0x1eA26788Edf90A34377C961665FC2086D60827fC). The token is [`0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f`](https://elysium.kinetiq.xyz/address/0xdeebba359cfa371f181db9ac5d8ec1f4cafc922f). The site reads the chain.

## Quantum horizon

The first Lamport receipt is still the measured 0.003 HYPE release. The upgrade is the hardened vault, with three releases on Elysium. Each one authorizes a withdrawal from its own vault. Account ownership stays an ordinary ECDSA key, and so does mining. The check is 256 keccak256 preimages, on chain, with no oracle and no precompile. Shor's algorithm does not apply to that hash check. Grover lowers an ideal preimage search to about 2^128 queries. That count is not NIST category 1, and this one-time scheme is not SLH-DSA.

The first receipt is the original vault, and it still stands at 0.003 HYPE. Its message has no chain id, and that contract does not reject an empty or repeated next commitment. The upgrade is the hardened vault. It does both. That vault has released three times: 0.003 HYPE, then 1 HYPE, then 0.1 HYPE. Each key signed once.

The same check was replayed on one million random keys, in 1,934.1 seconds, with no failures. Run it again with `node scripts/pqsim.mjs`. The three Elysium releases remain the receipts.

Ethereum's plan, leanXMSS aggregated with leanVM, aims core L1 at about 2029, and that date can move. This vault does not inherit it. The notes and the receipts are on [the docs](https://www.deep-fi.xyz/docs#quantum).

| | Vault | Release |
| --- | --- | --- |
| First receipt | [`0xC5727C2E6B831F5A68D6176c749B9bea436f354d`](https://elysium.kinetiq.xyz/address/0xC5727C2E6B831F5A68D6176c749B9bea436f354d) | [`0x8ccc0f51352209720f1bb6d57b018f520674af67482a8216049fe9b68cb7932a`](https://elysium.kinetiq.xyz/tx/0x8ccc0f51352209720f1bb6d57b018f520674af67482a8216049fe9b68cb7932a) |
| Upgrade 1 · 0.003 HYPE | [`0x8C52473da95d675369F92a04B01ED5Fb011f101F`](https://elysium.kinetiq.xyz/address/0x8C52473da95d675369F92a04B01ED5Fb011f101F) | [`0x3c41a273ea83bc68a5c7dfdc4308b30cb3ae6f5b1c47d070918df756d8df86ba`](https://elysium.kinetiq.xyz/tx/0x3c41a273ea83bc68a5c7dfdc4308b30cb3ae6f5b1c47d070918df756d8df86ba) |
| Upgrade 2 · 1 HYPE | [`0x8C52473da95d675369F92a04B01ED5Fb011f101F`](https://elysium.kinetiq.xyz/address/0x8C52473da95d675369F92a04B01ED5Fb011f101F) | [`0x5500c026efed1fb9c12984702c583027cfe992bc64403e632a0483682928ad70`](https://elysium.kinetiq.xyz/tx/0x5500c026efed1fb9c12984702c583027cfe992bc64403e632a0483682928ad70) |
| Upgrade 3 · 0.1 HYPE | [`0x8C52473da95d675369F92a04B01ED5Fb011f101F`](https://elysium.kinetiq.xyz/address/0x8C52473da95d675369F92a04B01ED5Fb011f101F) | [`0x8b1fda693ffcabafe80c9e769cb932aca38c3c62474dc6677ff6e5e114cdeefd`](https://elysium.kinetiq.xyz/tx/0x8b1fda693ffcabafe80c9e769cb932aca38c3c62474dc6677ff6e5e114cdeefd) |
