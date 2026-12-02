// shortcut: sample mainnet figures for the design, replace with live RPC reads and deployed addresses before launch.
export const STATS = [
  { label: 'DeepFi locked', value: '182.4M' },
  { label: 'Active miners', value: '1,284' },
  { label: 'Epochs settled', value: '1,602' },
  { label: 'NVDA paid to miners', value: '412.7' },
  { label: 'Supply burned', value: '4.1%' },
];

export const LATEST_EPOCH = {
  id: '1,602',
  pool: '0.264 NVDA',
  miners: '1,212',
  keeper: 'Foreman · 0.1% fee',
  settled: '26 Nov 2026 · 14:00 UTC',
  tx: '0x9c41…e7b2',
};

export const SHIFT_LOG = [
  ['14:00:02', 'Epoch 1,602 settled', '0.264 NVDA pool'],
  ['14:00:04', '38 miners reached 100% power', 'day 21'],
  ['14:00:07', 'Claim bundle ready for 0x7a3…91c', '6 epochs, 1 tx'],
  ['14:00:09', 'Top-up warning sent to 0x41e…0d2', 'resets ramp'],
  ['14:00:11', 'Treasury +0.42 wNVDAx, operator reserve +0.28 wNVDAx', 'published'],
];

// Split of the 3% trade tax, as published in the whitepaper.
export const TAX = [
  { label: 'Treasury', pct: 30 },
  { label: 'Mining pool', pct: 25 },
  { label: 'Operator reserve', pct: 20 },
  { label: 'Holder sharing', pct: 15 },
  { label: 'Burn', pct: 5 },
];

// shortcut: placeholder until the $DeepFi token is deployed; set the real contract address here.
export const CONTRACT_ADDRESS = '-';
