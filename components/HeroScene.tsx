'use client';

import { useEffect, useRef } from 'react';
import { C, MODELS, Voxel, cubeSprite, drawVoxels, gpuModel, project } from '@/lib/voxel';

// The scene plays once (the agent flies in, hauls ore up the shaft, the GPU fans
// wind down) and then freezes on its last frame, like a video that does not loop.
const END = 6200;
const ORES = 6;
const oreStart = (i: number) => 2000 + i * 650;
const ORE_TRAVEL = 800;
const SPIN = 0.006; // fan speed at t=0, rad per ms

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

const TRUNK = '#6E6450';
const LEAF = '#62AE79';

type Layout = {
  v: number;
  ox: number;
  oy: number;
  shaft: { x: number; y: number };
  pile: [number, number, number][];
  world: Voxel[];
  card: { x: number; y: number; z: number; L: number; H: number };
};

// Terrain is planned on a coarse grid and drawn with half-size voxels, so the
// GPU statue, headframe and robot can have thin parts.
function layout(W: number, H: number): Layout {
  const G = W < 300 ? 10 : 12;
  const v = 4;
  const s = 2 * v;
  const c = (G - 1) / 2;
  // Shaft sits front-left so the hovering agent never covers the GPU statue.
  const sx = Math.floor(c) - 2;
  const sy = Math.floor(c) + 2;

  const heights: number[][] = [];
  for (let x = 0; x < G; x++) {
    heights[x] = [];
    for (let y = 0; y < G; y++) {
      const d = Math.hypot(x - c, y - c) / c;
      heights[x][y] = d > 1.05 ? 0 : Math.max(1, Math.round(4.2 - d * 3.4 + Math.sin(x * 1.3 + y * 0.7) * 0.7));
    }
  }
  // Flat yard around the shaft so the headframe, chip and ore pile stand level.
  const top = heights[sx][sy];
  for (let x = sx - 1; x <= sx + 4; x++) for (let y = sy - 2; y <= sy + 3; y++) if (heights[x]?.[y]) heights[x][y] = top;

  const solid = new Map<string, string>();
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const put = (x: number, y: number, z: number, color: string) => solid.set(key(x, y, z), color);
  const surf = (X: number, Y: number) => 2 * (heights[X >> 1]?.[Y >> 1] ?? 0); // fine z of the ground surface
  const paintTop = (X: number, Y: number, color: string) => {
    const z = surf(X, Y) - 1;
    if (z >= 0 && solid.has(key(X, Y, z))) put(X, Y, z, color);
  };

  // Ground with a rocky underside that tapers towards the island's edge.
  let maxDepth = 0;
  for (let x = 0; x < G; x++) {
    for (let y = 0; y < G; y++) {
      const h = 2 * heights[x][y];
      if (!h) continue;
      const depth = Math.max(1, Math.round((1.1 - Math.hypot(x - c, y - c) / c) * 6)) + ((x * 3 + y) % 2);
      maxDepth = Math.max(maxDepth, depth);
      for (let i = 0; i < 2; i++) {
        for (let j = 0; j < 2; j++) {
          const X = 2 * x + i;
          const Y = 2 * y + j;
          for (let Z = -depth; Z < h; Z++) {
            const grass = ((X * 7 + Y * 13) ^ (X * Y)) % 5 === 0 ? C.grassAlt : C.grass;
            const color = Z === h - 1 ? grass : Z >= h - 3 ? C.soil : Z >= 0 ? C.stone : Z < 2 - depth ? C.rockDark : C.rock;
            put(X, Y, Z, color);
          }
        }
      }
    }
  }

  const Z0 = 2 * top;
  const X0 = 2 * sx;
  const Y0 = 2 * sy;

  // GPU statue on two legs along the back of the island.
  const L = 2 * G - 4;
  const cardH = G - 2;
  const X1 = 3;
  const Yc = 2 * Math.floor(c) - 6;
  let floor = Z0;
  for (let x = X1; x <= X1 + L; x++) for (let y = Yc; y < Yc + 3; y++) floor = Math.max(floor, surf(x, y));
  const Zb = floor + 2;
  const legs = [X1 + 3, X1 + L - 4];
  for (const lx of legs) {
    for (let y = Yc; y < Yc + 3; y++) {
      for (let z = surf(lx, y); z > 0 && z < Zb; z++) put(lx, y, z, C.frame);
    }
  }

  // Circuit traces on the grass from the statue towards the shaft yard.
  for (let y = Yc + 3; y <= Y0 + 1; y++) paintTop(legs[1], y, C.trace);
  for (let x = X0 + 3; x <= legs[1]; x++) paintTop(x, Y0 + 1, C.trace);

  // Shaft, headframe and lamp.
  for (const [x, y] of [[X0, Y0], [X0 + 1, Y0], [X0, Y0 + 1], [X0 + 1, Y0 + 1]]) put(x, y, Z0 - 1, C.shaft);
  for (const [x, y] of [[X0 - 1, Y0 - 1], [X0 + 2, Y0 - 1], [X0 - 1, Y0 + 2], [X0 + 2, Y0 + 2]]) {
    for (let z = Z0; z < Z0 + 6; z++) put(x, y, z, C.frame);
  }
  for (let k = -1; k <= 2; k++) {
    for (const [x, y] of [[X0 + k, Y0 - 1], [X0 + k, Y0 + 2], [X0 - 1, Y0 + k], [X0 + 2, Y0 + k]]) put(x, y, Z0 + 6, C.frame);
  }
  put(X0, Y0 + 2, Z0 + 7, C.beam);
  put(X0 + 1, Y0 + 2, Z0 + 7, C.beam);
  put(X0 - 1, Y0 - 1, Z0 + 7, C.lamp);

  // A chip with pins where the traces meet.
  for (let x = X0 + 5; x <= X0 + 7; x++) for (let y = Y0 - 2; y <= Y0; y++) put(x, y, Z0, x === X0 + 6 && y === Y0 - 1 ? C.led : C.rack);
  for (const y of [Y0 - 2, Y0]) put(X0 + 8, y, Z0 - 1, C.silver);

  // Stream from the yard to the island's edge, then a waterfall off the side.
  const WX = X0 - 3;
  let edge = Y0;
  while (surf(WX, edge + 1)) edge++;
  for (let y = Y0 + 1; y <= edge; y++) paintTop(WX, y, y % 3 ? C.water : C.waterLight);
  for (let z = surf(WX, edge) - 1; z > -maxDepth - 8; z--) put(WX, edge + 1, z, (z + 99) % 3 ? C.water : C.waterLight);

  const tree = (cx: number, cy: number) => {
    const X = 2 * cx;
    const Y = 2 * cy;
    const z = surf(X, Y);
    if (!z) return;
    put(X, Y, z, TRUNK);
    put(X, Y, z + 1, TRUNK);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) put(X + i, Y + j, z + 2, LEAF);
    for (let i = 0; i <= 1; i++) for (let j = 0; j <= 1; j++) put(X - i, Y - j, z + 3, i + j === 0 ? C.grassAlt : LEAF);
  };
  const crystal = (cx: number, cy: number) => {
    const X = 2 * cx + 1;
    const Y = 2 * cy + 1;
    const z = surf(X, Y);
    if (!z) return;
    put(X, Y, z, C.ore);
    put(X, Y, z + 1, C.ore);
    put(X, Y, z + 2, C.oreLight);
    put(X - 1, Y, z, C.oreLight);
  };
  const at = (fx: number, fy: number) => [Math.round(fx * G), Math.round(fy * G)];
  [at(0.12, 0.5), at(0.78, 0.72), at(0.55, 0.88), at(0.85, 0.4)].forEach(([x, y]) => tree(x, y));
  [at(0.17, 0.75), at(0.7, 0.5), at(0.92, 0.6)].forEach(([x, y]) => crystal(x, y));

  // Only keep voxels with a face the camera can see (+x, +y or top is open).
  const world: Voxel[] = [];
  for (const [k, color] of solid) {
    const [x, y, z] = k.split(',').map(Number);
    if (!solid.has(key(x + 1, y, z)) || !solid.has(key(x, y + 1, z)) || !solid.has(key(x, y, z + 1))) world.push([x, y, z, color]);
  }

  const PX = X0 + 4;
  const PY = Y0 + 4;
  const pile: [number, number, number][] = [
    [PX, PY, Z0],
    [PX + 1, PY, Z0],
    [PX, PY + 1, Z0],
    [PX + 1, PY + 1, Z0],
    [PX + 2, PY, Z0],
    [PX, PY, Z0 + 1],
  ];

  const ox = W < 2 * G * s + 60 ? W / 2 : Math.min(W * 0.75, W - G * s - 6);
  const oy = H - G * s - s - maxDepth * v;
  // Centre of the shaft's top face: top vertex of the inner fine voxel.
  const p = project(X0 + 1, Y0 + 1, Z0 - 1, v, ox, oy);
  return { v, ox, oy, shaft: { x: p.left + v, y: p.top }, pile, world, card: { x: X1, y: Yc, z: Zb, L, H: cardH } };
}

const caches = new Map<string, HTMLCanvasElement>();
let cachedLayout: { key: string; L: Layout } | null = null;

function layer(key: string, W: number, H: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const hit = caches.get(key);
  if (hit) return hit;
  if (caches.size > 8) caches.clear();
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  paint(ctx);
  caches.set(key, canvas);
  return canvas;
}

function paintSky(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const topCol = [185, 230, 198];
  const bottomCol = [238, 248, 234];
  const bands = 9;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const level = (y / H) * (bands - 1);
    for (let x = 0; x < W; x++) {
      const step = Math.floor(level) + (level % 1 > BAYER[(x & 3) + (y & 3) * 4] / 16 ? 1 : 0);
      const col = mix(topCol, bottomCol, step / (bands - 1));
      const i = (y * W + x) * 4;
      img.data[i] = col[0];
      img.data[i + 1] = col[1];
      img.data[i + 2] = col[2];
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Pale moon with a dithered shadow side.
  const cx = Math.round(W * 0.8);
  const cy = Math.round(H * 0.26);
  const r = Math.round(Math.min(W, H) * 0.17);
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      if (x * x + y * y > r * r) continue;
      const shadow = (x + r * 0.35) ** 2 + (y - r * 0.2) ** 2 > (r * 0.95) ** 2;
      const dither = BAYER[((cx + x) & 3) + ((cy + y) & 3) * 4] < 8;
      ctx.fillStyle = shadow && dither ? '#CFEBD5' : '#E6F6E4';
      ctx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
}

const CLOUDS = [
  { x: 0.08, y: 0.2, w: 18 },
  { x: 0.46, y: 0.12, w: 12 },
  { x: 0.62, y: 0.42, w: 22 },
  { x: 0.9, y: 0.55, w: 14 },
];

function paintClouds(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  ctx.fillStyle = '#F6FCF4';
  for (const c of CLOUDS) {
    const x = Math.round(((c.x * W + t * 0.0025) % (W + 40)) - 20);
    const y = Math.round(c.y * H);
    ctx.fillRect(x + 4, y, c.w - 6, 2);
    ctx.fillRect(x, y + 2, c.w, 3);
    ctx.fillRect(x + 2, y + 5, c.w - 2, 1);
  }
}

function render(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  ctx.imageSmoothingEnabled = false;
  if (!cachedLayout || cachedLayout.key !== `${W}x${H}`) cachedLayout = { key: `${W}x${H}`, L: layout(W, H) };
  const L = cachedLayout.L;
  const v = L.v;
  const arrived = Array.from({ length: ORES }, (_, i) => t >= oreStart(i) + ORE_TRAVEL).filter(Boolean).length;

  ctx.drawImage(layer(`sky:${W}x${H}`, W, H, (c) => paintSky(c, W, H)), 0, 0);
  paintClouds(ctx, W, H, t);

  // Fans start fast and ease to a stop exactly at END.
  const spin = ((SPIN * END) / 3) * (1 - Math.pow(1 - Math.min(t, END) / END, 3));
  const { x: cx, y: cy, z: cz, L: len, H: h } = L.card;
  const card = gpuModel(len, h, spin).map(([x, y, z, col]): Voxel => [x + cx, y + cy, z + cz, col]);
  const pile = L.pile.slice(0, arrived).map(([x, y, z], i): Voxel => [x, y, z, i === ORES - 1 ? C.oreLight : C.ore]);
  drawVoxels(ctx, [...L.world, ...card, ...pile], v, L.ox, L.oy);

  // Agent: flies in from the top right, then hovers over the shaft.
  const hoverX = L.shaft.x;
  const hoverY = L.shaft.y - 11 * v;
  const k = ease(t / 1800);
  const bob = t < END ? Math.round(Math.sin(t / 280) * 1.4) : 0;
  const dx = Math.round(W + 30 + (hoverX - W - 30) * k);
  const dy = Math.round(-60 + (hoverY + 60) * k) + bob;

  // Scan beam, dithered so it stays pixel art; thins out as the shift ends.
  const beamOn = t > 1800 && t < 6000 ? Math.min(1, (t - 1800) / 300, (6000 - t) / 600) : 0;
  if (beamOn > 0) {
    ctx.fillStyle = '#FFF8DC';
    for (let y = dy; y < L.shaft.y; y++) {
      const f = (y - dy) / (L.shaft.y - dy);
      const half = Math.round(1 + f * v * 1.6);
      const bx = Math.round(dx + (hoverX - dx) * f);
      for (let x = bx - half; x <= bx + half; x++) {
        if (BAYER[(x & 3) + (y & 3) * 4] / 16 < beamOn * 0.45) ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  for (let i = 0; i < ORES; i++) {
    const f = (t - oreStart(i)) / ORE_TRAVEL;
    if (f <= 0 || f >= 1) continue;
    const oy = Math.round(L.shaft.y + (dy - L.shaft.y) * ease(f) - v);
    ctx.drawImage(cubeSprite(i % 2 ? C.oreLight : C.ore, v), Math.round(hoverX - v), oy);
  }

  // Thruster voxel (2,1,0) sits on (dx, dy).
  drawVoxels(ctx, MODELS.agent, v, dx - v, dy - 3.5 * v);
}

export default function HeroScene() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let done = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let start = 0;
    let raf = 0;

    const fit = () => {
      const box = canvas.getBoundingClientRect();
      const scale = box.width >= 600 ? 3 : 2;
      canvas.width = Math.max(1, Math.ceil(box.width / scale));
      canvas.height = Math.max(1, Math.ceil(box.height / scale));
    };

    const tick = (now: number) => {
      if (!start) start = now;
      const t = now - start;
      if (t >= END) {
        done = true;
        render(ctx, canvas.width, canvas.height, END);
        return;
      }
      render(ctx, canvas.width, canvas.height, t);
      raf = requestAnimationFrame(tick);
    };

    fit();
    if (done) render(ctx, canvas.width, canvas.height, END);
    else raf = requestAnimationFrame(tick);

    const observer = new ResizeObserver(() => {
      fit();
      if (done) render(ctx, canvas.width, canvas.height, END);
    });
    observer.observe(canvas);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={ref}
      className="hero-canvas"
      role="img"
      aria-label="Pixel art GPU island: a giant graphics card statue stands over a mine shaft while the DeepFi AI agent, a hovering robot, hauls ore into a pile."
    />
  );
}
