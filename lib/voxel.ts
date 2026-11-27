// Isometric voxel renderer for the pixel art. Everything is drawn on a low-res
// canvas and scaled up with `image-rendering: pixelated`, so sprites are built
// pixel by pixel to keep edges crisp.

export type Voxel = [x: number, y: number, z: number, color: string];

const sprites = new Map<string, HTMLCanvasElement>();

const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

function rgb(hex: string): number[] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const shade = (c: number[], f: number) => c.map((v) => clamp(v * f));

// Cube sprite, 2s wide by 2s tall: lit top, mid left face, dark right face.
export function cubeSprite(color: string, s: number): HTMLCanvasElement {
  const key = `${color}/${s}`;
  const hit = sprites.get(key);
  if (hit) return hit;

  const size = 2 * s;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const base = rgb(color);
  const top = shade(base, 1.1);
  const rim = shade(base, 1.2);
  const left = shade(base, 0.84);
  const right = shade(base, 0.66);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const cx = px + 0.5;
      const cy = py + 0.5;
      const dTop = Math.abs(cx - s) / s + Math.abs(cy - s / 2) / (s / 2);
      let col: number[] | null = null;
      // Rim light only on the two back edges of the top face.
      if (dTop <= 1) col = dTop > 1 - 1.2 / s && cy < s / 2 ? rim : top;
      else if (cx < s) {
        if (cy >= s / 2 + cx / 2 && cy <= 1.5 * s + cx / 2) col = left;
      } else if (cy >= s - (cx - s) / 2 && cy <= 2 * s - (cx - s) / 2) col = right;
      if (!col) continue;
      // Fixed per-pixel grain gives the 32-bit texture without randomness between frames.
      const grain = (((px * 73856093) ^ (py * 19349663)) & 7) - 3;
      const i = (py * size + px) * 4;
      img.data[i] = clamp(col[0] + grain);
      img.data[i + 1] = clamp(col[1] + grain);
      img.data[i + 2] = clamp(col[2] + grain);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  sprites.set(key, canvas);
  return canvas;
}

// Screen position of a voxel's sprite (top-left corner) for origin (ox, oy).
export function project(x: number, y: number, z: number, s: number, ox: number, oy: number) {
  return {
    left: Math.round(ox + (x - y) * s - s),
    top: Math.round(oy + ((x + y) * s) / 2 - z * s),
  };
}

// Painter's order: cubes further back (lower x + y + z) first.
export function drawVoxels(ctx: CanvasRenderingContext2D, voxels: Voxel[], s: number, ox: number, oy: number) {
  const sorted = [...voxels].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]) || a[2] - b[2]);
  for (const [x, y, z, color] of sorted) {
    const p = project(x, y, z, s, ox, oy);
    ctx.drawImage(cubeSprite(color, s), p.left, p.top);
  }
}

// Pixel bounds of a model, used to size small icon canvases.
export function bounds(voxels: Voxel[], s: number) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y, z] of voxels) {
    const p = project(x, y, z, s, 0, 0);
    minX = Math.min(minX, p.left);
    minY = Math.min(minY, p.top);
    maxX = Math.max(maxX, p.left + 2 * s);
    maxY = Math.max(maxY, p.top + 2 * s);
  }
  return { minX, minY, width: maxX - minX, height: maxY - minY };
}

export const C = {
  grass: '#9ED9AE',
  grassAlt: '#B3E3BD',
  soil: '#7E9F82',
  stone: '#5F7F69',
  rock: '#56735F',
  rockDark: '#465F50',
  shaft: '#1D3A2C',
  frame: '#3A5E4A',
  beam: '#456F58',
  lamp: '#F2CF7E',
  gold: '#E3B95F',
  flame: '#F29E6B',
  ore: '#5FE3A1',
  oreLight: '#C6F6DA',
  rack: '#22362C',
  led: '#7CF0B0',
  trace: '#5E9C77',
  water: '#9FE3D0',
  waterLight: '#D2F5EC',
  shell: '#E9F7EE',
  shellDark: '#CFE6D8',
  visor: '#1E3B2F',
  silver: '#B5C2BA',
  blade: '#F4F8F5',
  fanGap: '#2A3B33',
  ink: '#0F2A1F',
  stripe: '#2C5440',
};

const box = (w: number, d: number, h: number, color: string, ox = 0, oy = 0, oz = 0): Voxel[] => {
  const out: Voxel[] = [];
  for (let x = 0; x < w; x++) for (let y = 0; y < d; y++) for (let z = 0; z < h; z++) out.push([ox + x, oy + y, oz + z, color]);
  return out;
};

// Later voxels win, so models can paint details over a base shape.
const merge = (...parts: Voxel[][]): Voxel[] => {
  const cells = new Map<string, Voxel>();
  for (const v of parts.flat()) cells.set(`${v[0]},${v[1]},${v[2]}`, v);
  return [...cells.values()];
};

// Graphics card on its edge: fans on the +y face (the lit side facing the
// viewer), heatsink fins on top, a power cable arch and the I/O bracket.
// `spin` rotates the fan blades so the hero can wind them down to a stop.
export function gpuModel(L: number, H: number, spin = 0): Voxel[] {
  const R = Math.min(L / 6, H / 2) - 0.3;
  const fans = [1, 3, 5].map((k) => (L * k) / 6);
  const body: Voxel[] = [];
  for (let x = 0; x < L; x++) {
    for (let y = 0; y < 3; y++) {
      for (let z = 0; z < H; z++) {
        let color = C.rack;
        if (y === 2) {
          color = z === 0 || z === H - 1 ? C.ore : C.shell;
          for (const cx of fans) {
            const dx = x + 0.5 - cx;
            const dz = z + 0.5 - H / 2;
            const r = Math.hypot(dx, dz);
            if (r <= R + 0.7) color = fanColor(r, Math.atan2(dz, dx) + spin, R);
          }
        }
        if (z === H - 1 && y < 2) color = x % 2 ? C.silver : C.shell;
        body.push([x, y, z, color]);
      }
    }
  }
  const end = Math.min(6, L - 3);
  const cable: Voxel[] = [];
  for (let x = 2; x <= end; x++) cable.push([x, 1, H + 2, x % 2 ? C.ore : C.stripe]);
  for (const x of [2, end]) cable.push([x, 1, H, C.stripe], [x, 1, H + 1, C.ore]);
  const bracket: Voxel[] = [];
  for (let y = -1; y <= 3; y++) for (let z = -1; z <= H; z++) bracket.push([L, y, z, y === 1 && z % 2 === 0 && z > 0 && z < H - 1 ? C.rack : C.silver]);
  return [...body, ...cable, ...bracket];
}

// Dark ring outlines each fan so it still reads as round at this size.
function fanColor(r: number, angle: number, R: number) {
  if (r > R) return C.fanGap;
  if (r < 1) return C.led;
  const blade = ((((angle + r * 0.6) / ((Math.PI * 2) / 4)) % 1) + 1) % 1;
  return blade < 0.62 ? C.blade : C.silver;
}

// The Foreman: a hovering robot with a visor face on its lit (+y) side.
function agent(): Voxel[] {
  const face = ['SSSSS', 'VEVEV', 'VVMVV', 'VVVVV', 'SSSSS']; // rows from z=9 down to z=5
  const paint: Record<string, string> = { S: C.shell, V: C.visor, E: C.led, M: C.trace };
  const front: Voxel[] = [];
  face.forEach((row, i) => [...row].forEach((k, x) => front.push([x, 3, 9 - i, paint[k]])));
  return merge(
    [[2, 1, 0, C.frame], [2, 2, 0, C.frame]],
    box(3, 3, 3, C.shellDark, 1, 0, 1),
    [[2, 2, 2, C.led], [0, 1, 2, C.frame], [4, 1, 2, C.frame], [0, 1, 1, C.shell], [4, 1, 1, C.shell]],
    [[2, 1, 4, C.frame]],
    box(5, 4, 5, C.shell, 0, 0, 5),
    front,
    [[5, 1, 7, C.frame], [5, 2, 7, C.frame], [5, 1, 6, C.frame], [5, 2, 6, C.led]],
    [[2, 1, 10, C.frame], [2, 1, 11, C.frame], [2, 1, 12, C.led]],
  );
}

// Gold caps, a sand pile below the neck and what is left of it above.
function hourglass(): Voxel[] {
  const pillars = [0, 1, 2, 3, 4, 5].flatMap((z): Voxel[] => [[0, 2, z, C.frame], [2, 0, z, C.frame]]);
  return merge(
    box(3, 3, 1, C.gold),
    box(3, 3, 1, C.ore, 0, 0, 1),
    [[1, 1, 2, C.ore], [1, 1, 3, C.oreLight], [1, 1, 4, C.ore]],
    box(3, 3, 1, C.oreLight, 0, 0, 5),
    box(3, 3, 1, C.gold, 0, 0, 6),
    pillars,
  );
}

function coins(): Voxel[] {
  const column = (x: number, y: number, n: number) => Array.from({ length: n }, (_, z): Voxel[] => box(2, 2, 1, z % 2 ? C.gold : C.lamp, x, y, z)).flat();
  return merge(column(0, 0, 4), column(2, 0, 2), column(0, 2, 3), column(2, 2, 1));
}

function lock(): Voxel[] {
  return merge(
    box(3, 2, 3, C.lamp),
    [[1, 1, 1, C.ink], [1, 1, 0, C.ink]],
    [3, 4].flatMap((z): Voxel[] => [[0, 0, z, C.silver], [2, 0, z, C.silver]]),
    box(3, 1, 1, C.silver, 0, 0, 5),
  );
}

function vault(): Voxel[] {
  return merge(box(3, 3, 3, C.rack), [[1, 2, 1, C.lamp], [2, 2, 1, C.silver], [1, 1, 3, C.frame]]);
}

function ramp(): Voxel[] {
  return merge(
    ...[1, 2, 3, 4].map((h, x) => box(1, 2, h, x === 3 ? C.ore : C.grass, x)),
    [[3, 0, 4, C.frame], [3, 0, 5, C.frame], [3, 0, 6, C.frame], [3, 1, 6, C.flame], [3, 2, 6, C.flame], [3, 1, 5, C.flame]],
  );
}

function report(): Voxel[] {
  const bars: Voxel[] = [[0, 0, 1, C.ore], [1, 0, 1, C.ore], [1, 0, 2, C.ore], [2, 0, 1, C.ore], [2, 0, 2, C.ore], [2, 0, 3, C.ore]];
  return merge([[0, 0, 0, C.frame], [3, 0, 0, C.frame]], box(4, 1, 5, C.shell, 0, 0, 1), bars, box(4, 1, 1, C.ink, 0, 0, 5));
}

function book(): Voxel[] {
  return merge(box(4, 3, 2, C.blade), box(4, 3, 1, C.trace, 0, 0, 2), box(1, 3, 3, C.stripe), [[2, 1, 2, C.oreLight], [3, 1, 2, C.oreLight]]);
}

function terminal(): Voxel[] {
  const screen = ['FFFFF', 'GDDDD', 'DGDDD', 'GDGGD', 'FFFFF']; // rows from z=5 down to z=1
  const paint: Record<string, string> = { F: C.frame, D: C.visor, G: C.led };
  const front: Voxel[] = [];
  screen.forEach((row, i) => [...row].forEach((k, x) => front.push([x, 2, 5 - i, paint[k]])));
  return merge(box(5, 2, 5, C.frame, 0, 0, 1), front, [[2, 1, 0, C.frame]], box(3, 2, 1, C.stripe, 1, 1, -1));
}

function burn(): Voxel[] {
  return merge(box(2, 2, 2, C.ore), box(2, 2, 1, C.flame, 0, 0, 2), [[0, 0, 3, C.flame], [1, 0, 3, C.lamp], [0, 1, 3, C.lamp], [0, 0, 4, C.lamp], [0, 0, 5, C.blade]]);
}

// Tax split as a voxel pie; the biggest slices stand taller.
function pie(): Voxel[] {
  const slices: [number, string, number][] = [[30, C.stripe, 4], [25, '#4A8A64', 3], [20, '#6FC48C', 2], [15, '#9ED9AE', 2], [5, C.lamp, 1]];
  const total = slices.reduce((n, [p]) => n + p, 0);
  const out: Voxel[] = [];
  for (let x = 0; x < 8; x++) {
    for (let y = 0; y < 8; y++) {
      const dx = x + 0.5 - 4;
      const dy = y + 0.5 - 4;
      if (Math.hypot(dx, dy) > 3.9) continue;
      let at = ((Math.atan2(dy, dx) / (Math.PI * 2)) % 1 + 1) % 1;
      const [, color, h] = slices.find(([p]) => (at -= p / total) < 0) ?? slices[slices.length - 1];
      for (let z = 0; z < h; z++) out.push([x, y, z, color]);
    }
  }
  return out;
}

export const MODELS = {
  agent: agent(),
  gpu: gpuModel(12, 5, 0.4),
  hourglass: hourglass(),
  coins: coins(),
  lock: lock(),
  vault: vault(),
  ramp: ramp(),
  report: report(),
  book: book(),
  terminal: terminal(),
  burn: burn(),
  pie: pie(),
};
