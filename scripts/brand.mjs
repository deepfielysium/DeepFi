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
  gold: '#F2CF7E', ink3: '#7FA08E', starLit: '#D4F1DC', starShade: '#86C79B',
};

// Shift Star (viewBox 0 0 100 100): four rays, the lower one reaching deeper.
// Eight facets, lit and shaded in turn. Mirrors components/Logo.tsx.
const FACETS = [
  ['50 7', '46 24', '42.5 33.5'], ['50 7', '54 24', '57.5 33.5'],
  ['78 41', '66 37', '57.5 33.5'], ['78 41', '66 45', '57.5 48.5'],
  ['50 93', '54 64', '57.5 48.5'], ['50 93', '46 64', '42.5 48.5'],
  ['22 41', '34 45', '42.5 48.5'], ['22 41', '34 37', '42.5 33.5'],
];
const star = (lit = C.starLit, shade = C.starShade) =>
  FACETS.map(([t, q, i], n) => `<path d="M${t} Q${q} ${i} L50 41 Z" fill="${n % 2 ? shade : lit}"/>`).join('');
export const MARK = star();
const mark = (size, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="${size}" height="${size}" ${extra}>${MARK}</svg>`;

const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=block" rel="stylesheet">`;
const BASE = `*{margin:0;box-sizing:border-box}html,body{width:100%;height:100%;overflow:hidden}
body{font-family:'Inter Tight',system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.grid{background-color:${C.forest};background-image:linear-gradient(rgb(190 233 203/.06) 1px,transparent 1px),linear-gradient(90deg,rgb(190 233 203/.06) 1px,transparent 1px)}
.glow{position:absolute;border-radius:50%;filter:blur(60px);background:radial-gradient(${C.line},transparent 70%)}
.tag{font-family:ui-monospace,Menlo,monospace;font-weight:600;color:${C.forest};background:${C.mint};border-radius:8px;display:inline-block}
.wm{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:-.01em;color:${C.paper}}
h1{font-family:'Instrument Serif',Georgia,serif;font-weight:400;letter-spacing:-.01em;line-height:1;color:${C.paper}}
h1 span{color:${C.mint300};font-style:italic}
.sub{color:${C.ink3};font-weight:500}
.chip{font-family:ui-monospace,Menlo,monospace;color:${C.mint300};border:1px solid ${C.line};border-radius:999px;display:inline-flex;white-space:nowrap;align-items:center;gap:.6em}
.dot{width:.55em;height:.55em;border-radius:50%;background:${C.mint300};display:inline-block}`;

// Square icon: mark centered inside the inner 62% so circular crops keep it whole.
const icon = (s, bg = 'grid') => `<body class="${bg}" style="display:grid;place-items:center;background-size:${s / 12}px ${s / 12}px">
  <div class="glow" style="width:${s * 0.8}px;height:${s * 0.8}px;left:${s * 0.1}px;top:${s * 0.12}px"></div>
  <div style="position:relative;">${mark(s * 0.64)}</div></body>`;

const banner = (w, h, { avatarSafe = false } = {}) => `<body class="grid" style="position:relative;background-size:${h / 10}px ${h / 10}px">
  <div class="glow" style="width:${h * 1.4}px;height:${h * 1.4}px;right:${-h * 0.15}px;top:${-h * 0.2}px"></div>
  <div style="position:absolute;right:${w * 0.07}px;top:50%;transform:translateY(-50%)">${mark(h * 0.56)}</div>
  <div style="position:absolute;left:${avatarSafe ? w * 0.3 : w * 0.06}px;top:50%;transform:translateY(-54%);width:${w * 0.52}px">
    <div style="display:flex;align-items:center;gap:${h * 0.03}px;margin-bottom:${h * 0.06}px">
      ${mark(h * 0.075)}<span class="wm" style="font-size:${h * 0.062}px">DeepFi</span>
      <span class="tag" style="font-size:${h * 0.034}px;padding:${h * 0.008}px ${h * 0.018}px">on Elysium</span>
    </div>
    <h1 style="font-size:${h * 0.14}px">The internet has money.<br><span>It still needs compute.</span></h1>
    <p class="sub" style="font-size:${h * 0.044}px;margin-top:${h * 0.055}px">Lock $DeepFi · earn wNVDAx every hour · fund the rigs agents pay to use</p>
  </div></body>`;

const og = (w, h) => `<body class="grid" style="position:relative;background-size:${h / 12}px ${h / 12}px">
  <div class="glow" style="width:${h}px;height:${h}px;right:${-h * 0.05}px;top:${h * 0.05}px"></div>
  <div style="position:absolute;right:${w * 0.08}px;top:50%;transform:translateY(-50%)">${mark(h * 0.5)}</div>
  <div style="position:absolute;left:${w * 0.07}px;top:${h * 0.11}px;display:flex;align-items:center;gap:${h * 0.025}px">
    ${mark(h * 0.08)}<span class="wm" style="font-size:${h * 0.06}px">DeepFi</span></div>
  <div style="position:absolute;left:${w * 0.07}px;bottom:${h * 0.13}px;width:${w * 0.62}px">
    <h1 style="font-size:${h * 0.118}px">The internet has money.<br><span>It still needs compute.</span></h1>
    <div style="margin-top:${h * 0.06}px;display:flex;gap:${h * 0.02}px">
      ${['Mining on Elysium', 'Paid in wNVDAx', 'Receipts on-chain'].map((t) => `<span class="chip" style="font-size:${h * 0.03}px;padding:${h * 0.012}px ${h * 0.026}px"><i class="dot"></i>${t}</span>`).join('')}
    </div></div></body>`;

const post = (s) => `<body class="grid" style="position:relative;background-size:${s / 14}px ${s / 14}px">
  <div class="glow" style="width:${s * 0.8}px;height:${s * 0.8}px;left:${s * 0.1}px;top:${s * 0.02}px"></div>
  <div style="position:absolute;left:50%;top:${s * 0.11}px;transform:translateX(-50%)">${mark(s * 0.36)}</div>
  <div style="position:absolute;left:${s * 0.08}px;right:${s * 0.08}px;bottom:${s * 0.1}px;text-align:center">
    <h1 style="font-size:${s * 0.088}px">The internet has money.<br><span>It still needs compute.</span></h1>
    <p class="sub" style="font-size:${s * 0.027}px;margin-top:${s * 0.04}px">mining is not a click race. it is a shift.</p>
    <div style="margin-top:${s * 0.045}px;display:flex;justify-content:center;align-items:center;gap:${s * 0.014}px">
      <span class="wm" style="font-size:${s * 0.034}px">DeepFi</span>
      <span class="tag" style="font-size:${s * 0.02}px;padding:${s * 0.005}px ${s * 0.012}px">on Elysium</span>
    </div></div></body>`;

// Standalone lockups: transparent PNG for docs/partners, light JPG for anywhere.
const lockup = (w, h, bg = 'transparent', wm = C.forest) => `<body style="display:grid;place-items:center;background:${bg}">
  <div style="display:flex;align-items:center;gap:${h * 0.22}px">${mark(h * 0.86)}
    <span class="wm" style="font-size:${h * 0.44}px;color:${wm}">DeepFi</span></div></body>`;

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
  ['logo-1024.png', 1024, 1024, icon(1024)],
  ['logo-lockup-2000x600.png', 2000, 600, lockup(2000, 600)],
  ['logo-lockup-dark-2000x600.png', 2000, 600, lockup(2000, 600, C.forest, C.paper)],
];

// JPG twins (no alpha — light paper background reads clean everywhere).
const JPGS = [
  ['logo-1024.jpg', 1024, 1024, `<body style="display:grid;place-items:center;background:${C.paper}"><div>${mark(700)}</div></body>`],
  ['banner-1500x500.jpg', 1500, 500, banner(1500, 500)],
];

mkdirSync(OUT, { recursive: true });
const tmp = join(tmpdir(), 'deepfi-brand');
mkdirSync(tmp, { recursive: true });

writeFileSync(join(OUT, 'deepfi-mark.svg'), mark(100).replace(' width="100" height="100"', ''));
writeFileSync(join(OUT, 'deepfi-mark-dark.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${star('#1A3D2C', '#10291D')}</svg>`);
writeFileSync(join(OUT, 'deepfi-icon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="26" fill="${C.forest}"/><g transform="translate(18 19) scale(.84)">${MARK}</g></svg>`);

for (const [name, w, h, body] of [...ASSETS, ...JPGS]) {
  const html = join(tmp, `${name}.html`);
  writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>${BASE}</style></head>${body}</html>`);
  const isJpg = name.endsWith('.jpg');
  const shot = isJpg ? join(tmp, `${name}.png`) : join(OUT, name);
  const out = join(OUT, name);
  rmSync(out, { force: true });
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${w},${h}`, '--virtual-time-budget=6000', `--screenshot=${shot}`, `file://${html}`], { stdio: 'ignore' });
  if (isJpg) execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '90', shot, '--out', out], { stdio: 'ignore' });
  const kb = statSync(out).size / 1024;
  if (!kb) throw new Error(`empty render: ${name}`);
  console.log(`${name.padEnd(34)} ${w}x${h}  ${kb.toFixed(0)} KB`);
}
