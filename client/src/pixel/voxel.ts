import { hexToRgb, mix, shade } from './palette';

/**
 * Voxel models for sprite stacking. A model is a w x d x h grid of colours; it is baked into
 * h horizontal slices (one small canvas per z-layer). The renderer draws the slices bottom to top,
 * each shifted up by one pixel, which reads as 3D while every pixel stays a crisp 2D pixel.
 *
 * Shading is baked: a voxel with another voxel on top of it is part of a wall, so it is darkened;
 * an exposed top that faces "north" (the back) gets a highlight. That gives sides and tops
 * different values without any lighting maths at draw time.
 */
export type ColorFn = (x: number, y: number, z: number) => string | null;
export type Fill = string | ColorFn;

export class VoxelModel {
  readonly vox: (string | null)[];
  private baked: HTMLCanvasElement[] | null = null;

  constructor(
    readonly w: number,
    readonly d: number,
    readonly h: number,
  ) {
    this.vox = new Array<string | null>(w * d * h).fill(null);
  }

  private idx(x: number, y: number, z: number) {
    return (z * this.d + y) * this.w + x;
  }

  inside(x: number, y: number, z: number) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.d && z < this.h;
  }

  set(x: number, y: number, z: number, c: string | null) {
    x = Math.floor(x);
    y = Math.floor(y);
    z = Math.floor(z);
    if (!this.inside(x, y, z)) return;
    this.vox[this.idx(x, y, z)] = c;
    this.baked = null;
  }

  get(x: number, y: number, z: number): string | null {
    if (!this.inside(x, y, z)) return null;
    return this.vox[this.idx(x, y, z)] ?? null;
  }

  /** The baked slices, bottom (z = 0) first. */
  layers(): HTMLCanvasElement[] {
    if (this.baked) return this.baked;
    const out: HTMLCanvasElement[] = [];
    for (let z = 0; z < this.h; z++) {
      const c = document.createElement('canvas');
      c.width = this.w;
      c.height = this.d;
      const ctx = c.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(this.w, this.d);
        for (let y = 0; y < this.d; y++) {
          for (let x = 0; x < this.w; x++) {
            const col = this.get(x, y, z);
            if (!col) continue;
            const covered = this.get(x, y, z + 1) !== null;
            let f = 1;
            if (covered) {
              // Walls: darker, and darker still towards the ground for a little ambient occlusion.
              f = 0.7 + 0.12 * (z / Math.max(1, this.h - 1));
              // Side edges that face left/right catch a touch less light than the front.
              if (this.get(x - 1, y, z) === null) f *= 0.92;
            } else {
              if (this.get(x, y - 1, z) === null) f = 1.06; // back edge highlight
              else if (this.get(x, y + 1, z) === null) f = 0.97;
            }
            const [r, g, b] = hexToRgb(f === 1 ? col : shade(col, f));
            const i = (y * this.w + x) * 4;
            img.data[i] = r;
            img.data[i + 1] = g;
            img.data[i + 2] = b;
            img.data[i + 3] = 255;
          }
        }
        ctx.putImageData(img, 0, 0);
      }
      out.push(c);
    }
    this.baked = out;
    return out;
  }
}

// ------------------------------------------------------------------ deterministic noise

/** Hash-based noise in [0, 1). Same inputs always give the same value, so models are stable. */
export function noise(x: number, y: number, z = 0, seed = 1): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144269) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Pick from a list of colours with stable noise: dithered, hand-painted-looking surfaces. */
export function speckle(colors: readonly string[], seed = 1): ColorFn {
  const base = colors[0] ?? null;
  if (!base) return () => null;
  // Softened palette: variants are pulled halfway towards the base colour, so surfaces read as one
  // material with gentle variation instead of salt-and-pepper noise.
  const soft = colors.map((c) => mix(base, c, 0.45));
  return (x, y, z) => {
    // Clumps of ~3 voxels share a colour, and most clumps are the base colour.
    const n = noise(Math.floor(x / 3), Math.floor(y / 3), Math.floor(z / 3), seed);
    if (n < 0.55) return base;
    return soft[Math.floor(((n - 0.55) / 0.45) * soft.length)] ?? base;
  };
}

function resolve(fill: Fill, x: number, y: number, z: number) {
  return typeof fill === 'string' ? fill : fill(x, y, z);
}

// ------------------------------------------------------------------ shape helpers (half-open ranges)

/** Solid box over [x0, x1) x [y0, y1) x [z0, z1). */
export function box(m: VoxelModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, fill: Fill) {
  for (let z = z0; z < z1; z++) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m.set(x, y, z, resolve(fill, x, y, z));
}

/** Hollow box: walls only (good for houses you can see the top of). */
export function shell(m: VoxelModel, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, fill: Fill) {
  for (let z = z0; z < z1; z++)
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        if (x === x0 || x === x1 - 1 || y === y0 || y === y1 - 1) m.set(x, y, z, resolve(fill, x, y, z));
      }
}

/** Vertical cylinder centred on (cx, cy), radius r, over [z0, z1). */
export function cylinder(m: VoxelModel, cx: number, cy: number, r: number, z0: number, z1: number, fill: Fill) {
  for (let z = z0; z < z1; z++)
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) m.set(x, y, z, resolve(fill, x, y, z));
      }
}

/** Cone / tapered cylinder: radius goes from r0 at z0 to r1 at z1. */
export function cone(m: VoxelModel, cx: number, cy: number, r0: number, r1: number, z0: number, z1: number, fill: Fill) {
  for (let z = z0; z < z1; z++) {
    const t = (z - z0) / Math.max(1, z1 - z0 - 1);
    cylinder(m, cx, cy, r0 + (r1 - r0) * t, z, z + 1, fill);
  }
}

/** Sphere / blob (set ry, rz for squashed blobs such as tree canopies and bushes). */
export function ellipsoid(m: VoxelModel, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, fill: Fill) {
  for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++)
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        const dz = (z + 0.5 - cz) / rz;
        if (dx * dx + dy * dy + dz * dz <= 1) m.set(x, y, z, resolve(fill, x, y, z));
      }
}

/** Gable roof running along x: each layer up shrinks the y-extent by one on both sides. */
export function gableRoof(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, z0: number, fill: Fill, overhang = 1) {
  let a = y0 - overhang;
  let b = y1 + overhang;
  let z = z0;
  while (a < b) {
    box(m, x0 - overhang, a, z, x1 + overhang, b, z + 1, fill);
    a++;
    b--;
    z++;
  }
  return z;
}

/** Pyramid roof: shrinks on all four sides each layer. Returns the z above the tip. */
export function pyramidRoof(m: VoxelModel, x0: number, y0: number, x1: number, y1: number, z0: number, fill: Fill, overhang = 1) {
  let [ax, ay, bx, by, z] = [x0 - overhang, y0 - overhang, x1 + overhang, y1 + overhang, z0];
  while (ax < bx && ay < by) {
    box(m, ax, ay, z, bx, by, z + 1, fill);
    ax++;
    ay++;
    bx--;
    by--;
    z++;
  }
  return z;
}

/** Build a model in one expression: `model(16, 16, 24, (m) => { box(m, ...); })`. */
export function model(w: number, d: number, h: number, build: (m: VoxelModel) => void): VoxelModel {
  const m = new VoxelModel(w, d, h);
  build(m);
  return m;
}

/** Lazily-built model: builds on first use (needs `document`), then reuses the same instance. */
export function lazyModel(build: () => VoxelModel): () => VoxelModel {
  let m: VoxelModel | null = null;
  return () => (m ??= build());
}
