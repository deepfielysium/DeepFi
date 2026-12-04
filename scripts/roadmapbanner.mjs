// Roadmap card for the X post. Statuses match what is already public.
// Usage: node scripts/roadmapbanner.mjs → public/brand/roadmap-2000x800.png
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
body{font-family:'Inter Tight',system-ui,sans-serif;-webkit-font-smoothing:antialiased;color:${C.paper}}
.grid{background-color:${C.forest};background-image:linear-gradient(rgb(190 233 203/.06) 1px,transparent 1px),linear-gradient(90deg,rgb(190 233 203/.06) 1px,transparent 1px)}
h1{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:-.02em;line-height:1}
h1 span{color:${C.mint300};font-style:italic}
.col{border:1px solid ${C.line};border-radius:22px;background:rgb(11 30 21/.45);padding:28px 26px 22px}
.kicker{font-family:ui-monospace,Menlo,monospace;color:${C.mint300};letter-spacing:.04em;text-transform:uppercase}
.item{border-top:1px dashed ${C.line};padding:16px 0 0;margin-top:16px}
.item b{display:block;font-weight:600;font-size:22px;line-height:1.25}
.item span{display:block;color:${C.ink3};font-size:16px;line-height:1.35;margin-top:6px}
.pill{font-family:ui-monospace,Menlo,monospace;font-size:13px;letter-spacing:.04em;text-transform:uppercase;border-radius:999px;padding:5px 10px;display:inline-block}
.pill.on{color:${C.forest};background:${C.mint}}
.pill.off{color:${C.mint300};border:1px solid ${C.line}}
.q{font-family:ui-monospace,Menlo,monospace;color:${C.mint};letter-spacing:.08em;text-transform:uppercase;font-size:14px}
.node{border:1px solid ${C.line};border-radius:18px;background:rgb(11 30 21/.55);padding:18px 18px 16px}
.node b{display:block;font-size:20px;font-weight:600;line-height:1.2;margin:10px 0 6px}
.node span{display:block;color:${C.ink3};font-size:14px;line-height:1.35}
.bound{border-top:1px dashed ${C.line};padding-top:12px}
.bound b{display:block;font-size:15px;font-weight:600}
.bound span{display:block;color:${C.ink3};font-size:13px;margin-top:4px;line-height:1.3}
.foot{font-family:ui-monospace,Menlo,monospace;color:${C.mint300}}`;

const phases = [
  ['Q4 ’26', 'First receipt', '0.003 HYPE stays on the first vault.'],
  ['Q4 ’26', 'Hardened vault', 'Chain 99901. Releases of 0.003, 1, and 0.1 HYPE.'],
  ['Q4 ’26', 'One million replays', '1,934.1 seconds. No new receipts.'],
  ['~2029', 'leanXMSS', 'Ethereum’s target. This vault does not inherit it.'],
];

const page = (w, h) => `<body class="grid" style="position:relative;background-size:${h / 8}px ${h / 8}px">
  <div style="position:absolute;left:8%;right:8%;top:7%;display:flex;align-items:center;justify-content:space-between">
    <div style="display:flex;align-items:center;gap:14px">
      ${mark(36)}
      <div style="font-family:'Instrument Serif',Georgia,serif;font-size:28px;line-height:1">DeepFi</div>
    </div>
    <div class="pill off">Lamport · one-time</div>
  </div>
  <h1 style="position:absolute;left:8%;top:20%;font-size:64px">A hash signature<br><span>that signs once.</span></h1>
  <div style="position:absolute;left:8%;right:8%;top:54%;display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:16px">
    ${phases.map(([q, t, d], i) => `<article class="node">
      <div class="pill ${i === 3 ? 'off' : 'on'}">${q}</div>
      <b>${t}</b>
      <span>${d}</span>
    </article>`).join('')}
  </div>
  <div class="foot" style="position:absolute;left:8%;right:8%;bottom:6%;font-size:15px;display:flex;justify-content:space-between">
    <span>The account is not quantum-resistant.</span>
    <span>deep-fi.xyz/docs#quantum</span>
  </div>
</body>`;

const name = 'roadmap-2000x800.png';
const w = 2000;
const h = 800;
mkdirSync(OUT, { recursive: true });
const tmp = join(tmpdir(), 'deepfi-roadmapbanner');
mkdirSync(tmp, { recursive: true });
const html = join(tmp, `${name}.html`);
writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}</style></head>${page(w, h)}</html>`);
const out = join(OUT, name);
rmSync(out, { force: true });
execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
  `--window-size=${w},${h}`, '--virtual-time-budget=6000', `--screenshot=${out}`, `file://${html}`], { stdio: 'ignore' });
const kb = statSync(out).size / 1024;
if (!kb) throw new Error('empty render');
console.log(`${name}  ${w}x${h}  ${kb.toFixed(0)} KB`);
