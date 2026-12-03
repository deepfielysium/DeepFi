// Montra Markets reads — the public indexer API (no key) plus inbound-transfer
// detection on the treasury wallet. Used by the treasury page; everything is
// live data, never cached beyond one request.
import { ethers } from 'ethers';
import { TOKEN_ADDRESS } from './contracts';
import chains from '../config/chains.json' with { type: 'json' };

const API = 'https://api.montramarkets.xyz';
const active = chains.chains[chains.active as keyof typeof chains.chains];
const ALCHEMY_HOST: Record<number, string> = {
  99901: 'elysium-mainnet.g.alchemy.com',
  99801: 'elysium-testnet.g.alchemy.com',
};

export type CreatorFees = {
  owed: string | null;          // smallest quote unit — what claim() would pay
  claimed: string | null;       // total paid out to date
  wallet: string | null;        // the current fee recipient
  claims: { to: string | null; amount: string; tx: string | null; at: number | null }[];
  quoteSymbol: string;
  quoteDecimals: number;
};

// /api/tokens/{token} → creatorFees. Returns null before launch / on API errors.
export async function fetchCreatorFees(token = TOKEN_ADDRESS): Promise<CreatorFees | null> {
  if (!token) return null;
  try {
    const res = await fetch(`${API}/api/tokens/${token}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const j = await res.json();
    // Current API shape: live.creatorClaimable (+pendingCreator), recipient.
    // Older deployments expose creatorFees{owed,claimed,wallet} — support both.
    const live = j.live;
    const f = j.creatorFees;
    if (!live && !f) return null;
    const owedNum = BigInt(live?.creatorClaimable ?? '0') + BigInt(live?.pendingCreator ?? '0');
    return {
      owed: live ? String(owedNum) : (f.owed ?? null),
      claimed: f?.claimed ?? j.stats?.creatorClaimed ?? (await fetchClaimedTotal()),
      wallet: j.recipient ?? f?.wallet ?? null,
      claims: Array.isArray(f?.claims) ? f.claims : [],
      quoteSymbol: j.quote?.symbol ?? 'quote',
      quoteDecimals: j.quote?.decimals ?? 18,
    };
  } catch {
    return null;
  }
}

export type Inflow = {
  hash: string;
  from: string;
  asset: string;      // HYPE or the token symbol
  value: number;      // whole units
  blockNum: number;
  at: number | null;  // ms epoch if metadata present
};

// Recent inbound transfers to the treasury wallet via Alchemy's Transfers API.
// Returns null when no Alchemy key is configured or the endpoint rejects.
export async function fetchInflows(treasury: string | null, limit = 10): Promise<Inflow[] | null> {
  const key = process.env.ALCHEMY_API_KEY;
  const host = ALCHEMY_HOST[active.chainId];
  if (!treasury || !key || !host) return null;
  try {
    const p = new ethers.JsonRpcProvider(`https://${host}/v2/${key}`, active.chainId, { staticNetwork: true });
    const res = await p.send('alchemy_getAssetTransfers', [{
      toAddress: treasury,
      category: ['external', 'erc20'],
      order: 'desc',
      maxCount: `0x${limit.toString(16)}`,
      withMetadata: true,
    }]);
    return (res.transfers ?? []).map((t: Record<string, unknown>) => ({
      hash: t.hash as string,
      from: t.from as string,
      asset: (t.asset as string) ?? 'HYPE',
      value: Number(t.value ?? 0),
      blockNum: typeof t.blockNum === 'string' ? parseInt(t.blockNum, 16) : Number(t.blockNum ?? 0),
      at: (t.metadata as { blockTimestamp?: string } | undefined)?.blockTimestamp
        ? Date.parse((t.metadata as { blockTimestamp: string }).blockTimestamp)
        : null,
    }));
  } catch {
    return null;
  }
}

// The API exposes no "claimed to date" field — derive it on-chain: every wNVDAx
// transfer the hook sends to the treasury IS a creator-fee claim receipt.
async function fetchClaimedTotal(): Promise<string | null> {
  const key = process.env.ALCHEMY_API_KEY;
  const host = ALCHEMY_HOST[active.chainId];
  const treasury = treasuryAddress();
  const hook = (active.contracts as Record<string, string> | undefined)?.MONTRA_HOOK;
  const quote = (active.contracts as Record<string, string> | undefined)?.REWARD_TOKEN;
  if (!key || !host || !treasury || !hook || !quote) return null;
  try {
    const p = new ethers.JsonRpcProvider(`https://${host}/v2/${key}`, active.chainId, { staticNetwork: true });
    let sum = 0n, pageKey: string | undefined;
    do {
      const res = await p.send('alchemy_getAssetTransfers', [{
        fromAddress: hook, toAddress: treasury, contractAddresses: [quote],
        category: ['erc20'], order: 'asc', maxCount: '0x3e8',
        ...(pageKey ? { pageKey } : {}),
      }]);
      for (const t of res.transfers ?? []) {
        const raw = (t.rawContract as { value?: string } | undefined)?.value;
        if (raw) sum += BigInt(raw);
      }
      pageKey = res.pageKey;
    } while (pageKey);
    return sum.toString();
  } catch {
    return null;
  }
}

// The wallet that receives creator fees. Public address only — the web app
// must never read PRIVATE_KEY (that lives solely in the keeper service).
export function treasuryAddress(): string | null {
  const a = process.env.TREASURY_ADDRESS;
  return a && ethers.isAddress(a) ? a : null;
}
