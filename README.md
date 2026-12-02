# DeepFi

Mine with an AI foreman on Robinhood Chain. Lock $DPFI, build mining power over 21 days and earn NVDA every hour. The Foreman agent settles epochs, plans claims and reports the treasury; your wallet signs every move.

## Pages

- `/` landing page with the isometric voxel hero
- `/app` mining dashboard: lock, power ramp, unlock and exit, claims, Foreman notes
- `/app/treasury` tax split, GPU fund, epoch receipts, roadmap

## Run

```bash
npm install
npm run dev     # http://localhost:3000
npm run check   # mining math self-check
npm run build
```

## Status

Figures and transactions are sample data. `lib/site.ts` and `lib/chain.ts` hold them; replace with contract reads and writes once the DeepFi contracts are deployed.
