// Brand asset generator: one SVG mark, every platform size.
// Usage: node scripts/brand.mjs  → public/brand/*.png + mark SVGs
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const OUT = resolve('public/brand');
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const C = {
  forest: '#10291D', forest2: '#1A3D2C', deep: '#0B1E15', line: '#2C5440',
  mint: '#BEE9CB', mint300: '#9ED9AE', mint100: '#E8F6EC', paper: '#F4FAF5',
  gold: '#F2CF7E', ink3: '#6E8A7B',
};

// Isometric shift block (viewBox 0 0 100 108): mint top, Foreman's eye,
// rig vents on the left face, three rising power bars on the right face.
const bars = [[56, 64, 14, 0.5], [70, 78, 24, 0.75], [84, 92, 34, 1]].map(([a, b, h, o]) => {
  const yb = (x) => 108 - (x - 50) * 0.54 - 10;
  return `<path d="M${a} ${yb(a)} L${b} ${yb(b)} L${b} ${yb(b) - h} L${a} ${yb(a) - h} Z" fill="${C.gold}" fill-opacity="${o}"/>`;
}).join('');
const vents = [18, 28, 38].map((d) =>
  `<path d="M10 ${27 + 10 * 0.54 + d} L40 ${27 + 40 * 0.54 + d}" stroke="${C.deep}" stroke-width="3.6" stroke-linecap="round" stroke-opacity="0.6"/>`).join('');
export const MARK = `
  <path d="M50 0 L100 27 L50 54 L0 27 Z" fill="${C.mint}"/>
  <path d="M0 27 L50 54 L50 108 L0 81 Z" fill="${C.forest2}"/>
  <path d="M100 27 L50 54 L50 108 L100 81 Z" fill="${C.deep}"/>
  ${vents}${bars}
  <path d="M50 20.5 L62 27 L50 33.5 L38 27 Z" fill="${C.gold}"/>`;
const mark = (size, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 108" width="${size}" height="${size * 1.08}" ${extra}>${MARK}</svg>`;

const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Hanken+Grotesk:wght@400;500;600;700&family=Pixelify+Sans:wght@500&display=block" rel="stylesheet">`;
const BASE = `*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}
body{font-family:'Hanken Grotesk',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.grid{background-color:${C.forest};background-image:linear-gradient(rgb(190 233 203/.06) 1px,transparent 1px),linear-gradient(90deg,rgb(190 233 203/.06) 1px,transparent 1px)}
.glow{position:absolute;border-radius:50%;filter:blur(60px);background:radial-gradient(${C.line},transparent 70%)}
.tag{font-family:ui-monospace,Menlo,monospace;font-weight:600;color:${C.forest};background:${C.mint};border-radius:8px;display:inline-block}
.wm{font-weight:600;letter-spacing:-.02em;color:${C.paper}}
h1{font-weight:600;letter-spacing:-.035em;line-height:1.02;color:${C.paper}}
h1 span{color:${C.mint300};font-weight:400}
.sub{color:${C.ink3};font-weight:500}
.chip{font-family:ui-monospace,Menlo,monospace;color:${C.mint300};border:1px solid ${C.line};border-radius:999px;display:inline-flex;white-space:nowrap;align-items:center;gap:.6em}
.dot{width:.55em;height:.55em;border-radius:50%;background:${C.gold};display:inline-block}`;

// Square icon: mark centered inside the inner 62% so circular crops keep it whole.
const icon = (s, bg = 'grid') => `<body class="${bg}" style="display:grid;place-items:center;background-size:${s / 12}px ${s / 12}px">
  <div class="glow" style="width:${s * 0.8}px;height:${s * 0.8}px;left:${s * 0.1}px;top:${s * 0.12}px"></div>
  <div style="position:relative;transform:translateY(${s * 0.01}px)">${mark(s * 0.5)}</div></body>`;

const banner = (w, h, { avatarSafe = false } = {}) => `<body class="grid" style="position:relative;background-size:${h / 10}px ${h / 10}px">
  <div class="glow" style="width:${h * 1.4}px;height:${h * 1.4}px;right:${-h * 0.15}px;top:${-h * 0.2}px"></div>
  <div style="position:absolute;right:${w * 0.07}px;top:50%;transform:translateY(-50%)">${mark(h * 0.56)}</div>
  <div style="position:absolute;left:${avatarSafe ? w * 0.3 : w * 0.06}px;top:50%;transform:translateY(-54%);width:${w * 0.52}px">
    <div style="display:flex;align-items:center;gap:${h * 0.03}px;margin-bottom:${h * 0.06}px">
      ${mark(h * 0.075)}<span class="wm" style="font-size:${h * 0.062}px">DeepFi</span>
      <span class="tag" style="font-size:${h * 0.034}px;padding:${h * 0.008}px ${h * 0.018}px">on Elysium</span>
    </div>
    <h1 style="font-size:${h * 0.118}px">The internet has money.<br><span>It still needs compute.</span></h1>
    <p class="sub" style="font-size:${h * 0.044}px;margin-top:${h * 0.055}px">Lock $DeepFi · earn wNVDAx every hour · fund the rigs agents pay to use</p>
  </div></body>`;

const og = (w, h) => `<body class="grid" style="position:relative;background-size:${h / 12}px ${h / 12}px">
  <div class="glow" style="width:${h}px;height:${h}px;right:${-h * 0.05}px;top:${h * 0.05}px"></div>
  <div style="position:absolute;right:${w * 0.08}px;top:50%;transform:translateY(-50%)">${mark(h * 0.5)}</div>
  <div style="position:absolute;left:${w * 0.07}px;top:${h * 0.11}px;display:flex;align-items:center;gap:${h * 0.025}px">
    ${mark(h * 0.08)}<span class="wm" style="font-size:${h * 0.06}px">DeepFi</span></div>
  <div style="position:absolute;left:${w * 0.07}px;bottom:${h * 0.13}px;width:${w * 0.62}px">
    <h1 style="font-size:${h * 0.095}px">The internet has money.<br><span>It still needs compute.</span></h1>
    <div style="margin-top:${h * 0.06}px;display:flex;gap:${h * 0.02}px">
      ${['Mining on Elysium', 'Paid in wNVDAx', 'Receipts on-chain'].map((t) => `<span class="chip" style="font-size:${h * 0.03}px;padding:${h * 0.012}px ${h * 0.026}px"><i class="dot"></i>${t}</span>`).join('')}
    </div></div></body>`;

const post = (s) => `<body class="grid" style="position:relative;background-size:${s / 14}px ${s / 14}px">
  <div class="glow" style="width:${s * 0.8}px;height:${s * 0.8}px;left:${s * 0.1}px;top:${s * 0.02}px"></div>
  <div style="position:absolute;left:50%;top:${s * 0.11}px;transform:translateX(-50%)">${mark(s * 0.36)}</div>
  <div style="position:absolute;left:${s * 0.08}px;right:${s * 0.08}px;bottom:${s * 0.1}px;text-align:center">
    <h1 style="font-size:${s * 0.072}px">The internet has money.<br><span>It still needs compute.</span></h1>
    <p class="sub" style="font-size:${s * 0.027}px;margin-top:${s * 0.04}px">mining is not a click race. it is a shift.</p>
    <div style="margin-top:${s * 0.045}px;display:flex;justify-content:center;align-items:center;gap:${s * 0.014}px">
      <span class="wm" style="font-size:${s * 0.034}px">DeepFi</span>
      <span class="tag" style="font-size:${s * 0.02}px;padding:${s * 0.005}px ${s * 0.012}px">on Elysium</span>
    </div></div></body>`;

const ASSETS = [
  ['montra-token-1024.png', 1024, 1024, icon(1024)],
  ['dexscreener-icon-500.png', 500, 500, icon(500)],
  ['dexscreener-header-1500x500.png', 1500, 500, banner(1500, 500)],
  ['x-avatar-400.png', 400, 400, icon(400)],
  ['x-header-1500x500.png', 1500, 500, banner(1500, 500, { avatarSafe: true })],
  ['telegram-avatar-640.png', 640, 640, icon(640)],
  ['og-1200x630.png', 1200, 630, og(1200, 630)],
  ['post-1080.png', 1080, 1080, post(1080)],
  ['linkedin-banner-1584x396.png', 1584, 396, banner(1584, 396)],
  ['apple-icon-180.png', 180, 180, icon(180)],
];

mkdirSync(OUT, { recursive: true });
const tmp = join(tmpdir(), 'deepfi-brand');
mkdirSync(tmp, { recursive: true });

writeFileSync(join(OUT, 'deepfi-mark.svg'), mark(100).replace(' width="100" height="108"', ''));
writeFileSync(join(OUT, 'deepfi-icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="26" fill="${C.forest}"/><g transform="translate(30 26) scale(.6)">${MARK}</g></svg>`);

for (const [name, w, h, body] of ASSETS) {
  const html = join(tmp, `${name}.html`);
  writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}</style></head>${body}</html>`);
  const out = join(OUT, name);
  rmSync(out, { force: true });
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${w},${h}`, '--virtual-time-budget=6000', `--screenshot=${out}`, `file://${html}`], { stdio: 'ignore' });
  const kb = statSync(out).size / 1024;
  if (!kb) throw new Error(`empty render: ${name}`);
  console.log(`${name.padEnd(34)} ${w}x${h}  ${kb.toFixed(0)} KB`);
}
