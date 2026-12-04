// Public snapshot of the open epoch and the latest treasury inflows.
// The shift page polls /api/live because those transfers never sit in the
// mining contract until the Foreman deposits them.

export type LiveInflow = {
  asset: string;
  value: number;
  at: number | null;
  hash: string;
};

export type LiveBurn = { amount: number; hash: string; at: number | null };

export type LiveFeed = {
  at: number;
  epoch: number | null;
  epochStart: number | null;
  nextSettle: number | null;
  staked: number | null;
  miners: number | null;
  power: number | null;
  pool: number | null;
  native: number | null;
  deepfi: number | null;
  settled: number | null;
  burned: number | null;
  supply: number | null;
  burns: LiveBurn[] | null;
  inflows: LiveInflow[] | null;
};
