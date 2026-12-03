// Quantum-horizon banner: Lamport pubkey matrix + the live on-chain proof.
// Reuses the brand palette/fonts/star from scripts/brand.mjs conventions.
// The matrix is illustrative. It colors pairs from the PRE-release commitment
// (Rotated.old, 0x5d6bf034…b57e), not from the signature bits and not from the
// vault's current commitment (0x12c62695…3077).
// Usage: node scripts/qbanner.mjs → public/brand/qday-1600x900.png
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve('public/brand');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const C = {
  forest: '#10291D', forest2: '#1A3D2C', deep: '#0B1E15', line: '#2C5440',
  mint: '#BEE9CB', mint300: '#9ED9AE', mint100: '#E8F6EC', paper: '#F4FAF5',
  gold: '#F2CF7E', ink3: '#7FA08E', starLit: '#D4F1DC', starShade: '#86C79B',
};

// Pre-release commitment (Rotated.old) and the live release tx.
const COMMITMENT = '0x5d6bf034865134608f53992114afea2a29e5a0faaba7a3593b29986a0ec8b57e';
const RELEASE_TX = '0x8ccc0f51352209720f1bb6d57b018f520674af67482a8216049fe9b68cb7932a';
const VAULT = '0xC5727C2E6B831F5A68D6176c749B9bea436f354d';

const FACETS = [
  ['50 7', '46 24', '42.5 33.5'], ['50 7', '54 24', '57.5 33.5'],
  ['78 41', '66 37', '57.5 33.5'], ['78 41', '66 45', '57.5 48.5'],
  ['50 93', '54 64', '57.5 48.5'], ['50 93', '46 64', '42.5 48.5'],
  ['22 41', '34 45', '42.5 48.5'], ['22 41', '34 37', '42.5 33.5'],
];
const MARK = FACETS.map(([t, q, i], n) => `<path d="M${t} Q${q} ${i} L50 41 Z" fill="${n % 2 ? C.starShade : C.starLit}"/>`).join('');
const mark = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${MARK}</svg>`;

// Lamport pubkey matrix: 256 pairs; the commitment's bits pick which half is
// "revealed" (the signature) vs still hidden. Real proof, rendered.
const cb = Buffer.from(COMMITMENT.slice(2), 'hex');
const cell = (i, half) => {
  const revealed = ((cb[i >> 3] >> (i & 7)) & 1) === half;
  return `<div style="width:100%;height:100%;border-radius:2px;background:${revealed ? C.mint300 : C.forest2};${revealed ? '' : 'border:1px solid ' + C.line}"></div>`;
};
const matrix = (size) => {
  let cells = '';
  for (let i = 0; i < 256; i++) cells += `<div style="display:grid;grid-template-rows:1fr 1fr;gap:3px">${cell(i, 0)}${cell(i, 1)}</div>`;
  return `<div style="display:grid;grid-template-columns:repeat(32,1fr);gap:5px;width:${size}px;height:${size * 0.52}px">${cells}</div>`;
};

const FONTS = `<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=block" rel="stylesheet">`;
const BASE = `*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}
body{font-family:'Inter Tight',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.grid{background-color:${C.forest};background-image:linear-gradient(rgb(190 233 203/.05) 1px,transparent 1px),linear-gradient(90deg,rgb(190 233 203/.05) 1px,transparent 1px)}
.glow{position:absolute;border-radius:50%;filter:blur(60px);background:radial-gradient(${C.line},transparent 70%)}
.wm{font-family:'Instrument Serif',Georgia,serif;letter-spacing:-.01em;color:${C.paper}}
h1{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:-.01em;line-height:1.02;color:${C.paper}}
h1 span{color:${C.mint300};font-style:italic}
.sub{color:${C.ink3};font-weight:500}
.chip{font-family:ui-monospace,Menlo,monospace;color:${C.mint300};border:1px solid ${C.line};border-radius:999px;display:inline-flex;white-space:nowrap;align-items:center;gap:.55em}
.dot{width:.5em;height:.5em;border-radius:50%;background:${C.mint300}}
.mono{font-family:ui-monospace,Menlo,monospace;color:${C.ink3}}`;

const page = (w, h) => `<body class="grid" style="position:relative;background-size:${h / 10}px ${h / 10}px">
  <div class="glow" style="width:${h}px;height:${h}px;right:${-h * 0.1}px;bottom:${-h * 0.25}px"></div>
  <div style="position:absolute;left:${w * 0.06}px;top:${h * 0.1}px;display:flex;align-items:center;gap:${h * 0.028}px">
    ${mark(h * 0.075)}<span class="wm" style="font-size:${h * 0.058}px">DeepFi</span>
    <span style="font-family:ui-monospace,Menlo,monospace;font-weight:600;color:${C.forest};background:${C.mint};border-radius:8px;font-size:${h * 0.03}px;padding:${h * 0.007}px ${h * 0.016}px">on Elysium</span>
  </div>
  <div style="position:absolute;left:${w * 0.06}px;top:${h * 0.24}px;width:${w * 0.52}px">
    <h1 style="font-size:${h * 0.1}px">Ownership is ECDSA.<br><span>Authorization can be hash.</span></h1>
    <p class="sub" style="font-size:${h * 0.034}px;margin-top:${h * 0.045}px;line-height:1.45">Hash-sig vault — withdrawals authorized by Lamport<br>signatures, verified on-chain. No oracle. No precompile.<br>No trusted server.</p>
  </div>
  <div style="position:absolute;right:${w * 0.05}px;top:50%;transform:translateY(-56%);text-align:right">
    ${matrix(h * 0.42)}
    <div class="mono" style="font-size:${h * 0.019}px;margin-top:${h * 0.016}px">256 pairs · illustrative, not the signature bits</div>
  </div>
  <div style="position:absolute;left:${w * 0.06}px;right:${w * 0.05}px;bottom:${h * 0.08}px;display:flex;justify-content:space-between;align-items:center">
    <div style="display:flex;gap:${h * 0.018}px">
      ${['Q-ready before Q-day', 'Lamport OTS · 24.7KB proof', 'Live on Elysium'].map((t) => `<span class="chip" style="font-size:${h * 0.024}px;padding:${h * 0.009}px ${h * 0.02}px"><i class="dot"></i>${t}</span>`).join('')}
    </div>
    <div class="mono" style="font-size:${h * 0.019}px;white-space:nowrap">${VAULT.slice(0, 10)}…${VAULT.slice(-4)} · tx ${RELEASE_TX.slice(0, 10)}…${RELEASE_TX.slice(-4)}</div>
  </div></body>`;

const W = 1600, H = 900, NAME = `qday-${W}x${H}.png`;
mkdirSync(OUT, { recursive: true });
const tmp = join(tmpdir(), 'deepfi-qbanner');
mkdirSync(tmp, { recursive: true });
const html = join(tmp, `${NAME}.html`);
writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}</style></head>${page(W, H)}</html>`);
const out = join(OUT, NAME);
rmSync(out, { force: true });
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  `--window-size=${W},${H}`, '--virtual-time-budget=6000', `--screenshot=${out}`, `file://${html}`], { stdio: 'ignore' });
console.log(`${NAME}  ${(statSync(out).size / 1024).toFixed(0)} KB`);
