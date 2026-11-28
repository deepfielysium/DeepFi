'use client';

import { useEffect, useRef } from 'react';
import * as k from '@/lib/iso/iso-kit.mjs';
import * as G from '@/lib/iso/lathe.mjs';
import { GPU, agentBody, fanBlades, gpuCard } from '@/lib/iso/figures.mjs';

// The GPU island: a floating rock with a GPU statue on a plinth, a mine shaft with a
// headframe, and the Foreman hovering over the shaft pulling ore up a beam.
const W = 900;
const H = 640;
const END = 5200; // ms of motion before the scene settles to its still frame

type Pt = [number, number, number];
const S = (p: unknown, s?: object) => k.solidSvg(p as never, s as never);
const L = (d: string, s?: object) => k.lineSvg(d, s as never);
const D = (pts: unknown[], s?: object) => k.dotsSvg(pts as never, s as never);

// Island outline: a rounded blob with a fixed wobble so every build is identical.
const ISLAND = Array.from({ length: 28 }, (_, i) => {
  const a = (i / 28) * Math.PI * 2;
  const wob = 1 + 0.05 * Math.sin(a * 3 + 0.6) + 0.035 * Math.cos(a * 5 + 1.3);
  return [Math.cos(a) * 128 * wob + 6, Math.sin(a) * 96 * wob] as [number, number];
});
const shrink = (ring: [number, number][], f: number, dx = 0, dy = 0) => ring.map(([x, y]) => [x * f + dx, y * f + dy] as [number, number]);

const SHAFT = { x: -78, y: 22, w: 26, d: 26 };
const SHAFT_C: [number, number] = [SHAFT.x + 13, SHAFT.y + 13];
const HOVER: Pt = [SHAFT_C[0], SHAFT_C[1], 64];
const CARD_O: Pt = [26, -34, 14];
const ROBOT_FROM: Pt = [150, -90, 120];

const P = k.fitProjection(
  [[-130, -100, -90], [140, 100, -90], [-130, 100, 0], [140, -100, 0], [HOVER[0], HOVER[1], HOVER[2] + 80], [CARD_O[0] + 60, CARD_O[1], 40]],
  W,
  H,
  { pad: 16, azimuth: 45 },
);
const at = (p: Pt) => k.iso(p, P);

function island() {
  const out: string[] = [];
  // Rock underside: ledges that narrow toward a tip, each with its own jagged outline.
  const ledge = (f: number, seed: number, dx: number, dy: number) =>
    ISLAND.map(([x, y], i) => {
      const j = 1 + 0.09 * Math.sin(i * 2.3 + seed) + 0.06 * Math.cos(i * 3.7 + seed * 2);
      return [x * f * j + dx, y * f * j + dy] as [number, number];
    });
  const layers = [
    { f: 0.16, z: -84, h: 8, dx: 18, dy: 4, s: 5 },
    { f: 0.3, z: -76, h: 9, dx: 14, dy: 2, s: 4 },
    { f: 0.46, z: -66, h: 10, dx: 8, dy: -2, s: 3 },
    { f: 0.62, z: -55, h: 11, dx: 2, dy: 2, s: 2 },
    { f: 0.78, z: -43, h: 12, dx: -2, dy: 2, s: 1 },
    { f: 0.9, z: -31, h: 12, dx: 0, dy: 0, s: 0 },
  ];
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: -110, y: -80, w: 230, d: 170, r: 80 }, -96, 4, P)}" style="opacity:.16"/>`);
  for (const l of layers) {
    const ring = ledge(l.f, l.s, l.dx, l.dy);
    out.push(S(k.extrude(ring, l.z, l.h, P), { tone: 'mid', className: 'rock', inner: L(k.ringSeam(ring, l.z + l.h * 0.45, P), { tone: 'faint' }) }));
  }
  out.push(S(k.extrude(ISLAND, -20, 16, P), { tone: 'mid', className: 'soil', inner: L(k.ringSeam(ISLAND, -12, P), { tone: 'faint' }) }));
  out.push(S(k.extrude(ISLAND, -4, 4, P), { tone: 'mid', className: 'grass' }));
  out.push(L(k.onTop(shrink(ISLAND, 0.93), 0, P, true), { tone: 'faint' }));
  return out.join('');
}

function waterfall() {
  // A stream from a spring near the plinth runs to the front edge and falls.
  const edge = ISLAND[7];
  const stream: [number, number][] = [[edge[0] - 2, edge[1] - 46], [edge[0] + 4, edge[1] - 30], [edge[0] - 4, edge[1] - 14], [edge[0], edge[1] + 2]];
  const ribbon = [...stream.map(([x, y]) => [x - 3, y] as [number, number]), ...[...stream].reverse().map(([x, y]) => [x + 3, y] as [number, number])];
  return [
    S(k.extrude(ribbon, 0, 0.4, P, { convex: false }), { tone: 'lo', crease: 'none', className: 'water' }),
    S(k.cylinder(stream[0][0], stream[0][1], 6, 0, 0.6, P, 24), { tone: 'lo', crease: 'none', className: 'water' }),
    S(k.slabOf({ x: edge[0] - 3, y: edge[1] + 1, w: 6, d: 0.6, r: 0.2 }, -58, 58, P, 2), { tone: 'lo', crease: 'none', className: 'water' }),
    L([0, 1, 2].map((i) => k.segment([edge[0] - 1.5 + i * 1.5, edge[1] + 1.7, -2], [edge[0] - 1.5 + i * 1.5, edge[1] + 1.7, -56 + i * 6], P)).join(''), { tone: 'faint', className: 'fall' }),
  ].join('');
}

function tree(x: number, y: number, h: number) {
  const F = G.frameOf([x, y, 3 + h * 0.3], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  return [
    S(k.cylinder(x, y, 1.8, 0, 3 + h * 0.3, P, 12), { tone: 'mid', crease: 'none' }),
    S(G.solidOf([[0, h * 0.42], [h * 0.45, h * 0.3, 1], [h, 0.4]], F, P), { tone: 'hi', className: 'leaf' }),
  ].join('');
}

function crystal(x: number, y: number, h: number) {
  const F = G.frameOf([x, y, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  return S(G.solidOf([[0, 3.4], [h * 0.75, 3.4], [h, 0.2]], F, P, { steps: 6 }), { tone: 'hi', lit: true });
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

function traces() {
  // Copper traces from the chip by the shaft to the plinth, each ending on a pad.
  const chip = { x: -44, y: 46, w: 16, d: 16, r: 1.5 };
  const routes: [number, number][][] = [
    [[-28, 50], [-10, 50], [0, 40], [0, 6]],
    [[-28, 54], [-4, 54], [8, 42], [8, 6]],
    [[-28, 58], [2, 58], [16, 44], [16, 6]],
  ];
  const pins: [number, number][] = [];
  for (let i = 0; i < 4; i++) pins.push([chip.x + 3 + i * 3.4, chip.y + chip.d + 1.2], [chip.x - 1.2, chip.y + 3 + i * 3.4]);
  return [
    ...routes.map((r) => L(k.onTop(r, 0.1, P), { tone: 'mid' })),
    D(routes.flatMap((r) => [at([r[0][0], r[0][1], 0.1]), at([r[r.length - 1][0], r[r.length - 1][1], 0.1])]), { size: 1, tone: 'hi' }),
    D(pins.map(([x, y]) => at([x, y, 0.2])), { size: 0.6, tone: 'mid' }),
    S(k.slabOf(chip, 0, 2.4, P, 3, 0.5), { tone: 'hi', className: 'visor' }),
    S(k.slabOf(k.insetPlan(chip, 4.5), 2.4, 0.6, P, 2), { tone: 'hi', lit: true }),
  ].join('');
}

function shaft() {
  const { x, y, w, d } = SHAFT;
  const out: string[] = [];
  out.push(S(k.slabOf({ x, y, w, d, r: 1 }, -0.4, 0.6, P, 2), { tone: 'hi', crease: 'none', className: 'visor' }));
  for (const plan of [{ x: x - 3, y: y - 3, w: w + 6, d: 3, r: 0.5 }, { x: x - 3, y, w: 3, d, r: 0.5 }, { x: x + w, y, w: 3, d, r: 0.5 }, { x: x - 3, y: y + d, w: w + 6, d: 3, r: 0.5 }]) {
    out.push(S(k.slabOf(plan, 0, 2.4, P, 2, 0.3), { tone: 'mid' }));
  }
  // Headframe: two A-legs, a crossbeam and the sheave wheel.
  const legs: Pt[][] = [
    [[x - 2, y + 2, 2.4], [SHAFT_C[0] - 2, y - 1, 34]],
    [[x - 2, y + d - 2, 2.4], [SHAFT_C[0] - 2, y + d + 1, 34]],
  ];
  out.push(L(legs.map(([a, b]) => k.segment(a, b, P)).join(''), { tone: 'hi' }));
  out.push(S(k.slabOf({ x: SHAFT_C[0] - 4, y: y - 3, w: 4, d: d + 6, r: 0.6 }, 32, 3, P, 2, 0.4), { tone: 'mid' }));
  const wheel = G.frameAlong([SHAFT_C[0] - 2, SHAFT_C[1], 40], [0, 1, 0]);
  out.push(S(G.disc(-1.2, 1.2, 6, wheel, P), { tone: 'hi' }));
  out.push(k.lineSvg(G.spokesOf(wheel, 1.2, 1.4, 5.2, 6, P) + G.circleOf(wheel, 1.2, 1.4, P), { tone: 'mid' }));
  out.push(L(k.segment([SHAFT_C[0] + 4, SHAFT_C[1], 40], [SHAFT_C[0] + 4, SHAFT_C[1], 1], P), { tone: 'lo' }));
  // Ore cart on its rails beside the shaft.
  out.push(L(k.onTop([[x + w + 6, y - 2], [x + w + 6, y + d + 14]], 0.1, P) + k.onTop([[x + w + 12, y - 2], [x + w + 12, y + d + 14]], 0.1, P), { tone: 'mid' }));
  const cart = { x: x + w + 4, y: y + d - 2, w: 10, d: 14, r: 1.2 };
  out.push(S(k.slabOf(cart, 1.6, 7, P, 3, 0.4), { tone: 'mid' }));
  for (const [ox, oy, oz] of [[1.5, 2, 8.6], [5, 6, 8.6], [2, 9, 8.6], [5.5, 2, 10]] as Pt[]) {
    out.push(S(k.slabOf({ x: cart.x + ox, y: cart.y + oy, w: 3.2, d: 3.2, r: 0.4 }, oz, 3.2, P, 2), { tone: 'hi', lit: true }));
  }
  return out.join('');
}

function beam() {
  const lines: string[] = [];
  for (const [dx, dy] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) lines.push(k.segment([SHAFT_C[0] + dx * 0.4, SHAFT_C[1] + dy * 0.4, HOVER[2] - 14], [SHAFT_C[0] + dx, SHAFT_C[1] + dy, 1], P));
  return `<g data-part="beam" opacity="0">${k.lineSvg(lines.join(''), { tone: 'lit', flow: true })}</g>`;
}

function ores() {
  return [0, 1, 2]
    .map((i) => `<g data-part="ore" data-i="${i}" opacity="0">${S(k.slabOf({ x: SHAFT_C[0] - 2, y: SHAFT_C[1] - 2, w: 4, d: 4, r: 0.5 }, 0, 4, P, 2), { tone: 'hi', lit: true })}</g>`)
    .join('');
}

const robotShift = (t: number): Pt => [ROBOT_FROM[0] * t, ROBOT_FROM[1] * t, ROBOT_FROM[2] * t];

const SCENE = k.figureSvg({
  width: W,
  height: H,
  className: 'hero-svg',
  label: 'A floating island with a GPU statue on a plinth, a mine shaft with a headframe and an ore cart, trees, crystals and a waterfall. The Foreman robot hovers over the shaft and lifts ore up a beam.',
  body: [
    island(),
    tree(-96, -40, 30),
    tree(-70, -66, 24),
    crystal(-30, -70, 18),
    crystal(-22, -76, 12),
    plinth(),
    gpuCard(P, CARD_O, { spin: 0 }),
    tree(118, -14, 26),
    waterfall(),
    traces(),
    shaft(),
    crystal(70, 44, 16),
    crystal(78, 38, 10),
    tree(96, 52, 20),
    beam(),
    ores(),
    `<g data-part="robot" transform="${k.translateAlong(P, [0, 0, 0])}">${agentBody(P, [HOVER[0], HOVER[1], HOVER[2] - 20])}</g>`,
  ],
});

const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

export default function HeroScene() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const robot = root.querySelector<SVGGElement>('[data-part="robot"]');
    const beamEl = root.querySelector<SVGGElement>('[data-part="beam"]');
    const oreEls = [...root.querySelectorAll<SVGGElement>('[data-part="ore"]')];
    const fans = [...root.querySelectorAll<SVGPathElement>('[data-fan]')];
    const still = () => {
      robot?.setAttribute('transform', k.translateAlong(P, [0, 0, 0]));
      beamEl?.setAttribute('opacity', '0.9');
      beamEl?.querySelectorAll('[data-flow]').forEach((n) => n.removeAttribute('data-flow'));
      oreEls.forEach((o) => o.setAttribute('opacity', '0'));
      fans.forEach((f) => f.setAttribute('d', fanBlades(CARD_O[0] + Number(f.dataset.fan), CARD_O[1], GPU.fanR, CARD_O[2] + GPU.top, 0, P)));
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return still();

    let frame = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = now - t0;
      if (t >= END) return still();
      // Robot flies in over 2.6 s, then bobs gently and settles.
      const fly = 1 - ease(t / 2600);
      const bob = t > 2600 ? Math.sin((t - 2600) / 380) * 2.2 * (1 - ease((t - 2600) / (END - 2600))) : 0;
      const [x, y, z] = robotShift(fly);
      robot?.setAttribute('transform', k.translateAlong(P, [x, y, z + bob]));
      // Beam fades in once the robot is over the shaft; ore rides up it.
      const beamOn = ease((t - 2200) / 600);
      beamEl?.setAttribute("opacity", String(beamOn * 0.9));
      oreEls.forEach((o, i) => {
        const phase = ((t - 2400 - i * 600) / 1500) % 1;
        const live = t > 2400 + i * 600 && t < END - 400;
        const lift = phase * (HOVER[2] - 26);
        o.setAttribute('transform', k.translateAlong(P, [0, 0, lift]));
        o.setAttribute('opacity', live ? String(Math.sin(phase * Math.PI)) : '0');
      });
      // Fans spin up, then coast to a stop at END.
      const spin = (0.012 * END) / 3 * (1 - Math.pow(1 - t / END, 3));
      fans.forEach((f) => f.setAttribute('d', fanBlades(CARD_O[0] + Number(f.dataset.fan), CARD_O[1], GPU.fanR, CARD_O[2] + GPU.top, spin, P)));
      frame = requestAnimationFrame(tick);
    };
    robot?.setAttribute('transform', k.translateAlong(P, robotShift(1)));
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <div ref={ref} className="hero-art iso" data-theme="light" dangerouslySetInnerHTML={{ __html: SCENE }} />;
}
