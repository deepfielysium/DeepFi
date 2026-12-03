// Isometric figures for DeepFi, drawn with Ryan's Anatomy kit (iso-kit, lathe, tube).
// The kit is MIT. See LICENSE-anatomy. These figures are DeepFi's own drawings.
// Each figure is a small real object whose working is the idea it stands for.
import * as k from './iso-kit.mjs';
import * as G from './lathe.mjs';
import { tubePieces, tubeSvg } from './tube.mjs';

const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const at = (p, P) => k.iso(p, P);
const deep = (P) => (a, b) => k.depthOf([a[0], a[1], a[2] ?? 0], P) - k.depthOf([b[0], b[1], b[2] ?? 0], P);
const byDepth = (points, P) => [...points].sort(deep(P));
const halo = (plan, z, h, P) => `<path class="iso-halo" d="${k.haloOf(plan, z, h, P)}"/>`;
const up = (o) => G.frameOf(o, [0, 0, 1], [1, 0, 0], [0, 1, 0]);
// A vertical face path: rectangle on the plane y = face, from (x0, z0) to (x1, z1).
const onFaceY = (y, x0, x1, z0, z1, P) => k.pathOf([at([x0, y, z0], P), at([x1, y, z0], P), at([x1, y, z1], P), at([x0, y, z1], P)], true);
const onFaceX = (x, y0, y1, z0, z1, P) => k.pathOf([at([x, y0, z0], P), at([x, y1, z0], P), at([x, y1, z1], P), at([x, y0, z1], P)], true);

// Bench plate on four feet: groove, corner screws in rings.
function plate(plan, P, { h = 6, foot = 3, screws = true } = {}) {
  const out = [halo(plan, -h - foot, h + foot, P)];
  for (const [x, y] of byDepth(k.corners(plan, 9), P)) {
    out.push(S(k.cylinder(x, y, 3.4, -h - foot, foot, P, 20), { tone: 'lo' }));
  }
  out.push(S(k.slabOf(plan, -h, h, P, 8, 1), { tone: 'mid' }));
  out.push(L(k.planOutline(k.insetPlan(plan, 3.5), 0, P), { tone: 'faint' }));
  if (screws) {
    const sc = k.corners(plan, 7);
    out.push(L(sc.map(([x, y]) => k.ring(x, y, 1.5, 0, P, 14)).join(''), { tone: 'lo' }));
    out.push(D(sc.map(([x, y]) => at([x, y, 0], P)), { size: 0.45 }));
  }
  return out.join('');
}

// Label plate with three rule lines, lying on a top face.
function label(x, y, w, z, P) {
  const plan = { x, y, w, d: 7, r: 1 };
  const out = [S(k.slabOf(plan, z, 0.6, P, 3), { tone: 'lo', crease: 'none' })];
  [1.8, 3.5, 5.2].forEach((dy, i) => out.push(L(k.lineOnTop([x + 2, y + dy], [x + w - 2 - i * 4, y + dy], z + 0.6, P), { tone: 'faint', free: true })));
  return out.join('');
}

function make(name, width, height, extremes, build, { pad = 10, azimuth = 45, label: text }) {
  const P = k.fitProjection(extremes, width, height, { pad, azimuth });
  return { name, w: width, h: height, svg: k.figureSvg({ width, height, label: text, body: build(P) }) };
}

/* ---------- Foreman: the AI agent ---------- */
export function agentBody(P, o = [0, 0, 0]) {
  const [ox, oy, oz] = o;
  const t = ([x, y, z]) => [x + ox, y + oy, z + oz];
  const pl = (p) => ({ ...p, x: p.x + ox, y: p.y + oy });
  const out = [];
  const z0 = oz;
  // Thruster bell under the body, then the back arm.
  out.push(S(G.solidOf([[0, 7], [2, 7], [6, 4.4, 1], [8, 3.6]], G.frameOf(t([0, 0, 14]), [0, 0, -1], [1, 0, 0], [0, 1, 0]), P), { tone: 'mid' }));
  out.push(S(G.sphereOf(t([-16, 0, 36]), 3.4, P), { tone: 'mid' }));
  out.push(S(k.slabOf(pl({ x: -19.5, y: -3, w: 5, d: 6, r: 2 }), z0 + 21, 13, P, 3, 0.5), { tone: 'mid' }));
  // Body with a seam band, chest panel and lit core.
  const body = pl({ x: -14, y: -12, w: 28, d: 24, r: 6 });
  out.push(S(k.slabOf(body, z0 + 14, 26, P, 8, 1), { tone: 'hi', inner: L(k.sideSeam(body, z0 + 22, P, 8), { tone: 'faint' }) + L(k.sideSeam(body, z0 + 36, P, 8), { tone: 'faint' }) }));
  out.push(L(onFaceY(oy + 12, ox - 8, ox + 8, z0 + 24, z0 + 34, P), { tone: 'lo' }));
  out.push(S(G.disc(0, 1.6, 4, G.frameAlong(t([0, 12, 29]), [0, 1, 0]), P), { tone: 'hi', lit: true }));
  out.push(L(G.circleOf(G.frameAlong(t([0, 12, 29]), [0, 1, 0]), 1.6, 2, P), { tone: 'lit' }));
  out.push(D([t([-6, 12, 25.5]), t([6, 12, 25.5]), t([-6, 12, 32.5]), t([6, 12, 32.5])].map((p) => at(p, P)), { size: 0.45 }));
  out.push(D([t([14, -6, 18]), t([14, 6, 18]), t([14, -6, 38]), t([14, 6, 38])].map((p) => at(p, P)), { size: 0.4, tone: 'lo' }));
  // Front arm with a two-finger clamp.
  out.push(S(G.sphereOf(t([16, 0, 36]), 3.4, P), { tone: 'mid' }));
  out.push(S(k.slabOf(pl({ x: 14.5, y: -3, w: 5, d: 6, r: 2 }), z0 + 21, 13, P, 3, 0.5), { tone: 'mid' }));
  out.push(S(k.slabOf(pl({ x: 15.2, y: -2.6, w: 3.6, d: 1.6, r: 0.6 }), z0 + 16, 5, P, 2), { tone: 'mid' }));
  out.push(S(k.slabOf(pl({ x: 15.2, y: 1, w: 3.6, d: 1.6, r: 0.6 }), z0 + 16, 5, P, 2), { tone: 'mid' }));
  // Neck, head, visor and eyes.
  out.push(S(k.cylinder(ox, oy, 4, z0 + 40, 3.4, P, 24), { tone: 'mid' }));
  out.push(L(k.knurl(ox, oy, 4, z0 + 40, z0 + 43.4, 16, P), { tone: 'lo' }));
  out.push(S(G.disc(0, 2, 4.2, G.frameAlong(t([-13, 0, 53]), [-1, 0, 0]), P), { tone: 'mid' }));
  const head = pl({ x: -13, y: -11, w: 26, d: 22, r: 5 });
  out.push(S(k.slabOf(head, z0 + 43, 19, P, 8, 1), { tone: 'hi', inner: L(k.sideSeam(head, z0 + 46, P, 8), { tone: 'faint' }) }));
  out.push(L(k.planOutline(k.insetPlan(head, 3), z0 + 62, P), { tone: 'faint' }));
  out.push(D(k.corners(head, 2.6).map(([x, y]) => at([x, y, z0 + 62], P)), { size: 0.4 }));
  out.push(S(k.slabOf(pl({ x: -10, y: 11, w: 20, d: 1.4, r: 0.7 }), z0 + 48, 10, P, 3), { tone: 'hi', className: 'visor' }));
  out.push(S(G.sphereOf(t([-4.5, 12.6, 53]), 1.7, P), { tone: 'hi', lit: true }));
  out.push(S(G.sphereOf(t([4.5, 12.6, 53]), 1.7, P), { tone: 'hi', lit: true }));
  out.push(S(G.disc(0, 2, 4.2, G.frameAlong(t([13, 0, 53]), [1, 0, 0]), P), { tone: 'mid' }));
  out.push(L(G.circleOf(G.frameAlong(t([13, 0, 53]), [1, 0, 0]), 2, 2.4, P), { tone: 'lo' }));
  // Antenna with a lit tip.
  out.push(S(k.cylinder(ox + 5, oy - 4, 1.6, z0 + 62, 1.4, P, 16), { tone: 'mid' }));
  out.push(S(k.cylinder(ox + 5, oy - 4, 0.7, z0 + 63.4, 9, P, 12), { tone: 'mid', crease: 'none' }));
  out.push(S(G.sphereOf(t([5, -4, 74.4]), 2.2, P), { tone: 'hi', lit: true }));
  return out.join('');
}

function agent() {
  const dock = { x: -32, y: -30, w: 64, d: 60, r: 10 };
  return make('agent', 220, 240, [...k.boxCorners(dock, -9, 0), [0, 0, 92], [20, 0, 50], [-20, 0, 50]], (P) => [
    plate(dock, P),
    S(k.cylinder(0, 0, 21, 0, 2.4, P, 64, 0.6), { tone: 'mid' }),
    L([16, 11.5, 7].map((r) => k.ring(0, 0, r, 2.4, P, 48)).join(''), { tone: 'lo' }),
    L(k.radialTicks(0, 0, 19.5, 40, 5, 2.4, [0.8, 1.6], P).major, { tone: 'mid' }),
    label(-26, 19, 20, 0, P),
    `<path class="iso-halo" d="${k.haloOf({ x: -12, y: -10, w: 24, d: 20, r: 8 }, 2.4, 0.1, P)}" style="opacity:.25"/>`,
    agentBody(P, [0, 0, 6]),
  ], { label: 'The Foreman, a small hovering robot over its charging dock' });
}

/* ---------- Epoch keeper: hourglass ---------- */
function hourglass() {
  const posts = [90, 210, 330].map((a) => [Math.cos((a * Math.PI) / 180) * 17, Math.sin((a * Math.PI) / 180) * 17]);
  return make('hourglass', 200, 240, [[-24, -24, -4], [24, 24, -4], [0, 0, 62]], (P) => {
    const sorted = byDepth(posts, P);
    const back = sorted.slice(0, 1);
    const front = sorted.slice(1);
    const post = ([x, y]) => S(k.cylinder(x, y, 1.8, 4, 48, P, 16), { tone: 'mid', crease: 'none' }) + L(k.sideArc(x, y, 1.8, 28, P, 8), { tone: 'faint' });
    const glass = G.frameOf([0, 0, 4], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    return [
      halo({ x: -22, y: -22, w: 44, d: 44, r: 22 }, -4, 4, P),
      S(k.cylinder(0, 0, 22, -4, 4, P, 72, 0.8), { tone: 'mid' }),
      L(k.ring(0, 0, 18.5, 0, P, 64), { tone: 'faint' }),
      L(k.radialTicks(0, 0, 21, 24, 6, 0, [1, 2], P).major, { tone: 'lo' }),
      ...back.map(post),
      S(G.solidOf([[0, 13], [8, 14.6, 1], [18, 7, 1], [21.5, 2.2], [24.5, 2.2], [28, 7, 1], [38, 14.6, 1], [44, 13]], glass, P), { tone: 'hi' }),
      S(G.solidOf([[0.2, 12.6], [5, 12, 1], [11, 5, 1], [14, 0.4]], glass, P), { tone: 'hi', lit: true }),
      S(G.solidOf([[33, 9.6], [38, 12.4, 1], [42, 12.4]], glass, P), { tone: 'hi', lit: true }),
      L(k.segment([0, 0, 25.5], [0, 0, 18], P), { tone: 'lit' }),
      ...front.map(post),
      S(k.cylinder(0, 0, 21, 48, 4.4, P, 72, 0.8), { tone: 'mid' }),
      L(k.knurl(0, 0, 21, 48.6, 51.8, 64, P), { tone: 'faint' }),
      D(posts.map(([x, y]) => at([x, y, 52.4], P)), { size: 0.5 }),
      L(k.ring(0, 0, 6, 52.4, P, 32), { tone: 'lo' }),
      S(k.cylinder(0, 0, 3, 52.4, 3, P, 20), { tone: 'mid' }),
    ].join('');
  }, { label: 'An hourglass on a ticked base, sand running into the lower bulb: one epoch per hour' });
}

/* ---------- Claim planner: wNVDAx coins ---------- */
export function coinStack(x, y, n, P, lit = true) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const z = i * 2.6;
    const top = i === n - 1;
    out.push(S(k.cylinder(x, y, 11, z, 2.6, P, 56, 0.4), { tone: 'hi', lit: top && lit, inner: L(k.knurl(x, y, 11, z + 0.4, z + 2.2, 60, P, 0.3), { tone: 'faint' }) }));
  }
  const z = n * 2.6;
  out.push(L(k.ring(x, y, 8.6, z, P, 48), { tone: lit ? 'lit' : 'lo' }));
  out.push(L(k.radialTicks(x, y, 8.6, 24, 3, z, [0.6, 1.2], P).major, { tone: 'lo' }));
  out.push(L(k.planOutline({ x: x - 3.5, y: y - 3.5, w: 7, d: 7, r: 1 }, z, P, 3), { tone: lit ? 'lit' : 'mid' }));
  out.push(D([[x - 1.5, y - 1.5], [x + 1.5, y - 1.5], [x - 1.5, y + 1.5], [x + 1.5, y + 1.5]].map(([a, b]) => at([a, b, z], P)), { size: 0.4, tone: 'hi' }));
  return out.join('');
}

function coins() {
  const tray = { x: -32, y: -26, w: 64, d: 52, r: 8 };
  return make('coins', 240, 200, [...k.boxCorners(tray, -9, 0), [-10, -6, 24], [14, 8, 12]], (P) => [
    plate(tray, P),
    S(k.slabOf(k.insetPlan(tray, 6), 0, 1.4, P, 8), { tone: 'lo', crease: 'none' }),
    label(-26, 16, 18, 1.4, P),
    coinStack(-10, -6, 8, P, false),
    coinStack(12, 6, 4, P, true),
  ].join(''), { label: 'Two stacks of wNVDAx reward coins on a tray, the smaller stack ready to claim' });
}

/* ---------- Lock-time: padlock with a 21-day ruler ---------- */
function lock() {
  const base = { x: -34, y: -20, w: 68, d: 40, r: 6 };
  const shackle = Array.from({ length: 25 }, (_, i) => {
    const a = Math.PI - (i / 24) * Math.PI;
    return [Math.cos(a) * 9, 0, 34 + Math.sin(a) * 12];
  });
  const route = [[-9, 0, 30], ...shackle, [9, 0, 30]];
  return make('lock', 240, 220, [...k.boxCorners(base, -9, 0), [0, 0, 48]], (P) => {
    const body = { x: -16, y: -7, w: 32, d: 14, r: 3 };
    const strip = { x: -30, y: 11, w: 60, d: 6, r: 1 };
    const ticks = k.topTicks(strip.x + 3, strip.x + strip.w - 3, 2.6, 5, strip.y + 0.6, 0.6, [1.6, 3], P);
    return [
      plate(base, P),
      S(k.slabOf(strip, 0, 0.6, P, 3), { tone: 'lo', crease: 'none' }),
      L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }),
      S(k.slabOf({ x: 21, y: 11.6, w: 3, d: 4.8, r: 0.8 }, 0.6, 2.4, P, 2), { tone: 'hi', lit: true }),
      ...tubePieces(route, 2.4, P, { maxLength: 60 }).map((piece) => tubeSvg(piece, { tone: 'hi' })),
      S(k.slabOf(body, 0, 30, P, 6, 1), { tone: 'hi', inner: L(k.sideSeam(body, 26, P, 6), { tone: 'faint' }) + L(k.sideSeam(body, 4, P, 6), { tone: 'faint' }) }),
      ...[-9, 9].map((x) => S(k.cylinder(x, 0, 3.6, 30, 1.6, P, 24), { tone: 'mid' })),
      S(G.disc(0, 0.8, 4.4, G.frameAlong([0, 7, 15], [0, 1, 0]), P), { tone: 'mid' }),
      L(G.circleOf(G.frameAlong([0, 7, 15], [0, 1, 0]), 0.8, 2, P) + k.segment([0, 7.8, 13.6], [0, 7.8, 10.2], P), { tone: 'lit' }),
      D([[-12, 7, 26], [12, 7, 26], [-12, 7, 6], [12, 7, 6]].map((p) => at(p, P)), { size: 0.45 }),
    ].join('');
  }, { label: 'A padlock on a plate with a 21-day ruler; the marker shows where the lock period ends' });
}

/* ---------- Treasury: safe with dial and wheel ---------- */
export function vaultBody(P, [ox, oy, oz] = [0, 0, 0]) {
  const t = ([x, y, z]) => [x + ox, y + oy, z + oz];
  const pl = (p) => ({ ...p, x: p.x + ox, y: p.y + oy });
  const body = pl({ x: -22, y: -20, w: 44, d: 40, r: 3 });
  const wheel = G.frameAlong(t([7, 24.5, 22]), [0, 1, 0]);
  const dial = G.frameAlong(t([-9, 24.5, 27]), [0, 1, 0]);
  const spokes = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2 + Math.PI / 4);
  return [
    halo(body, oz - 6, 6, P),
    ...byDepth(k.corners(body, 6), P).map(([x, y]) => S(k.cylinder(x, y, 3, oz - 6, 6, P, 20), { tone: 'lo' })),
    S(k.slabOf(body, oz, 48, P, 4, 1), { tone: 'mid', inner: L(k.sideSeam(body, oz + 44, P, 4), { tone: 'faint' }) }),
    L(k.planOutline(k.insetPlan(body, 4), oz + 48, P, 4), { tone: 'faint' }),
    D(k.corners(body, 2.2).map(([x, y]) => at([x, y, oz + 48], P)), { size: 0.45 }),
    S(k.slabOf(pl({ x: -18, y: 20, w: 36, d: 2.4, r: 1.2 }), oz + 4, 38, P, 3, 0.4), { tone: 'hi' }),
    L(onFaceY(oy + 22.4, ox - 15, ox + 15, oz + 7, oz + 39, P), { tone: 'faint' }),
    ...[[8, 14], [28, 34]].map(([a, b]) => S(k.cylinder(ox - 19, oy + 22.6, 1.4, oz + a, b - a, P, 14), { tone: 'mid' })),
    S(G.disc(0, 1.4, 3, wheel, P), { tone: 'mid' }),
    L(G.spokesOf(wheel, 1.4, 3, 8.6, 4, P, { phase: Math.PI / 4 }) + G.circleOf(wheel, 1.4, 8.6, P), { tone: 'hi' }),
    ...spokes.map((a) => S(G.sphereOf(G.pointOf(wheel, 1.4, 9.4, a), 1.2, P), { tone: 'mid' })),
    S(G.disc(0, 2, 6, dial, P), { tone: 'hi', lit: true }),
    L(G.spokesOf(dial, 2, 4.6, 5.6, 30, P), { tone: 'lit' }),
    S(G.disc(2, 3.2, 2, dial, P), { tone: 'mid' }),
    D([[-15, 22.4, 7], [15, 22.4, 7], [-15, 22.4, 39], [15, 22.4, 39]].map((p) => at(t(p), P)), { size: 0.4 }),
    k.faceTextSvg(k.sideMatrix([ox - 6, oy + 22.4], oz + 12, P, 'left'), 'DeepFi', { size: 3, tone: 'lo' }),
  ].join('');
}

function vault() {
  const body = { x: -22, y: -20, w: 44, d: 40, r: 3 };
  return make('vault', 220, 240, [...k.boxCorners(body, -6, 50), [0, 26, 20]], (P) => vaultBody(P), { label: 'A treasury safe on feet with a lit combination dial and a handle wheel' });
}

/* ---------- Lock advisor: power ramp steps ---------- */
function ramp() {
  const base = { x: -44, y: -18, w: 88, d: 36, r: 6 };
  const steps = [4, 8, 12, 16, 20, 24, 28];
  return make('ramp', 260, 200, [...k.boxCorners(base, -9, 0), [40, 0, 48]], (P) => {
    const strip = { x: -40, y: 10, w: 80, d: 6, r: 1 };
    const ticks = k.topTicks(strip.x + 2, strip.x + strip.w - 2, 3.8, 5, strip.y + 0.6, 0.6, [1.6, 3], P);
    return [
      plate(base, P),
      S(k.slabOf(strip, 0, 0.6, P, 3), { tone: 'lo', crease: 'none' }),
      L(ticks.minor, { tone: 'lo' }), L(ticks.major, { tone: 'mid' }),
      ...steps.map((h, i) => {
        const plan = { x: -38 + i * 10.6, y: -14, w: 10.6, d: 22, r: 1 };
        const last = i === steps.length - 1;
        return S(k.slabOf(plan, 0, h, P, 3, 0.5), { tone: 'hi', lit: last }) + L(k.planOutline(k.insetPlan(plan, 2), h, P, 3), { tone: 'faint' });
      }).join(''),
      S(k.cylinder(34, -9, 0.9, 28, 18, P, 12), { tone: 'mid', crease: 'none' }),
      S(k.slabOf({ x: 34.4, y: -9, w: 0.8, d: 9, r: 0.3 }, 38.5, 7, P, 2), { tone: 'hi', className: 'warn' }),
      S(k.extrude([[-12, 2], [-4, 2], [-8, 9]], 8, 1.2, P), { tone: 'hi', className: 'warn' }),
      L(k.segment([-8, 4.4, 9.2], [-8, 6.2, 9.2], P), { tone: 'hi' }),
      D([at([-8, 7.4, 9.2], P)], { size: 0.5, tone: 'hi' }),
    ].join('');
  }, { label: 'Seven rising steps of mining power over a day ruler, a flag at full power and a warning plate where a top-up resets the climb' });
}

/* ---------- Treasury reporter: bar chart plinth with receipt roll ---------- */
function report() {
  const base = { x: -34, y: -24, w: 68, d: 48, r: 6 };
  const bars = [10, 16, 13, 22, 30];
  return make('report', 240, 220, [...k.boxCorners(base, -9, 0), [0, 0, 36]], (P) => {
    const roll = G.frameAlong([-26, 14, 5], [1, 0, 0]);
    const strip = { x: -18, y: 9, w: 42, d: 10, r: 0.6 };
    return [
      plate(base, P),
      S(k.slabOf({ x: -28, y: -20, w: 56, d: 4, r: 1 }, 0, 6, P, 3), { tone: 'mid' }),
      L(k.sideTicks(-26, 26, 2.6, 5, -16, 6, [1, 2.2], P).major, { tone: 'lo' }),
      ...bars.map((h, i) => {
        const plan = { x: -26 + i * 11, y: -14, w: 8, d: 16, r: 1 };
        return S(k.slabOf(plan, 0, h, P, 3, 0.5), { tone: 'hi', lit: i === bars.length - 1 }) + L(k.sideSeam(plan, h - 3, P, 3), { tone: 'faint' });
      }).join(''),
      S(k.slabOf(strip, 0, 0.4, P, 2), { tone: 'lo', crease: 'none' }),
      ...[12, 14.5, 17].map((y, i) => L(k.lineOnTop([strip.x + 3, y], [strip.x + strip.w - 6 - i * 6, y], 0.4, P), { tone: 'faint', free: true })).join(''),
      S(G.disc(0, 8, 5, roll, P), { tone: 'hi' }),
      L(G.circleOf(roll, 8, 2, P), { tone: 'lo' }),
      S(G.disc(8, 9.4, 1.4, roll, P), { tone: 'mid' }),
    ].join('');
  }, { label: 'A plinth of five bar blocks, the newest tallest, with a printed receipt rolling out beside it' });
}

/* ---------- Whitepaper: bound book with ribbon ---------- */
function book() {
  const base = { x: -30, y: -24, w: 60, d: 48, r: 6 };
  return make('book', 220, 200, [...k.boxCorners(base, -9, 0), [0, 0, 24]], (P) => {
    const cover = { x: -22, y: -18, w: 44, d: 34, r: 2 };
    const pages = { x: -21, y: -17.4, w: 42.4, d: 32.6, r: 0.6 };
    const pageLines = [3.4, 5, 6.6, 8.2, 9.8, 11.4];
    return [
      plate(base, P),
      S(k.slabOf(cover, 0, 2, P, 3, 0.4), { tone: 'mid' }),
      S(k.slabOf(pages, 2, 12, P, 2), { tone: 'hi', inner: L(pageLines.map((z) => k.sideSeam(pages, z, P, 2)).join(''), { tone: 'faint' }) }),
      S(k.slabOf(cover, 14, 2, P, 3, 0.4), { tone: 'mid' }),
      S(k.cylinder(-22, -1, 1.6, 0, 16, P, 14), { tone: 'mid', crease: 'none' }),
      L(k.planOutline(k.insetPlan(cover, 4), 16, P, 3), { tone: 'lo' }),
      S(k.slabOf({ x: -6, y: -6, w: 12, d: 12, r: 1 }, 16, 0.5, P, 2), { tone: 'hi', lit: true }),
      L(k.planOutline({ x: -3, y: -3, w: 6, d: 6, r: 0.6 }, 16.5, P, 2), { tone: 'lit' }),
      ...[6, 9, 12].map((y, i) => L(k.lineOnTop([-14, y], [8 - i * 5, y], 16, P), { tone: 'faint', free: true })).join(''),
      S(k.slabOf({ x: 9, y: 15.4, w: 3, d: 1, r: 0.3 }, 6, 10.4, P, 2), { tone: 'hi', className: 'warn' }),
    ].join('');
  }, { label: 'The DeepFi whitepaper: a bound book with a chip emblem on the cover and a ribbon bookmark' });
}

/* ---------- SDK: terminal with keyboard ---------- */
function terminal() {
  const base = { x: -34, y: -26, w: 68, d: 58, r: 6 };
  return make('terminal', 240, 230, [...k.boxCorners(base, -9, 0), [0, -10, 40]], (P) => {
    const tcase = { x: -20, y: -20, w: 40, d: 26, r: 4 };
    const keys = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) keys.push({ x: -21 + c * 4.6, y: 13 + r * 4.6, w: 3.6, d: 3.6, r: 0.6 });
    return [
      plate(base, P),
      S(k.slabOf(tcase, 0, 34, P, 6, 1), { tone: 'hi', inner: L(k.sideSeam(tcase, 6, P, 6), { tone: 'faint' }) }),
      L([10, 13, 16, 19].map((z) => k.segment([20, -14, z], [20, 2, z], P)).join(''), { tone: 'lo' }),
      S(k.slabOf({ x: -16, y: 6, w: 32, d: 1.6, r: 1 }, 9, 22, P, 3), { tone: 'mid' }),
      S(k.slabOf({ x: -14, y: 7.6, w: 28, d: 0.5, r: 0.6 }, 11, 18, P, 2), { tone: 'hi', className: 'screen' }),
      k.faceTextSvg(k.sideMatrix([-11, 8.2], 24, P, 'left'), '>_', { size: 6, tone: 'hi' }).replace('iso-face-text', 'iso-face-text screen-text'),
      D([at([12, 7.6, 7.4], P)], { size: 0.8, tone: 'hi' }),
      S(k.slabOf({ x: -23, y: 11, w: 46, d: 16, r: 2 }, 0, 2, P, 3, 0.4), { tone: 'mid' }),
      ...byDepth(keys.map((p) => [p.x + p.w / 2, p.y + p.d / 2, 0]), P).map(([x, y]) => S(k.slabOf({ x: x - 1.8, y: y - 1.8, w: 3.6, d: 3.6, r: 0.6 }, 2, 1.2, P, 2), { tone: 'hi' })),
    ].join('');
  }, { label: 'A terminal showing a command prompt, with a keyboard: the DeepFi SDK' });
}

/* ---------- Burn: furnace taking a token ---------- */
function burn() {
  const base = { x: -30, y: -26, w: 60, d: 52, r: 6 };
  return make('burn', 220, 240, [...k.boxCorners(base, -9, 0), [-8, -8, 60], [10, 0, 52]], (P) => {
    const body = { x: -18, y: -16, w: 36, d: 30, r: 4 };
    const coin = G.frameAlong([9, -2, 44], [1, 0, 0]);
    return [
      plate(base, P),
      S(k.cylinder(-8, -8, 5, 30, 24, P, 32), { tone: 'mid', inner: L(k.sideArc(-8, -8, 5, 42, P, 16), { tone: 'faint' }) }),
      S(k.cylinder(-8, -8, 6.4, 54, 2, P, 32), { tone: 'mid' }),
      S(k.slabOf(body, 0, 30, P, 6, 1), { tone: 'hi', inner: L(k.sideSeam(body, 26, P, 6), { tone: 'faint' }) }),
      S(k.slabOf({ x: -12, y: 14, w: 22, d: 1.6, r: 1 }, 4, 18, P, 3), { tone: 'mid' }),
      S(k.slabOf({ x: -9, y: 15.6, w: 16, d: 0.4, r: 0.5 }, 7, 8, P, 2), { tone: 'hi', className: 'ember' }),
      L([17, 19, 21].map((z) => k.segment([-8, 15.6, z], [6, 15.6, z], P)).join(''), { tone: 'lo' }),
      D([[-11, 15.6, 5], [9, 15.6, 5], [-11, 15.6, 21], [9, 15.6, 21]].map((p) => at(p, P)), { size: 0.4 }),
      S(G.disc(0, 1.2, 5, G.frameAlong([18, 2, 18], [1, 0, 0]), P), { tone: 'hi' }),
      L(G.spokesOf(G.frameAlong([18, 2, 18], [1, 0, 0]), 1.2, 3.6, 4.4, 16, P) + k.segment([19.2, 2, 18], [19.2, 4.6, 20.4], P), { tone: 'mid' }),
      S(k.slabOf({ x: 2, y: -8, w: 14, d: 12, r: 1.5 }, 30, 4, P, 3, 0.4), { tone: 'mid' }),
      S(k.slabOf({ x: 7, y: -4, w: 4, d: 4, r: 0.6 }, 34, 0.3, P, 2), { tone: 'lo', className: 'visor' }),
      S(G.disc(-0.9, 0.9, 6, coin, P), { tone: 'hi', lit: true }),
      L(G.circleOf(coin, 0.9, 4.4, P), { tone: 'lit' }),
    ].join('');
  }, { label: 'A small furnace with glowing door and chimney; a lit $DeepFi token drops into its hopper to be burned' });
}

/* ---------- Tax split: segmented platter ---------- */
export const TAX_PARTS = [30, 25, 20, 15, 5];
function pie() {
  const total = TAX_PARTS.reduce((a, b) => a + b, 0);
  const heights = [14, 12, 10, 8, 6];
  return make('pie', 220, 200, [[-36, -36, -6], [36, 36, -6], [0, 0, 20]], (P) => {
    let a0 = -Math.PI / 2;
    const wedges = TAX_PARTS.map((p, i) => {
      const span = (p / total) * Math.PI * 2;
      const mid = a0 + span / 2;
      const off = [Math.cos(mid) * 1.6, Math.sin(mid) * 1.6];
      const ring = [[off[0], off[1]]];
      const n = Math.max(3, Math.round(span * 14));
      for (let j = 0; j <= n; j++) {
        const a = a0 + (j / n) * span;
        ring.push([off[0] + Math.cos(a) * 28, off[1] + Math.sin(a) * 28]);
      }
      a0 += span;
      return { i, ring, c: [off[0] + Math.cos(mid) * 14, off[1] + Math.sin(mid) * 14, 0] };
    });
    return [
      halo({ x: -34, y: -34, w: 68, d: 68, r: 34 }, -6, 6, P),
      S(k.cylinder(0, 0, 34, -6, 6, P, 96, 0.8), { tone: 'mid' }),
      L(k.radialTicks(0, 0, 32, 60, 5, 0, [1, 2], P).major, { tone: 'lo' }),
      ...wedges.sort((a, b) => k.depthOf(a.c, P) - k.depthOf(b.c, P)).map((w) => S(k.extrude(w.ring, 0, heights[w.i], P), { tone: 'hi', className: `wedge-${w.i + 1}` })),
      S(k.cylinder(0, 0, 2.4, 14, 3, P, 16), { tone: 'mid' }),
    ].join('');
  }, { label: 'The 3% trade tax as a platter cut into five wedges: treasury, mining pool, operator reserve, holder sharing and burn' });
}

/* ---------- GPU: graphics card on a display stand ---------- */
export const GPU = { fans: [-36, -2, 32], fanR: 14, top: 22 };
export function fanBlades(cx, cy, r, z, angle, P, count = 9) {
  const lines = [];
  for (let i = 0; i < count; i++) {
    const a = angle + (i / count) * Math.PI * 2;
    const pts = [];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      const rr = 4.6 + t * (r - 5.6);
      const aa = a + t * 0.9;
      pts.push([cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr]);
    }
    lines.push(k.onTop(pts, z, P));
  }
  return lines.join('');
}

export function gpuCard(P, o = [0, 0, 0], { blades = true, spin = 0 } = {}) {
  const [ox, oy, oz] = o;
  const pl = (p) => ({ ...p, x: p.x + ox, y: p.y + oy });
  const z = (v) => v + oz;
  const out = [];
  for (const x of [-42, 40]) out.push(S(k.slabOf(pl({ x: x - 5, y: -14, w: 10, d: 28, r: 2 }), z(0), 7, P, 3, 0.5), { tone: 'mid' }));
  const pcb = pl({ x: -60, y: -20, w: 114, d: 40, r: 2 });
  out.push(S(k.slabOf(pcb, z(7), 2, P, 3), { tone: 'lo' }));
  for (let i = 0; i < 10; i++) out.push(S(k.slabOf(pl({ x: -40 + i * 4, y: 19.6, w: 2.6, d: 0.6, r: 0.2 }), z(4.6), 2.4, P, 2), { tone: 'hi', className: 'gold' }));
  const shroud = pl({ x: -58, y: -19, w: 108, d: 38, r: 6 });
  out.push(S(k.slabOf(shroud, z(9), 13, P, 8, 1), { tone: 'hi', inner: L(k.sideSeam(shroud, z(13), P, 8), { tone: 'faint' }) }));
  out.push(L(k.planOutline(k.insetPlan(shroud, 2.4), z(22), P), { tone: 'faint' }));
  out.push(L([0, 1, 2, 3, 4, 5].map((i) => k.segment([ox + 50, oy - 14 + i * 5.6, z(11)], [ox + 50, oy - 14 + i * 5.6, z(20)], P)).join(''), { tone: 'lo' }));
  for (const fx of GPU.fans) {
    const cx = fx + ox;
    out.push(L(k.ring(cx, oy, GPU.fanR + 1.6, z(22), P, 64), { tone: 'lo' }));
    out.push(L(k.ring(cx, oy, GPU.fanR, z(22), P, 64), { tone: 'mid' }));
    out.push(`<path class="iso-line" data-tone="mid" data-fan="${fx}" d="${blades ? fanBlades(cx, oy, GPU.fanR, z(22), spin, P) : ''}"/>`);
    out.push(S(k.cylinder(cx, oy, 4, z(22), 1.2, P, 28), { tone: 'hi', lit: true }));
    out.push(L(k.ring(cx, oy, 1.6, z(23.2), P, 16), { tone: 'lit' }));
  }
  out.push(D(k.corners(shroud, 3).map(([x, y]) => at([x, y, z(22)], P)), { size: 0.45 }));
  out.push(S(k.slabOf(pl({ x: 30, y: -17, w: 12, d: 5, r: 1 }), z(22), 3, P, 2), { tone: 'mid' }));
  out.push(L([0, 1, 2].map((i) => k.ring(ox + 33 + i * 3, oy - 14.5, 0.8, z(25), P, 10)).join(''), { tone: 'lo' }));
  const bracket = pl({ x: 54, y: -20, w: 2, d: 40, r: 0.4 });
  out.push(S(k.slabOf(bracket, z(4), 22, P, 2), { tone: 'mid' }));
  out.push(L(onFaceX(ox + 56, oy - 16, oy - 6, z(14), z(19), P) + onFaceX(ox + 56, oy - 3, oy + 7, z(14), z(19), P) + onFaceX(ox + 56, oy + 10, oy + 16, z(8), z(12), P), { tone: 'lo' }));
  out.push(D([at([ox + 56, oy - 18, z(24)], P), at([ox + 56, oy + 18, z(24)], P)], { size: 0.45 }));
  return out.join('');
}

function gpu() {
  return make('gpu', 300, 200, [[-62, -22, 0], [58, 22, 0], [-62, 22, 26], [58, -22, 26]], (P) => [
    halo({ x: -56, y: -18, w: 108, d: 36, r: 6 }, 0, 4, P),
    gpuCard(P),
  ].join(''), { label: 'A graphics card with three fans on a display stand: the GPUs the treasury buys' });
}

const BUILDERS = { agent, hourglass, coins, lock, vault, ramp, report, book, terminal, burn, pie, gpu };
const cache = {};
export const MODEL_NAMES = Object.keys(BUILDERS);
export function figure(name) {
  return (cache[name] ??= BUILDERS[name]());
}
