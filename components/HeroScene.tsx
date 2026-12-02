'use client';

import { useEffect, useRef } from 'react';
import * as k from '@/lib/iso/iso-kit.mjs';
import * as G from '@/lib/iso/lathe.mjs';
import { tubePieces, tubeSvg } from '@/lib/iso/tube.mjs';
import { GPU, agentBody, coinStack, fanBlades, gpuCard, vaultBody } from '@/lib/iso/figures.mjs';

// The mining line, left to right on one long island: shaft → ore belt → refinery →
// wNVDAx coin belt → coin tray → treasury vault → GPU statue. The Foreman tours the line
// station to station in a loop while the belts, cart and GPU fans keep running.
const W = 1400;
const H = 620;

type Pt = [number, number, number];
type Ring = [number, number][];
const S = (p: unknown, s?: object) => k.solidSvg(p as never, s as never);
const L = (d: string, s?: object) => k.lineSvg(d, s as never);
const D = (pts: unknown[], s?: object) => k.dotsSvg(pts as never, s as never);
const up = (o: Pt) => G.frameOf(o, [0, 0, 1], [1, 0, 0], [0, 1, 0]);

const RX = 300;
const RY = 104;
const ISLAND: Ring = Array.from({ length: 44 }, (_, i) => {
  const a = (i / 44) * Math.PI * 2;
  const wob = 1 + 0.04 * Math.sin(a * 3 + 0.6) + 0.03 * Math.cos(a * 7 + 1.3);
  const c = Math.cos(a);
  const s = Math.sin(a);
  // A squarer ellipse, so the long sides stay straight enough to build on.
  return [Math.sign(c) * Math.pow(Math.abs(c), 0.7) * RX * wob, Math.sign(s) * Math.pow(Math.abs(s), 0.7) * RY * wob];
});

const SHAFT = { x: -258, y: -14, w: 26, d: 26 };
const SHAFT_C: [number, number] = [SHAFT.x + 13, SHAFT.y + 13];
const BELT1 = { x0: -226, x1: -116, y: -6, z: 18 };
const REFINERY = { x: -116, y: -28, w: 60, d: 50, r: 4 };
const BELT2 = { x0: -56, x1: 8, y: -6, z: 12 };
const TRAY = { x: 10, y: -30, w: 66, d: 54, r: 5 };
const VAULT_O: Pt = [118, -6, 0];
const CARD_O: Pt = [214, -12, 14];
const STOPS: Pt[] = [
  [SHAFT_C[0], SHAFT_C[1], 56],
  [REFINERY.x + 30, REFINERY.y + 25, 74],
  [VAULT_O[0], VAULT_O[1], 72],
  [CARD_O[0], CARD_O[1], 56],
  [40, -2, 54],
];
const START: Pt = [-400, -40, 160];

const P = k.fitProjection(
  [[-RX, -RY, -96], [RX, RY, -96], [-RX, RY, 4], [RX, -RY, 4], [-RX, -RY, 4], [RX, RY, 4], [STOPS[2][0], STOPS[2][1], 136], [STOPS[1][0], STOPS[1][1], 136], [-400, -40, 40], [404, -50, 50], [-380, 80, -40], [384, 70, -40]],
  W,
  H,
  { pad: 12, azimuth: 74 },
);
const at = (p: Pt) => k.iso(p, P);
const depth = (p: Pt) => k.depthOf(p, P);

/* ---------- island ---------- */
function island() {
  const out: string[] = [];
  const ledge = (f: number, fy: number, seed: number, dx: number) =>
    ISLAND.map(([x, y], i) => {
      const j = 1 + 0.08 * Math.sin(i * 2.3 + seed) + 0.05 * Math.cos(i * 3.7 + seed * 2);
      return [x * f * j + dx, y * fy * j] as [number, number];
    });
  const layers = [
    { f: 0.2, fy: 0.3, z: -92, h: 9, dx: -30, s: 6 },
    { f: 0.34, fy: 0.44, z: -83, h: 10, dx: 20, s: 5 },
    { f: 0.5, fy: 0.58, z: -72, h: 11, dx: 10, s: 4 },
    { f: 0.66, fy: 0.72, z: -60, h: 12, dx: 0, s: 3 },
    { f: 0.8, fy: 0.84, z: -47, h: 13, dx: -4, s: 2 },
    { f: 0.92, fy: 0.94, z: -33, h: 13, dx: 0, s: 1 },
  ];
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: -RX + 20, y: -RY + 10, w: RX * 2 - 40, d: RY * 2 - 20, r: 90 }, -104, 4, P)}" style="opacity:.14"/>`);
  for (const l of layers) {
    const ring = ledge(l.f, l.fy, l.s, l.dx);
    out.push(S(k.extrude(ring, l.z, l.h, P), { tone: 'mid', className: 'rock', inner: L(k.ringSeam(ring, l.z + l.h * 0.45, P), { tone: 'faint' }) }));
  }
  out.push(S(k.extrude(ISLAND, -20, 16, P), { tone: 'mid', className: 'soil', inner: L(k.ringSeam(ISLAND, -12, P), { tone: 'faint' }) }));
  out.push(S(k.extrude(ISLAND, -4, 4, P), { tone: 'mid', className: 'grass' }));
  out.push(L(k.onTop(ISLAND.map(([x, y]) => [x * 0.95, y * 0.9] as [number, number]), 0, P, true), { tone: 'faint' }));
  // A paved path runs the length of the line in front of the stations.
  const path = { x: -250, y: 34, w: 500, d: 14, r: 7 };
  out.push(S(k.slabOf(path, 0, 0.6, P, 6), { tone: 'lo', crease: 'none', className: 'pave' }));
  for (let x = path.x + 12; x < path.x + path.w - 6; x += 12) out.push(L(k.lineOnTop([x, path.y], [x, path.y + path.d], 0.6, P), { tone: 'faint' }));
  return out.join('');
}

/* ---------- small things that fill the island ---------- */
function tree(x: number, y: number, h: number) {
  return S(k.cylinder(x, y, 1.8, 0, 3 + h * 0.3, P, 12), { tone: 'mid', crease: 'none' }) + S(G.solidOf([[0, h * 0.42], [h * 0.45, h * 0.3, 1], [h, 0.4]], up([x, y, 3 + h * 0.3]), P), { tone: 'hi', className: 'leaf' });
}
const bush = (x: number, y: number, r: number) => S(G.sphereOf([x, y, r * 0.7], r, P), { tone: 'hi', className: 'leaf' });
const crystal = (x: number, y: number, h: number) => S(G.solidOf([[0, 3.2], [h * 0.75, 3.2], [h, 0.2]], up([x, y, 0]), P, { steps: 6 }), { tone: 'hi', lit: true });
function lamp(x: number, y: number) {
  return [
    S(k.cylinder(x, y, 2.4, 0, 1.4, P, 16), { tone: 'mid' }),
    S(k.cylinder(x, y, 0.8, 1.4, 22, P, 10), { tone: 'mid', crease: 'none' }),
    S(G.sphereOf([x, y, 25.4], 2.6, P), { tone: 'hi', className: 'lampglow' }),
  ].join('');
}
function rock(x: number, y: number, r: number) {
  const ring: Ring = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + x;
    return [x + Math.cos(a) * r * (1 + 0.2 * Math.sin(i * 2 + y)), y + Math.sin(a) * r * 0.8];
  });
  return S(k.extrude(ring, 0, r * 0.7, P), { tone: 'mid', className: 'rock' });
}
// A small floating islet with a tree and a crystal, to fill the sky around the line.
function islet(x: number, y: number, z: number, r: number, seed: number) {
  const ring = (f: number): Ring =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      const j = 1 + 0.12 * Math.sin(i * 2.1 + seed);
      return [x + Math.cos(a) * r * f * j, y + Math.sin(a) * r * 0.8 * f * j];
    });
  return [
    S(k.extrude(ring(0.35), z - 26, 8, P), { tone: 'mid', className: 'rock' }),
    S(k.extrude(ring(0.7), z - 18, 10, P), { tone: 'mid', className: 'rock' }),
    S(k.extrude(ring(1), z - 8, 6, P), { tone: 'mid', className: 'soil' }),
    S(k.extrude(ring(1), z - 2, 2, P), { tone: 'mid', className: 'grass' }),
    `<g transform="${k.translateAlong(P, [0, 0, z])}">${tree(x - r * 0.25, y - r * 0.1, r * 0.9)}${crystal(x + r * 0.35, y + r * 0.2, r * 0.5)}</g>`,
  ].join('');
}
const ISLETS: [number, number, number, number, number][] = [[-370, -40, 34, 24, 1], [-352, 66, -6, 15, 2], [374, -50, 42, 24, 3], [352, 58, -2, 15, 4]];
const decor = (x: number, y: number, svg: string) => ({ key: depth([x, y, 0]), svg });
const byKey = (list: { key: number; svg: string }[]) => [...list].sort((a, b) => a.key - b.key).map((d) => d.svg).join('');

/* ---------- stations ---------- */
function shaft() {
  const { x, y, w, d } = SHAFT;
  const out: string[] = [];
  out.push(S(k.slabOf({ x, y, w, d, r: 1 }, -0.4, 0.6, P, 2), { tone: 'hi', crease: 'none', className: 'visor' }));
  for (const plan of [{ x: x - 3, y: y - 3, w: w + 6, d: 3, r: 0.5 }, { x: x - 3, y, w: 3, d, r: 0.5 }, { x: x + w, y, w: 3, d, r: 0.5 }, { x: x - 3, y: y + d, w: w + 6, d: 3, r: 0.5 }]) {
    out.push(S(k.slabOf(plan, 0, 2.4, P, 2, 0.3), { tone: 'mid' }));
  }
  const legs: Pt[][] = [
    [[x - 2, y - 2, 2.4], [SHAFT_C[0], y + 4, 40]],
    [[x + w + 2, y - 2, 2.4], [SHAFT_C[0], y + 4, 40]],
    [[x - 2, y + d + 2, 2.4], [SHAFT_C[0], y + d - 4, 40]],
    [[x + w + 2, y + d + 2, 2.4], [SHAFT_C[0], y + d - 4, 40]],
  ];
  out.push(L(legs.map(([a, b]) => k.segment(a, b, P)).join(''), { tone: 'hi' }));
  out.push(L(k.segment([x + 2, y - 1, 18], [x + w - 2, y - 1, 18], P) + k.segment([x + 2, y + d + 1, 18], [x + w - 2, y + d + 1, 18], P), { tone: 'mid' }));
  out.push(S(k.slabOf({ x: SHAFT_C[0] - 3, y: y + 2, w: 6, d: d - 4, r: 0.6 }, 40, 3, P, 2, 0.4), { tone: 'mid' }));
  const wheel = G.frameAlong([SHAFT_C[0] + 3.4, SHAFT_C[1], 47], [1, 0, 0]);
  out.push(S(G.disc(-1.2, 1.2, 6.4, wheel, P), { tone: 'hi' }));
  out.push(L(G.spokesOf(wheel, 1.2, 1.4, 5.6, 6, P) + G.circleOf(wheel, 1.2, 1.4, P), { tone: 'mid' }));
  out.push(L(k.segment([SHAFT_C[0] + 3.4, SHAFT_C[1] - 6.4, 47], [SHAFT_C[0] + 3.4, SHAFT_C[1] - 6.4, 2], P), { tone: 'lo' }));
  // Skip hopper that tips ore onto the belt.
  out.push(S(k.slabOf({ x: x + w + 2, y: BELT1.y - 9, w: 12, d: 18, r: 1 }, BELT1.z, 8, P, 3, 0.4), { tone: 'mid' }));
  out.push(L(k.planOutline({ x: x + w + 4, y: BELT1.y - 7, w: 8, d: 14, r: 0.6 }, BELT1.z + 8, P, 2), { tone: 'lo' }));
  // Rails for the ore cart in front of the shaft.
  const ry = y + d + 12;
  out.push(L(k.onTop([[x - 18, ry + 2], [x + w + 50, ry + 2]], 0.1, P) + k.onTop([[x - 18, ry + 8], [x + w + 50, ry + 8]], 0.1, P), { tone: 'mid' }));
  for (let rx = x - 16; rx < x + w + 50; rx += 6) out.push(L(k.lineOnTop([rx, ry + 0.5], [rx, ry + 9.5], 0.1, P), { tone: 'faint' }));
  return out.join('');
}

function cart() {
  const plan = { x: SHAFT.x - 6, y: SHAFT.y + SHAFT.d + 11, w: 14, d: 12, r: 1.2 };
  const out = [S(k.slabOf(plan, 1.6, 7, P, 3, 0.4), { tone: 'mid' })];
  for (const [ox, oy, oz] of [[1.5, 1.5, 8.6], [6, 5, 8.6], [2, 7, 8.6], [9, 2, 8.6], [5, 3, 11.4]] as Pt[]) {
    out.push(S(k.slabOf({ x: plan.x + ox, y: plan.y + oy, w: 3.4, d: 3.4, r: 0.4 }, oz, 3.2, P, 2), { tone: 'hi', lit: true }));
  }
  for (const wx of [plan.x + 3, plan.x + plan.w - 3]) out.push(S(G.disc(0, 1, 2, G.frameAlong([wx, plan.y + plan.d, 2], [0, 1, 0]), P), { tone: 'mid' }));
  return `<g data-part="cart">${out.join('')}</g>`;
}

function belt(b: { x0: number; x1: number; y: number; z: number }, wide = 14) {
  const out: string[] = [];
  const y0 = b.y - wide / 2;
  for (let x = b.x0 + 8; x < b.x1; x += 26) {
    for (const yy of [y0 + 1.5, y0 + wide - 1.5]) out.push(S(k.cylinder(x, yy, 1.2, 0, b.z - 3, P, 10), { tone: 'mid', crease: 'none' }));
  }
  const frame = { x: b.x0, y: y0, w: b.x1 - b.x0, d: wide, r: 1 };
  out.push(S(k.slabOf(frame, b.z - 3, 2, P, 2, 0.4), { tone: 'mid' }));
  out.push(S(k.slabOf(k.insetPlan(frame, 1.6), b.z - 1, 1, P, 2), { tone: 'lo', className: 'beltface' }));
  for (let x = b.x0 + 4; x < b.x1 - 2; x += 5) out.push(L(k.lineOnTop([x, y0 + 1.8], [x, y0 + wide - 1.8], b.z, P), { tone: 'faint' }));
  for (const x of [b.x0 + 1.6, b.x1 - 1.6]) out.push(S(G.disc(-wide / 2 + 1, wide / 2 - 1, 2.2, G.frameAlong([x, b.y, b.z - 1.4], [0, 1, 0]), P), { tone: 'hi' }));
  out.push(S(k.slabOf({ x: b.x0, y: y0 - 1.2, w: b.x1 - b.x0, d: 1.2, r: 0.3 }, b.z - 1, 3.4, P, 2), { tone: 'mid' }));
  out.push(S(k.slabOf({ x: b.x0, y: y0 + wide, w: b.x1 - b.x0, d: 1.2, r: 0.3 }, b.z - 1, 3.4, P, 2), { tone: 'mid' }));
  out.push(D([b.x0 + 4, b.x1 - 4].map((x) => at([x, y0 + wide + 1.2, b.z + 1])), { size: 0.45 }));
  return out.join('');
}

const ORE_GAP = 15;
const ORES = Array.from({ length: 7 }, (_, i) => BELT1.x0 + 6 + i * ORE_GAP);
const COIN_GAP = 12;
const COINS = Array.from({ length: 5 }, (_, i) => BELT2.x0 + 4 + i * COIN_GAP);

const oreItems = () =>
  ORES.map((x, i) => `<g data-part="ore" data-x="${x}">${S(k.slabOf({ x: x - 2.4, y: BELT1.y - 2.4 + (i % 2) * 1.4, w: 4.8, d: 4.8, r: 0.6 }, BELT1.z, 4, P, 2), { tone: 'hi', lit: true })}</g>`).join('');
const coinItems = () =>
  COINS.map((x) => `<g data-part="coin" data-x="${x}">${S(k.cylinder(x, BELT2.y, 4, BELT2.z, 1.4, P, 24, 0.3), { tone: 'hi', className: 'gold' })}${L(k.ring(x, BELT2.y, 2.6, BELT2.z + 1.4, P, 20), { tone: 'mid' })}</g>`).join('');

function refinery() {
  const R = REFINERY;
  const out: string[] = [];
  const tanks: [number, number][] = [[R.x + 10, R.y - 10], [R.x + 34, R.y - 12]];
  // Two feed tanks behind the refinery, piped into its back wall.
  for (const [tx, ty] of tanks) {
    out.push(S(k.cylinder(tx, ty, 8, 0, 30, P, 40, 0.6), { tone: 'hi', inner: L(k.sideArc(tx, ty, 8, 10, P, 24) + k.sideArc(tx, ty, 8, 20, P, 24), { tone: 'faint' }) }));
    out.push(S(G.solidOf([[0, 8], [3, 6, 1], [5, 2]], up([tx, ty, 30]), P), { tone: 'hi' }));
    const route: Pt[] = [[tx, ty + 7.6, 24], [tx, R.y - 0.2, 24]];
    out.push(...tubePieces(route, 1.6, P, { maxLength: 40 }).map((p: unknown) => tubeSvg(p as never, { tone: 'hi' })));
  }
  // Housing, feed hopper and chimney.
  out.push(S(k.slabOf(R, 0, 40, P, 6, 1), { tone: 'hi', inner: L(k.sideSeam(R, 8, P, 6) + k.sideSeam(R, 32, P, 6), { tone: 'faint' }) }));
  out.push(L(k.planOutline(k.insetPlan(R, 3.5), 40, P, 6), { tone: 'faint' }));
  out.push(D(k.corners(R, 2.4).map(([x, y]) => at([x, y, 40])), { size: 0.45 }));
  out.push(S(k.slabOf({ x: R.x + 4, y: R.y + 8, w: 18, d: 18, r: 1.5 }, 40, 7, P, 3, 0.5), { tone: 'mid' }));
  out.push(S(k.slabOf({ x: R.x + 6, y: R.y + 10, w: 14, d: 14, r: 1 }, 47, 0.4, P, 2), { tone: 'hi', className: 'visor' }));
  const cx = R.x + R.w - 14;
  const cy = R.y + 12;
  out.push(S(k.cylinder(cx, cy, 5.4, 40, 26, P, 32), { tone: 'mid', inner: L(k.sideArc(cx, cy, 5.4, 52, P, 16), { tone: 'faint' }) }));
  out.push(S(k.cylinder(cx, cy, 6.8, 66, 2.2, P, 32), { tone: 'mid' }));
  out.push(`<g data-part="smoke">${[0, 1, 2].map((i) => L(k.ring(cx + i * 3, cy - i * 2, 4 + i * 2, 74 + i * 9, P, 28), { tone: 'faint' })).join('')}</g>`);
  // Front face: a window onto the glowing melt, vents, a gauge and a lit status lamp.
  const fy = R.y + R.d;
  out.push(S(k.slabOf({ x: R.x + 8, y: fy, w: 26, d: 1.4, r: 0.8 }, 12, 16, P, 3), { tone: 'mid' }));
  out.push(S(k.slabOf({ x: R.x + 10, y: fy + 1.4, w: 22, d: 0.4, r: 0.5 }, 14, 12, P, 2), { tone: 'hi', className: 'ember' }));
  out.push(L([16, 19, 22].map((z) => k.segment([R.x + 12, fy + 1.8, z], [R.x + 30, fy + 1.8, z], P)).join(''), { tone: 'lo' }));
  out.push(L([0, 1, 2, 3, 4].map((i) => k.segment([R.x + 40 + i * 3, fy, 10], [R.x + 40 + i * 3, fy, 30], P)).join(''), { tone: 'lo' }));
  const gauge = G.frameAlong([R.x + 50, fy, 35], [0, 1, 0]);
  out.push(S(G.disc(0, 1.2, 4, gauge, P), { tone: 'hi' }));
  out.push(L(G.spokesOf(gauge, 1.2, 2.8, 3.6, 14, P) + k.segment([R.x + 50, fy + 1.3, 35], [R.x + 52.4, fy + 1.3, 37], P), { tone: 'mid' }));
  out.push(S(G.sphereOf([R.x + 4, fy + 1.4, 35], 1.6, P), { tone: 'hi', lit: true }));
  // Output chute to the coin belt on the +x face.
  out.push(S(k.slabOf({ x: R.x + R.w, y: BELT2.y - 6, w: 6, d: 12, r: 1 }, BELT2.z, 6, P, 3, 0.4), { tone: 'mid' }));
  return out.join('');
}

function tray() {
  const out: string[] = [];
  out.push(S(k.slabOf(TRAY, 0, 4, P, 6, 1), { tone: 'mid' }));
  out.push(L(k.planOutline(k.insetPlan(TRAY, 3.5), 4, P, 6), { tone: 'faint' }));
  out.push(D(k.corners(TRAY, 6).map(([x, y]) => at([x, y, 4])), { size: 0.45 }));
  const stacks: [number, number, number, boolean][] = [[26, -16, 7, false], [52, -18, 5, false], [26, 8, 4, false], [54, 6, 8, true]];
  stacks.sort((a, b) => depth([a[0], a[1], 0]) - depth([b[0], b[1], 0]));
  for (const [x, y, n, lit] of stacks) out.push(`<g transform="${k.translateAlong(P, [0, 0, 4])}">${coinStack(x, y, n, P, lit)}</g>`);
  return out.join('');
}

function traces() {
  const routes: Ring[] = [
    [[140, 8], [160, 8], [168, 0], [188, 0]],
    [[140, 12], [164, 12], [172, 4], [188, 4]],
    [[-6, 26], [80, 26], [92, 16], [98, 16]],
  ];
  return [
    ...routes.map((r) => L(k.onTop(r, 0.1, P), { tone: 'mid' })),
    D(routes.flatMap((r) => [at([r[0][0], r[0][1], 0.1]), at([r[r.length - 1][0], r[r.length - 1][1], 0.1])]), { size: 1, tone: 'hi' }),
  ].join('');
}

function plinth() {
  const base = { x: CARD_O[0] - 68, y: CARD_O[1] - 26, w: 128, d: 52, r: 4 };
  const top = k.insetPlan(base, 6);
  return [
    S(k.slabOf(base, 0, 7, P, 4, 1), { tone: 'mid' }),
    S(k.slabOf(top, 7, 7, P, 4, 1), { tone: 'mid' }),
    L(k.planOutline(k.insetPlan(top, 3), 14, P, 4), { tone: 'faint' }),
    D(k.corners(top, 2.5).map(([x, y]) => at([x, y, 14])), { size: 0.5 }),
    S(k.slabOf({ x: CARD_O[0] - 14, y: base.y + base.d - 0.2, w: 28, d: 0.8, r: 0.2 }, 3, 8, P, 2), { tone: 'hi', className: 'gold' }),
  ].join('');
}

function waterfall() {
  const ex = 150;
  const ey = RY * 0.985;
  const stream: Ring = [[ex - 12, 54], [ex - 4, 66], [ex - 8, 80], [ex, ey]];
  const ribbon: Ring = [...stream.map(([x, y]) => [x - 3, y] as [number, number]), ...[...stream].reverse().map(([x, y]) => [x + 3, y] as [number, number])];
  return [
    S(k.cylinder(stream[0][0], stream[0][1], 6, 0, 0.6, P, 24), { tone: 'lo', crease: 'none', className: 'water' }),
    S(k.extrude(ribbon, 0, 0.4, P, { convex: false }), { tone: 'lo', crease: 'none', className: 'water' }),
    S(k.slabOf({ x: ex - 3, y: ey, w: 6, d: 0.6, r: 0.2 }, -62, 62, P, 2), { tone: 'lo', crease: 'none', className: 'water' }),
    L([0, 1, 2].map((i) => k.segment([ex - 1.5 + i * 1.5, ey + 0.7, -2], [ex - 1.5 + i * 1.5, ey + 0.7, -60 + i * 7], P)).join(''), { tone: 'faint', className: 'fall' }),
  ].join('');
}

/* ---------- scene ---------- */
const BACK = [
  decor(-280, -50, tree(-280, -50, 26)), decor(-236, -70, tree(-236, -70, 32)), decor(-204, -56, lamp(-204, -56)), decor(-176, -80, tree(-176, -80, 24)),
  decor(-150, -60, crystal(-150, -60, 16)), decor(-142, -68, crystal(-142, -68, 10)), decor(-40, -72, tree(-40, -72, 30)), decor(-18, -62, bush(-18, -62, 5)),
  decor(0, -82, tree(0, -82, 22)), decor(-6, -76, lamp(-6, -76)), decor(78, -78, tree(78, -78, 28)), decor(94, -58, crystal(94, -58, 14)),
  decor(150, -80, tree(150, -80, 24)), decor(166, -68, bush(166, -68, 4)), decor(262, -66, tree(262, -66, 30)), decor(284, -42, crystal(284, -42, 12)),
  decor(-262, -32, rock(-262, -32, 6)), decor(120, -62, rock(120, -62, 5)),
];
const FRONT = [
  decor(-286, 40, tree(-286, 40, 22)), decor(-220, 72, bush(-220, 72, 5)), decor(-190, 62, lamp(-190, 62)), decor(-150, 76, crystal(-150, 76, 14)),
  decor(-140, 84, crystal(-140, 84, 9)), decor(-96, 72, tree(-96, 72, 26)), decor(-60, 64, rock(-60, 64, 5)), decor(-30, 78, bush(-30, 78, 6)),
  decor(10, 66, lamp(10, 66)), decor(42, 82, tree(42, 82, 20)), decor(96, 70, bush(96, 70, 4.4)), decor(200, 64, lamp(200, 64)),
  decor(236, 76, crystal(236, 76, 16)), decor(246, 82, crystal(246, 82, 10)), decor(276, 48, tree(276, 48, 24)), decor(-250, 88, rock(-250, 88, 4)),
];

const SCENE = k.figureSvg({
  width: W,
  height: H,
  className: 'hero-svg',
  label: 'A long floating island laid out as a mining line: a mine shaft and ore cart, a belt carrying ore into a refinery, a belt of wNVDAx coins to a tray of coin stacks, a treasury vault and a GPU statue on a plinth, with trees, lamps, crystals and a waterfall. The Foreman robot flies along the line and stops over the coin tray.',
  body: [
    ...ISLETS.map(([x, y, z, r, seed]) => islet(x, y, z, r, seed)),
    island(),
    byKey(BACK),
    traces(),
    shaft(),
    belt(BELT1),
    oreItems(),
    refinery(),
    belt(BELT2, 12),
    coinItems(),
    tray(),
    vaultBody(P, VAULT_O),
    plinth(),
    gpuCard(P, CARD_O, { spin: 0 }),
    cart(),
    waterfall(),
    byKey(FRONT),
    `<g data-part="robot">${agentBody(P, [0, 0, 0])}</g>`,
  ],
});

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const lerp3 = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// The robot's path: it flies in once, then tours the stations round and round,
// one eased leg to each stop and a pause over each, bobbing gently all the while.
const LEG = 1400;
const PAUSE = 900;
const STEP = LEG + PAUSE;
function robotAt(t: number): Pt {
  const bob = Math.sin(t / 420) * 1.6;
  const lift = ([x, y, z]: Pt): Pt => [x, y, z + bob];
  if (t < LEG) return lift(lerp3(START, STOPS[0], ease(t / LEG)));
  const n = STOPS.length;
  const s = t - LEG;
  const i = Math.floor(s / STEP);
  const into = s - i * STEP;
  const from = STOPS[i % n];
  if (into < PAUSE) return lift(from);
  return lift(lerp3(from, STOPS[(i + 1) % n], ease((into - PAUSE) / LEG)));
}
// agentBody draws the thruster 14 units above its origin; lift the origin to put it at the stop.
const place = ([x, y, z]: Pt) => k.translateAlong(P, [x, y, z - 14]);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export default function HeroScene() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const robot = root.querySelector<SVGGElement>('[data-part="robot"]');
    const cartEl = root.querySelector<SVGGElement>('[data-part="cart"]');
    const ores = [...root.querySelectorAll<SVGGElement>('[data-part="ore"]')];
    const coins = [...root.querySelectorAll<SVGGElement>('[data-part="coin"]')];
    const fans = [...root.querySelectorAll<SVGPathElement>('[data-fan]')];
    const fanAt = (spin: number) => fans.forEach((f) => f.setAttribute('d', fanBlades(CARD_O[0] + Number(f.dataset.fan), CARD_O[1], GPU.fanR, CARD_O[2] + GPU.top, spin, P)));
    // Items move along a belt and wrap one gap back; they fade at both belt ends so the wrap never pops.
    const ride = (items: SVGGElement[], travel: number, gap: number, x0: number, x1: number) =>
      items.forEach((el) => {
        const dx = travel % gap;
        const x = Number(el.dataset.x) + dx;
        el.setAttribute('transform', k.translateAlong(P, [dx, 0, 0]));
        el.setAttribute('opacity', String(clamp01(Math.min((x1 - 4 - x) / 6, (x - x0) / 4))));
      });
    const still = () => {
      robot?.setAttribute('transform', place(STOPS[STOPS.length - 1]));
      cartEl?.removeAttribute('transform');
      ride(ores, 0, ORE_GAP, BELT1.x0, BELT1.x1);
      ride(coins, 0, COIN_GAP, BELT2.x0, BELT2.x1);
      fanAt(0);
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return still();

    // Runs for as long as the hero is on screen; the clock pauses while it is scrolled away.
    let frame = 0;
    let t = 0;
    let last = 0;
    const tick = (now: number) => {
      t += last ? Math.min(now - last, 50) : 16;
      last = now;
      robot?.setAttribute('transform', place(robotAt(t)));
      cartEl?.setAttribute('transform', k.translateAlong(P, [Math.sin(t / 1600) * 28, 0, 0]));
      ride(ores, t * 0.012, ORE_GAP, BELT1.x0, BELT1.x1);
      ride(coins, t * 0.01, COIN_GAP, BELT2.x0, BELT2.x1);
      fanAt(t * 0.006);
      frame = requestAnimationFrame(tick);
    };
    const start = () => { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } };
    const stop = () => { cancelAnimationFrame(frame); frame = 0; };
    robot?.setAttribute('transform', place(START));
    const seen = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
    seen.observe(root);
    return () => { stop(); seen.disconnect(); };
  }, []);

  return <div ref={ref} className="hero-art iso" data-theme="light" dangerouslySetInnerHTML={{ __html: SCENE }} />;
}
