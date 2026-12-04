// Upgrade banner for the hardened Lamport vault.
// The first 0.003 HYPE receipt stays. This card is the second vault.
// Usage: node scripts/upgradebanner.mjs → public/brand/vault-upgrade-1600x900.png
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve('public/brand');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const C = {
  forest: '#10291D', line: '#2C5440',
  mint: '#BEE9CB', mint300: '#9ED9AE', paper: '#F4FAF5',
  ink3: '#7FA08E', starLit: '#D4F1DC', starShade: '#86C79B',
};

const FACETS = [
  ['50 7', '46 24', '42.5 33.5'], ['50 7', '54 24', '57.5 33.5'],
  ['78 41', '66 37', '57.5 33.5'], ['78 41', '66 45', '57.5 48.5'],
  ['50 93', '54 64', '57.5 48.5'], ['50 93', '46 64', '42.5 48.5'],
  ['22 41', '34 45', '42.5 48.5'], ['22 41', '34 37', '42.5 33.5'],
];
const MARK = FACETS.map(([t, q, i], n) => `<path d="M${t} Q${q} ${i} L50 41 Z" fill="${n % 2 ? C.starShade : C.starLit}"/>`).join('');
const mark = (size) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}">${MARK}</svg>`;

const FONTS = `<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500;600&family=Instrument+Serif:ital@0;1&display=block" rel="stylesheet">`;
const BASE = `*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}
body{font-family:'Inter Tight',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.grid{background-color:${C.forest};background-image:linear-gradient(rgb(190 233 203/.06) 1px,transparent 1px),linear-gradient(90deg,rgb(190 233 203/.06) 1px,transparent 1px)}
.glow{position:absolute;border-radius:50%;filter:blur(60px);background:radial-gradient(${C.line},transparent 70%)}
.wm{font-family:'Instrument Serif',Georgia,serif;color:${C.paper}}
h1{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:-.02em;line-height:.98;color:${C.paper}}
h1 span{color:${C.mint300};font-style:italic}
.sub{color:${C.ink3};font-weight:500;line-height:1.35}
.chip{font-family:ui-monospace,Menlo,monospace;color:${C.mint300};border:1px solid ${C.line};border-radius:999px;display:inline-flex;white-space:nowrap;align-items:center}
.card{border:1px solid ${C.line};border-radius:18px;background:rgb(16 41 29/.55)}
.amt{font-family:'Instrument Serif',Georgia,serif;color:${C.paper};line-height:1}
.meta{font-family:ui-monospace,Menlo,monospace;color:${C.mint300}}
.foot{font-family:ui-monospace,Menlo,monospace;color:${C.mint300}}`;

const releases = [
  ['0.003 HYPE', 'Release 1'],
  ['1 HYPE', 'Release 2'],
  ['0.1 HYPE', 'Release 3'],
];

const page = (w, h) => `<body class="grid" style="position:relative;background-size:${h / 10}px ${h / 10}px">
  <div class="glow" style="width:${h * 1.1}px;height:${h * 1.1}px;right:${-h * 0.15}px;top:${-h * 0.28}px"></div>
  <div style="position:absolute;left:${w * 0.06}px;top:${h * 0.1}px;display:flex;align-items:center;gap:${h * 0.028}px">
    ${mark(h * 0.07)}<span class="wm" style="font-size:${h * 0.052}px">DeepFi</span>
    <span style="font-family:ui-monospace,Menlo,monospace;font-weight:600;color:${C.forest};background:${C.mint};border-radius:8px;font-size:${h * 0.026}px;padding:${h * 0.006}px ${h * 0.016}px">on Elysium</span>
  </div>
  <div style="position:absolute;left:${w * 0.06}px;top:${h * 0.24}px;width:${w * 0.52}px">
    <h1 style="font-size:${h * 0.088}px">A payment, approved<br><span>by 256 hashes.</span></h1>
    <p class="sub" style="font-size:${h * 0.03}px;margin-top:${h * 0.04}px">The chain checks every hash. One key signs once.<br>The stricter vault has paid three times.</p>
  </div>
  <div style="position:absolute;right:${w * 0.055}px;top:${h * 0.22}px;width:${w * 0.3}px;display:flex;flex-direction:column;gap:${h * 0.028}px">
    ${releases.map(([amt, label]) => `<div class="card" style="padding:${h * 0.028}px ${h * 0.036}px">
      <div class="meta" style="font-size:${h * 0.022}px">${label} · 256/256</div>
      <div class="amt" style="font-size:${h * 0.07}px;margin-top:${h * 0.008}px">${amt}</div>
    </div>`).join('')}
  </div>
  <div class="foot" style="position:absolute;left:${w * 0.06}px;bottom:${h * 0.07}px;font-size:${h * 0.024}px;display:flex;gap:${h * 0.04}px">
    <span>deep-fi.xyz/docs#quantum</span><span>github.com/deepfielysium/DeepFi</span>
  </div>
</body>`;

const name = 'vault-upgrade-1600x900.png';
const w = 1600;
const h = 900;
mkdirSync(OUT, { recursive: true });
const tmp = join(tmpdir(), 'deepfi-upgradebanner');
mkdirSync(tmp, { recursive: true });
const html = join(tmp, `${name}.html`);
writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}</style></head>${page(w, h)}</html>`);
const out = join(OUT, name);
rmSync(out, { force: true });
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  `--window-size=${w},${h}`, '--virtual-time-budget=6000', `--screenshot=${out}`, `file://${html}`], { stdio: 'ignore' });
const kb = statSync(out).size / 1024;
if (!kb) throw new Error(`empty render: ${name}`);
console.log(`${name}  ${w}x${h}  ${kb.toFixed(0)} KB`);
