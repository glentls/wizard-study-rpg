import { hexToRgb } from './palette';

/**
 * Pixel sprites authored as text grids: one character per pixel, '.' or ' ' is transparent,
 * every other character is looked up in a palette map. Baked once to a canvas and cached.
 */
export type Grid = readonly string[];
export type Pal = Readonly<Record<string, string>>;

const canvasCache = new Map<string, HTMLCanvasElement>();
const urlCache = new Map<string, string>();

function keyOf(grid: Grid, pal: Pal) {
  return grid.join('|') + '#' + Object.entries(pal).map(([k, v]) => k + v).join('');
}

export function gridSize(grid: Grid) {
  return { w: Math.max(0, ...grid.map((r) => r.length)), h: grid.length };
}

/** Bake a grid to a 1:1 canvas (cached). */
export function gridCanvas(grid: Grid, pal: Pal): HTMLCanvasElement {
  const key = keyOf(grid, pal);
  const hit = canvasCache.get(key);
  if (hit) return hit;
  const { w, h } = gridSize(grid);
  const c = document.createElement('canvas');
  c.width = Math.max(1, w);
  c.height = Math.max(1, h);
  const ctx = c.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(c.width, c.height);
    grid.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x]!;
        const col = pal[ch];
        if (ch === '.' || ch === ' ' || !col) continue;
        const [r, g, b] = hexToRgb(col);
        const i = (y * c.width + x) * 4;
        img.data[i] = r;
        img.data[i + 1] = g;
        img.data[i + 2] = b;
        img.data[i + 3] = 255;
      }
    });
    ctx.putImageData(img, 0, 0);
  }
  canvasCache.set(key, c);
  return c;
}

/** Bake a grid to a PNG data URL (cached), for <img> and CSS (border-image, cursor, background). */
export function gridUrl(grid: Grid, pal: Pal): string {
  const key = keyOf(grid, pal);
  const hit = urlCache.get(key);
  if (hit) return hit;
  const url = gridCanvas(grid, pal).toDataURL('image/png');
  urlCache.set(key, url);
  return url;
}

/** Same grid scaled up by an integer factor (for CSS cursors, which can't be upscaled by CSS). */
export function gridUrlScaled(grid: Grid, pal: Pal, scale: number): string {
  const src = gridCanvas(grid, pal);
  const c = document.createElement('canvas');
  c.width = src.width * scale;
  c.height = src.height * scale;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(src, 0, 0, c.width, c.height);
  }
  return c.toDataURL('image/png');
}

/** Replace characters in a grid (e.g. swap open eyes for closed to make a blink frame). */
export function remap(grid: Grid, from: string, to: string, rows?: [number, number]): string[] {
  return grid.map((row, y) => (rows && (y < rows[0] || y > rows[1]) ? row : row.split(from).join(to)));
}

/** Mirror a grid horizontally. */
export function flipX(grid: Grid): string[] {
  const { w } = gridSize(grid);
  return grid.map((r) => r.padEnd(w, '.').split('').reverse().join(''));
}
